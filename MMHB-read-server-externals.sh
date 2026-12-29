#!/usr/bin/env bash
# Read the existing package receipt and compiler metadata; do not rebuild or execute Node.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_EXTERNAL_REVIEW_PY'
"""Inspect the existing failed metadata gate. Never execute application/dependency code."""
import collections, hashlib, json, os, re, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
JOB = '.git/mmhb-review-evidence/server-package-candidate-v1'
SERVER_SHA = '17858e60832b37054eab93b0f751ad53828fa26a2d6d85ec2dd326e3e8ec781e'
TREE_SHA = '225a07d0022b348b94058c7c77e7d0efbd61884806b3e220b61f718a8e4304bd'
SOURCE_SHA = 'b4837215968c6e034e0c96dde1da476284bab95496b58b052feb4fd8a0fcc714'
ALLOWED = {'pg-native','pg-cloudflare','bufferutil','utf-8-validate','bcrypt'}
FILES = {'result.json':256*1024, 'server-package-manifest.private.json':2*1024*1024,
         'node-identity.private.json':128*1024, 'project/server-metafile.private.json':8*1024*1024,
         'project/dist/server.mjs':64*1024*1024}
MAX_IMPORTS = 100000
MAX_EXTERNALS = 100

class Stop(Exception): pass

def check(ok, code):
    if not ok: raise Stop(code)

def sha(raw): return hashlib.sha256(raw).hexdigest()
def canonical(obj): return json.dumps(obj,sort_keys=True,separators=(',',':')).encode()
def stamp(s):
    return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def read(path,limit):
    """Bounded ordinary-file read through directory descriptors; do not follow links."""
    check(path.is_absolute() and all(p not in ('.','..') for p in path.parts),'UNSAFE_READ_PATH')
    opened=[]
    try:
        fd=os.open(path.anchor,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW);opened.append(fd)
        for part in path.parts[1:-1]:
            fd=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);opened.append(fd)
        parent=fd
        fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent);opened.append(fd)
        before=os.fstat(fd)
        check(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE')
        blocks=[];total=0
        while True:
            block=os.read(fd,min(65536,limit+1-total))
            if not block:break
            total+=len(block);check(total<=limit,'READ_SIZE_LIMIT');blocks.append(block)
        check(stamp(before)==stamp(os.fstat(fd))==stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),
              'FILE_CHANGED_DURING_READ')
        return b''.join(blocks)
    finally:
        for fd in reversed(opened):os.close(fd)

def load_json(raw):
    def unique(pairs):
        out={}
        for k,v in pairs:
            check(k not in out,'DUPLICATE_JSON_KEY');out[k]=v
        return out
    def invalid(value):raise Stop('NONFINITE_JSON_VALUE')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)

def label(value):
    if (not re.fullmatch(r'[A-Za-z0-9_@./:+-]{1,200}',value) or value.startswith('/') or '://' in value
        or re.search(r'(?i)(secret|credential|password|token|patient|\.env|[a-z0-9]{32})',value)):
        return 'REDACTED_SHA256_'+sha(value.encode('utf-8','surrogatepass'))
    return value

def imports_in(record):
    check(isinstance(record,dict) and isinstance(record.get('imports',[]),list),'METAFILE_IMPORTS_SHAPE')
    for item in record.get('imports',[]):
        check(isinstance(item,dict) and isinstance(item.get('path'),str) and 0<len(item['path'])<=4096,
              'METAFILE_IMPORT_SHAPE')
        check('external' not in item or type(item['external']) is bool,'METAFILE_EXTERNAL_FLAG')
        kind=item.get('kind','UNSPECIFIED')
        check(isinstance(kind,str) and len(kind)<=80,'METAFILE_KIND_SHAPE')
        yield item,kind

def summarize(meta,identity):
    check(isinstance(meta,dict) and all(isinstance(meta.get(k),dict) for k in ('inputs','outputs')),
          'METAFILE_SHAPE')
    check(0<len(meta['outputs'])<=100 and len(meta['inputs'])<=30000,'METAFILE_ENTRY_LIMIT')
    check(isinstance(identity,dict) and identity.get('version')=='v24.22.1' and
          isinstance(identity.get('builtins'),list) and 0<len(identity['builtins'])<=1000 and
          all(isinstance(x,str) and len(x)<=100 for x in identity['builtins']),'RECORDED_NODE_IDENTITY_SHAPE')
    builtins=set(identity['builtins']);external={};seen=0
    for out in meta['outputs'].values():
        for item,kind in imports_in(out):
            seen+=1;check(seen<=MAX_IMPORTS,'METAFILE_IMPORT_LIMIT')
            if item.get('external') is True:
                name=item['path'];external.setdefault(name,collections.Counter())[kind]+=1
    check(len(external)<=MAX_EXTERNALS,'EXTERNAL_LIST_LIMIT_NO_TRUNCATED_SUCCESS')
    origins={name:set() for name in external}
    for source,record in meta['inputs'].items():
        check(isinstance(source,str) and 0<len(source)<=4096,'METAFILE_SOURCE_NAME')
        for item,kind in imports_in(record):
            seen+=1;check(seen<=MAX_IMPORTS,'METAFILE_IMPORT_LIMIT')
            if item['path'] in origins:origins[item['path']].add((source,kind))
    rows=[];rejected=[]
    for name in sorted(external):
        builtin=name in builtins or (name.startswith('node:') and name[5:] in builtins)
        old_reject=name not in builtins and not name.startswith('node:') and name not in ALLOWED
        if old_reject:rejected.append(label(name))
        category=('RECORDED_NODE_BUILTIN' if builtin else 'UNRECOGNIZED_NODE_PREFIX' if name.startswith('node:')
                  else 'ORIGINAL_GATE_ALLOWLIST' if name in ALLOWED else 'REQUIRES_REVIEW')
        refs=sorted(origins[name])
        rows.append({'specifier':label(name),'classification':category,'originalGateRejects':old_reject,
                     'outputImportKinds':{label(k):v for k,v in sorted(external[name].items())},
                     'inputReferences':[{'file':label(p),'kind':label(k)} for p,k in refs[:5]],
                     'inputReferencesOmitted':max(0,len(refs)-5)})
    return {'uniqueExternalCount':len(rows),'externalImports':rows,'externalImportsOmitted':0,
            'originalGateRejectedImports':rejected,'originalGateFailureReproduced':bool(rejected),
            'importerMeaning':'MATCHING_METAFILE_INPUT_REFERENCES_NOT_EXECUTION_PROOF',
            'runtimeResolutionTested':False,'optionalOrRequiredDetermined':False}

