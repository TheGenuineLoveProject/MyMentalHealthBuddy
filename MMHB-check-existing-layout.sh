#!/usr/bin/env bash
# Read-only existing-layout verification. Never stage, repair, start, or deploy.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_EXISTING_LAYOUT_PY'
"""Read and verify an existing MMHB layout. No staging, repair, or application execution."""
import hashlib, json, os, re, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
HELPER = 'MMHB-stage-runtime-layout.sh'
HELPER_SHA = 'd087a20e682a19224bf7528634611c7439cf0be0103b2752bf042c5a5e33b343'
SUCCESS = 'EXISTING_RUNTIME_LAYOUT_VERIFIED_NOT_STARTUP_APPROVAL'

class Stop(Exception): pass

def need(ok, code):
    if not ok: raise Stop(code)

def digest(data): return hashlib.sha256(data).hexdigest()

def load(root):
    path=root/HELPER
    need(path.resolve(strict=True)==path,'HELPER_PATH_REQUIRES_REVIEW')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        info=os.fstat(stream.fileno())
        need(stat.S_ISREG(info.st_mode) and info.st_size<=128*1024,'HELPER_TYPE_OR_SIZE')
        raw=stream.read(128*1024+1)
    need(digest(raw)==HELPER_SHA,'HELPER_CHECKSUM_MISMATCH')
    text=raw.decode('utf-8'); start="<<'MMHB_STAGE_LAYOUT_PY'\n"; end='\nMMHB_STAGE_LAYOUT_PY\n'
    need(text.count(start)==text.count(end)==1,'HELPER_BOUNDARY_CHANGED')
    ns={'__name__':'mmhb_existing_layout_readers'}
    # Load the checksum-verified definitions only. Never call main(), execute(), stage(), or a writer.
    exec(compile(text.split(start,1)[1].split(end,1)[0],'<verified-layout-readers>','exec'),ns)
    return ns

def public_code(value):
    return value if isinstance(value,str) and re.fullmatch(r'[A-Z_]{1,100}',value) else 'UNRECOGNIZED_OR_ABSENT'

def inventory(ns,job,allowed):
    """Metadata only; never enter an unexpected directory or follow a symlink."""
    dirs={''}
    for name in allowed:
        parts=name.split('/')
        dirs.update('/'.join(parts[:i]) for i in range(1,len(parts)))
    records={};issues=[];nodes=0
    def visit(fd,prefix):
        nonlocal nodes
        before=os.fstat(fd)
        records[prefix]=ns['stamp'](before)+(before.st_uid,before.st_nlink)
        if before.st_uid!=os.geteuid() or stat.S_IMODE(before.st_mode)!=0o700:
            issues.append({'path':prefix or '(layout)','reason':'DIRECTORY_NOT_PRIVATE'})
        with os.scandir(fd) as it:
            names=[]
            for item in it:
                nodes+=1;need(nodes<=30000,'METADATA_ENTRY_LIMIT');names.append(item.name)
        for name in sorted(names):
            relative=(prefix+'/' if prefix else '')+name
            info=os.stat(name,dir_fd=fd,follow_symlinks=False)
            records[relative]=ns['stamp'](info)+(info.st_uid,info.st_nlink)
            if relative not in allowed and relative not in dirs:
                issues.append({'path':relative,'reason':'UNEXPECTED_ENTRY_NOT_OPENED'});continue
            if relative in dirs:
                if not stat.S_ISDIR(info.st_mode):
                    issues.append({'path':relative,'reason':'EXPECTED_REAL_DIRECTORY'});continue
                child=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                try:
                    need(ns['stamp'](os.fstat(child))==ns['stamp'](info),'DIRECTORY_CHANGED')
                    visit(child,relative)
                finally:os.close(child)
            elif not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or info.st_uid!=os.geteuid():
                issues.append({'path':relative,'reason':'FILE_TYPE_OWNER_OR_HARDLINK_REVIEW'})
            elif info.st_size>allowed[relative]['limit']:
                issues.append({'path':relative,'reason':'FILE_SIZE_REVIEW'})
            elif stat.S_IMODE(info.st_mode)!=allowed[relative]['mode']:
                issues.append({'path':relative,'reason':'FILE_MODE_REVIEW'})
        need(ns['stamp'](os.fstat(fd))==ns['stamp'](before),'DIRECTORY_CHANGED')
    fd=ns['open_directory'](job)
    try:visit(fd,'')
    finally:os.close(fd)
    missing=sorted(set(allowed)-set(records))
    return records,missing,issues

def inspect(ns,root,r):
    job=root/ns['BASE_REL']/ns['JOB_NAME']; run=job/'run-root'
    r['layoutDirectory']=str(job);r['operationPhase']='READ_SAVED_RECEIPT'
    parent=ns['open_directory'](job.parent)
    try:info=os.stat(job.name,dir_fd=parent,follow_symlinks=False)
    finally:os.close(parent)
    kind='DIRECTORY' if stat.S_ISDIR(info.st_mode) else 'SYMLINK' if stat.S_ISLNK(info.st_mode) else 'OTHER'
    r['existingPathType']=kind;need(kind=='DIRECTORY','EXISTING_PATH_NOT_REAL_DIRECTORY')
    receipt_bytes=None; receipt={}
    try:
        receipt_bytes,_=ns['read'](job/'result.json',256*1024)
        receipt=ns['jload'](receipt_bytes);need(isinstance(receipt,dict),'SAVED_RECEIPT_SHAPE')
        r['savedReceipt']={'state':'READ','sha256':digest(receipt_bytes),
            'status':public_code(receipt.get('status')),'reason':public_code(receipt.get('reason')),
            'operationPhase':public_code(receipt.get('operationPhase')),
            'filesCopied':receipt.get('filesCopied') if type(receipt.get('filesCopied')) is int else None}
    except FileNotFoundError:r['savedReceipt']={'state':'MISSING'}

    r['operationPhase']='DERIVE_EXPECTED_LAYOUT'
    manifest_path=root/ns['OLD_REL']/'server-package-manifest.private.json'
    package_raw,_=ns['read'](manifest_path,2*1024*1024)
    need(digest(package_raw)==ns['EVIDENCE_PINS'][ns['OLD_REL']+'/server-package-manifest.private.json'],
         'ORIGINAL_PACKAGE_MANIFEST_CHANGED')
    package=ns['validate_entries'](ns['jload'](package_raw)['files'],ns['PACKAGE_COUNT'],ns['PACKAGE_TREE'],True)
    expected=sorted([dict(e,path='dist/'+e['path']) for e in package]+
        [dict(v,path=p,mode=0o600) for p,v in ns['RESOURCE_PINS'].items()],key=lambda e:e['path'])
    need(len(expected)==989 and len(ns['RESOURCE_PINS'])==36,'EXPECTED_LAYOUT_COUNT_CHANGED')
    expected_tree=digest(ns['canonical'](expected))
    controls={'result.json':256*1024,'layout-manifest.private.json':2*1024*1024,'startup-contract.json':128*1024}
    allowed={name:{'limit':limit,'mode':0o600} for name,limit in controls.items()}
    allowed.update({'run-root/'+e['path']:{'limit':e['bytes'],'mode':e['mode']} for e in expected})
    r['operationPhase']='INSPECT_EXISTING_LAYOUT_METADATA'
    first,missing,issues=inventory(ns,job,allowed)
    r['inventory']={'expectedRuntimeFiles':989,'missingCount':len(missing),
        'missing':[ns['safe_label'](p,root) for p in missing[:20]],'missingOmitted':max(0,len(missing)-20),
        'issueCount':len(issues),'issues':[dict(x,path=ns['safe_label'](x['path'],root)) for x in issues[:20]],
        'issuesOmitted':max(0,len(issues)-20),'unexpectedEntriesOpened':False}
    need(not missing and not issues,'EXISTING_LAYOUT_INCOMPLETE_OR_UNEXPECTED_ENTRIES')
    raw={name:ns['read'](job/name,limit)[0] for name,limit in controls.items()}
    need(raw['result.json']==receipt_bytes,'SAVED_RECEIPT_CHANGED')
    r['operationPhase']='VERIFY_SAVED_LAYOUT_CONTRACT'
    lm=ns['jload'](raw['layout-manifest.private.json']); contract=ns['jload'](raw['startup-contract.json'])
    need(isinstance(lm,dict) and lm.get('schema')=='MMHB_PRIVATE_RUNTIME_LAYOUT_V1' and
         lm.get('files')==expected and lm.get('treeSha256')==expected_tree and
         lm.get('originalPackageTreeSha256')==ns['PACKAGE_TREE'] and
         lm.get('resourcePins')==ns['RESOURCE_PINS'],'SAVED_LAYOUT_MANIFEST_DIFFERS')
    requirements=['OS_PROCESS_NETWORK_AND_FILESYSTEM_ISOLATION_OR_EQUIVALENT_VERIFIED_BOUNDARY',
        'DISPOSABLE_POSTGRES_DATABASE_NO_PRODUCTION_URL','CONTROLLED_OIDC_DISCOVERY_AND_OUTBOUND_NETWORK_POLICY',
        'ISOLATED_FRESH_LOGS_AND_USER_STATE','BLOCK_PORT_RECLAIM_SIGNALS_TO_UNRELATED_PROCESSES',
        'KEEP_MAINTENANCE_DISABLED_AND_RESTRICT_ADMIN_CHILD_PROCESS_ROUTES',
        'REVIEW_OPTIONAL_EXTERNALS_AND_OTHER_DYNAMIC_RESOURCE_READS','VERIFY_LISTENING_AND_DATABASE_READINESS_SEPARATELY']
    need(isinstance(contract,dict) and contract.get('schema')=='MMHB_PRESTART_LAYOUT_CONTRACT_V1' and
         contract.get('startupAuthorized') is False and contract.get('deployed') is False and
         contract.get('releaseDecision')=='NO_GO' and contract.get('proposedWorkingDirectory')==str(run) and
         contract.get('entrypointRelativePath')=='dist/server.mjs' and
         contract.get('requiredBeforeApplicationExecution')==requirements and
         all(contract.get(k) is False for k in ('copiedResourcesAreContentApproved','clinicalContentApproved',
             'liveDataAndSecretsCopied','selfHealScriptsIncluded','kernelScriptsExecuted',
             'kernelFilePresenceProvesGovernance')),'SAVED_STARTUP_CONTRACT_DIFFERS')
    need(receipt.get('commandId')=='MMHB_STAGE_RUNTIME_LAYOUT' and
         receipt.get('status')=='PRIVATE_RUNTIME_LAYOUT_STAGED_NOT_STARTUP_APPROVAL' and
         receipt.get('operationPhase')=='COMPLETE' and receipt.get('filesCopied')==989 and
         receipt.get('startupAuthorized') is False and receipt.get('serverStarted') is False and
         receipt.get('deployed') is False and receipt.get('releaseDecision')=='NO_GO' and
         receipt.get('layout',{}).get('treeSha256')==expected_tree and
         receipt.get('layout',{}).get('directory')==str(run) and
         receipt.get('layout',{}).get('fileCount')==989 and
         receipt.get('layout',{}).get('packageFiles')==ns['PACKAGE_COUNT'] and
         receipt.get('layout',{}).get('resourceFiles')==36 and
         receipt.get('registryReferenceSetsPresent') is True and
         all(receipt.get('preservation',{}).get(k) is True for k in
             ('originalEvidenceUnchanged','originalPackageBytesAndModesUnchanged',
              'recordedCandidateSourcesUnchanged','selectedWorkspaceResourcesUnchanged')),
         'NO_MATCHING_SAVED_SUCCESS_RECEIPT')
    r['operationPhase']='VERIFY_ORIGINALS_AND_COPIED_BYTES'
    before=ns['input_snapshot'](root,r)
    ns['verify_selected'](run,expected,True)
    r['preservation']=ns['verify_originals'](root,before)
    ns['verify_selected'](run,expected,True)
    need(inventory(ns,job,allowed)[0]==first,'LAYOUT_METADATA_CHANGED_DURING_REVIEW')
    need(all(ns['read'](job/name,limit)[0]==raw[name] for name,limit in controls.items()),'SAVED_EVIDENCE_CHANGED')
    need(digest(ns['read'](root/HELPER,128*1024)[0])==HELPER_SHA,'HELPER_CHANGED_DURING_REVIEW')
    r.update(status=SUCCESS,operationPhase='COMPLETE',existingLayoutVerified=True,
        runtimeFilesRehashed=989,recordedCandidateSourcesRechecked=ns['SOURCE_COUNT'],layoutTreeSha256=expected_tree,
        checkedStateStable=True,savedEvidenceSha256={k:digest(v) for k,v in raw.items()},
        preparationTools=ns['tool_discovery'](),nextAction='REVIEW_STARTUP_ISOLATION;DO_NOT_RESTAGE_OR_START')