def inspect(root,report):
    job=root/JOB;raw={}
    for name,limit in FILES.items():
        report['checkedFile']=name;raw[name]=read(job/name,limit)
    receipt=load_json(raw['result.json'])
    expected={'commandId':'MMHB_ISOLATED_SERVER_PACKAGE','status':'STOPPED',
              'failedGate':'PACKAGE_OUTPUT_VERIFICATION','reason':'UNREVIEWED_EXTERNAL_IMPORT_IN_SERVER_BUNDLE',
              'serverBuildRun':True,'serverBuildExitCode':0,'serverSyntaxChecked':True,'serverSyntaxExitCode':0,
              'serverStarted':False,'deployed':False,'candidateSourceTreeSha256':SOURCE_SHA}
    check(isinstance(receipt,dict) and all(type(receipt.get(k)) is type(v) and receipt[k]==v for k,v in expected.items()),
          'SAVED_RECEIPT_DIFFERS_FROM_REPORTED_RESULT')
    check(receipt.get('evidenceDirectory')==str(job),'SAVED_JOB_PATH_MISMATCH')
    check(receipt.get('serverPackage',{}).get('treeSha256')==TREE_SHA and
          receipt['serverPackage'].get('serverSha256')==SERVER_SHA and receipt['serverPackage'].get('fileCount')==953,
          'SAVED_PACKAGE_IDENTITY_MISMATCH')
    check(sha(raw['project/dist/server.mjs'])==SERVER_SHA,'GENERATED_SERVER_BYTES_CHANGED')
    manifest=load_json(raw['server-package-manifest.private.json'])
    check(isinstance(manifest,dict) and isinstance(manifest.get('files'),list) and len(manifest['files'])==953 and
          sha(canonical(manifest['files']))==TREE_SHA and manifest.get('treeSha256')==TREE_SHA,
          'PACKAGE_MANIFEST_IDENTITY_MISMATCH')
    meta=load_json(raw['project/server-metafile.private.json'])
    identity=load_json(raw['node-identity.private.json'])
    report.update(summarize(meta,identity))
    report.update(evidenceSha256={k:sha(v) for k,v in raw.items()},generatedServerMatchesReceipt=True,
                  recordedPackageManifestMatchesReceipt=True,recordedPackageFileCount=953,
                  otherPackageFilesRehashed=False,metafilePreviouslyHashPinned=False)
    for name,limit in FILES.items():
        report['checkedFile']=name
        check(read(job/name,limit)==raw[name],'EVIDENCE_CHANGED_DURING_READ')
    report.pop('checkedFile',None);report['checkedEvidenceBytesStable']=True
    report['status']='SAVED_EXTERNAL_IMPORTS_CAPTURED_NOT_APPROVED'

def main():
    report={'commandId':'MMHB_SERVER_EXTERNAL_IMPORT_REVIEW','status':'STOPPED','releaseDecision':'NO_GO',
            'sourceWrites':0,'testsRerun':False,'installRun':False,'buildRun':False,'nodeExecuted':False,
            'serverStarted':False,'databaseAccessRequested':False,'deployed':False,'rawContentsPrinted':False,
            'nextAction':'RETURN_RESULT_ONLY;PRESERVE_CANDIDATE;DO_NOT_CHANGE_ALLOWLIST_OR_REBUILD'}
    def timeout(signum,frame):raise Stop('INSPECTION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout);signal.alarm(60)
    try:
        check(Path.cwd()==ROOT,'WRONG_WORKSPACE');inspect(ROOT,report)
    except Exception as exc:
        report.update(reason=str(exc) if isinstance(exc,Stop) else 'EVIDENCE_INSPECTION_FAILED',errorType=type(exc).__name__)
    finally:signal.alarm(0)
    print('RESULT='+json.dumps(report,separators=(',',':')))
    return 0 if report['status']=='SAVED_EXTERNAL_IMPORTS_CAPTURED_NOT_APPROVED' else 2

if __name__=='__main__':raise SystemExit(main())
MMHB_EXTERNAL_REVIEW_PY
)