def main():
    r={'commandId':'MMHB_EXISTING_LAYOUT_REVIEW','status':'STOPPED','releaseDecision':'NO_GO',
       'sourceWrites':0,'filesCopied':0,'originalReceiptRewritten':False,'nodeExecuted':False,
       'testsRun':False,'installRun':False,'buildRun':False,'serverStarted':False,'databaseAccessRequested':False,
       'deployed':False,'startupAuthorized':False,'runtimeResourceClosureVerified':False,
       'rawContentsPrinted':False,'operationPhase':'LOAD_VERIFIED_READERS','preservation':{},
       'nextAction':'RETURN_RESULT_ONLY;PRESERVE_EXISTING_LAYOUT;DO_NOT_RESTAGE_OR_START'}
    def expired(sig,frame):raise Stop('INSPECTION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,expired);signal.alarm(180)
    try:
        need(Path.cwd()==ROOT,'WRONG_WORKSPACE');ns=load(ROOT);inspect(ns,ROOT,r)
    except Exception as exc:
        code=getattr(exc,'code',None) or (str(exc) if isinstance(exc,Stop) else 'EXISTING_LAYOUT_INSPECTION_FAILED')
        r.update(reason=public_code(code),errorType=type(exc).__name__,failedGate=r['operationPhase'])
        path=getattr(exc,'path',None) or getattr(exc,'checked_path',None)
        if path is not None and 'ns' in locals():r['checkedPath']=ns['safe_label'](path,ROOT)
    finally:signal.alarm(0)
    print('RESULT='+json.dumps(r,separators=(',',':')))
    return 0 if r['status']==SUCCESS else 2

if __name__=='__main__':raise SystemExit(main())
MMHB_EXISTING_LAYOUT_PY
)
