#!/usr/bin/env bash
# Export only; no startup, upload, rebuild, or deployment.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_PRIVATE_EXPORT_PY'
"""Export only the accepted runtime layout; no execution, upload, or deployment.
The failed environment probe is not retried. Receipts are never rewritten.
"""
import hashlib
import io
import json
import os
import re
import shutil
import signal
import stat
import zipfile
from pathlib import Path

ROOT = Path('/home/runner/workspace')
REFERENCE = 'MMHB-probe-startup-environment.sh'
REFERENCE_SHA = '49b93bbcf032566f57b610a82766b707a64a7864680fcffca42d4c16f2e7bb74'
BASE_REL = '.git/mmhb-review-evidence'
LAYOUT_REL = BASE_REL + '/runtime-resource-layout-v1'
BLOCKED_REL = BASE_REL + '/startup-environment-probe-v1'
LAYOUT_TREE = '2b5680fb6aefca60e5de8a12f7b5d236890df68e7d4e350626029cfc7e40e23d'
NAMESPACE_LOG_SHA = '5b7ed65986a3a6041a44517237329ef21e13a8cadc3c2332b7b0fdb533e01450'
JOB_NAME = 'portable-runtime-handoff-v1'
ARCHIVE_NAME = 'MMHB-runtime-layout-v1.zip'
MAX_ARCHIVE = 528 * 1024 * 1024
CONTROL_MEMBERS = {
    'result.json': 'evidence/layout-result.json',
    'layout-manifest.private.json': 'evidence/layout-manifest.json',
    'startup-contract.json': 'evidence/startup-contract.json',
}

class Stop(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code

def need(ok, code):
    if not ok:
        raise Stop(code)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def encode(obj):
    return json.dumps(obj, sort_keys=True, indent=2).encode() + b'\n'

def stamp(s):
    return (s.st_dev, s.st_ino, s.st_size, s.st_mode, s.st_mtime_ns, s.st_ctime_ns)

def reference_bytes(root):
    p = root / REFERENCE
    need(p.resolve(strict=True) == p, 'REFERENCE_PATH_REQUIRES_REVIEW')
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as f:
        before = os.fstat(f.fileno())
        need(stat.S_ISREG(before.st_mode) and before.st_size <= 128*1024, 'REFERENCE_TYPE_OR_SIZE')
        raw = f.read(128*1024+1)
        need(stamp(before) == stamp(os.fstat(f.fileno())) == stamp(os.lstat(p)),
             'REFERENCE_CHANGED_DURING_READ')
    need(sha(raw) == REFERENCE_SHA, 'REFERENCE_CHECKSUM_MISMATCH')
    return raw

def load_reference(root):
    raw = reference_bytes(root)
    text = raw.decode('utf-8')
    start, end = "<<'MMHB_STARTUP_ENVIRONMENT_PY'\n", '\nMMHB_STARTUP_ENVIRONMENT_PY\n'
    need(text.count(start) == text.count(end) == 1, 'REFERENCE_BOUNDARY_CHANGED')
    ns = {'__name__': 'mmhb_export_readers_only'}
    # Exact hash checked above. Load definitions, never call main/execute/worker.
    exec(compile(text.split(start,1)[1].split(end,1)[0], '<pinned-layout-readers>', 'exec'), ns)
    return ns

def blocked_snapshot(root, ref):
    job = root / BLOCKED_REL
    raw, _ = ref['read'](job / 'result.json', 256*1024)
    r = ref['jload'](raw)
    need(isinstance(r,dict), 'BLOCKED_RECEIPT_SHAPE')
    exact = {'commandId':'MMHB_STARTUP_ENVIRONMENT_PROBE', 'status':'STARTUP_ENVIRONMENT_BLOCKED',
             'startupAuthorized':False, 'applicationStarted':False, 'deployed':False,
             'layoutVerified':True, 'layoutFileCount':989, 'layoutTreeSha256':LAYOUT_TREE,
             'routeDecision':'NO_QUALIFIED_STARTUP_ROUTE_FROM_THIS_PROBE'}
    need(all(type(r.get(k)) is type(v) and r[k] == v for k,v in exact.items()),
         'BLOCKED_RECEIPT_DIFFERS_FROM_REPORTED_RESULT')
    need(r.get('evidenceDirectory') == str(job), 'BLOCKED_EVIDENCE_PATH_MISMATCH')
    pres = r.get('preservation', {})
    need(all(pres.get(k) is True for k in ('verifiedLayoutAndSavedControlsUnchanged',
         'parentNamespacesUnchanged','recordedToolExecutablesUnchanged')), 'PRIOR_PRESERVATION_NOT_PASS')
    native = r.get('nativeProbe', {})
    process = r.get('nativeProcess', {})
    need(native.get('status') == 'NO_WORKER_RESULT' and native.get('permissionDeniedSignal') is True
         and native.get('namespaceChecksPassed') is False and process.get('exitCode') == 1
         and process.get('timedOut') is False, 'NATIVE_FAILURE_DIFFERS')
    log, _ = ref['read'](job / 'namespace.private.log', 64*1024)
    need(sha(log) == NAMESPACE_LOG_SHA == process.get('logSha256') and len(log) == process.get('logBytes'),
         'RECORDED_NAMESPACE_LOG_CHANGED')
    docker = r.get('localDocker', {})
    need(docker.get('localApiReachable') is False and docker.get('containersCreated') is False,
         'DOCKER_OBSERVATION_DIFFERS')
    summary = {
        'schema':'MMHB_BLOCKED_ENVIRONMENT_SUMMARY_V1',
        'sourceReceiptSha256':sha(raw), 'namespaceLogSha256':sha(log),
        'namespaceAttempt':'PERMISSION_DENIED_SIGNAL;NO_WORKER_RESULT',
        'databaseAttempt':'NOT_ESTABLISHED_FROM_WORKER',
        'dockerApiReachableInRecordedProbe':False,
        'dockerTimeoutDoesNotProveDaemonAbsent':True,
        'sourceReceiptRewritten':False, 'applicationStarted':False,
    }
    return raw, log, encode(summary)

class PrivateJob:
    def __init__(self, root, ref):
        self.root, self.ref = root, ref
        self.path = root / BASE_REL / JOB_NAME
        self.fd = None
        self.created = False
    def create(self):
        parent = self.ref['directory'](self.path.parent)
        try:
            s = os.fstat(parent)
            need(s.st_uid == os.geteuid() and not stat.S_IMODE(s.st_mode)&0o022, 'EVIDENCE_PARENT_UNSAFE')
            try:
                os.mkdir(JOB_NAME, 0o700, dir_fd=parent)
            except FileExistsError:
                raise Stop('EXISTING_HANDOFF_REVIEW_FIRST')
            self.created = True
            self.fd = os.open(JOB_NAME, os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW, dir_fd=parent)
            os.fchmod(self.fd, 0o700)
        finally:
            os.close(parent)
    def verify(self):
        need(self.fd is not None, 'OUTPUT_NOT_OPEN')
        fd = self.ref['directory'](self.path)
        try:
            a,b = os.fstat(fd),os.fstat(self.fd)
            need((a.st_dev,a.st_ino) == (b.st_dev,b.st_ino) and a.st_uid == os.geteuid()
                 and stat.S_IMODE(a.st_mode)==0o700, 'OUTPUT_DIRECTORY_CHANGED')
        finally:
            os.close(fd)
    def open_new(self, name):
        need(re.fullmatch(r'[A-Za-z0-9_.-]{1,100}', name) is not None, 'OUTPUT_NAME')
        self.verify()
        fd = os.open(name,os.O_RDWR|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=self.fd)
        os.fchmod(fd,0o600)
        return os.fdopen(fd,'w+b')
    def put(self,name,data):
        with self.open_new(name) as f:
            f.write(data);f.flush();os.fsync(f.fileno())
        self.verify()
    def close(self):
        if self.fd is not None:
            os.close(self.fd);self.fd=None

def zip_info(name,mode):
    need(not name.startswith('/') and '\\' not in name and
         all(p not in ('','.','..') for p in name.split('/')), 'UNSAFE_ZIP_MEMBER')
    zi = zipfile.ZipInfo(name, (1980,1,1,0,0,0))
    zi.create_system = 3
    zi.external_attr = (stat.S_IFREG | mode) << 16
    zi.compress_type = zipfile.ZIP_DEFLATED
    return zi

def write_archive(out, root, ref, entries, extras):
    expected = {}
    run = root / LAYOUT_REL / 'run-root'
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6,
                         allowZip64=True) as z:
        for e in entries:
            raw,info = ref['read'](run/e['path'], e['bytes'])
            need(sha(raw)==e['sha256'] and len(raw)==e['bytes'] and
                 stat.S_IMODE(info.st_mode)==e['mode'], 'LAYOUT_CHANGED_DURING_EXPORT')
            name = 'run-root/'+e['path']
            z.writestr(zip_info(name,e['mode']),raw)
            expected[name] = {'bytes':len(raw),'sha256':sha(raw),'mode':e['mode']}
        for name,raw in sorted(extras.items()):
            need(name not in expected, 'DUPLICATE_EXPORT_MEMBER')
            z.writestr(zip_info(name,0o600),raw)
            expected[name] = {'bytes':len(raw),'sha256':sha(raw),'mode':0o600}
    out.flush();os.fsync(out.fileno())
    need(os.fstat(out.fileno()).st_size<=MAX_ARCHIVE, 'ARCHIVE_SIZE_LIMIT')
    return expected

def verify_archive(out, expected):
    """Read the archive without extracting or running anything."""
    out.seek(0)
    with zipfile.ZipFile(out,'r') as z:
        infos = z.infolist()
        need(len(infos)==len(expected) and len({i.filename for i in infos})==len(infos),
             'ARCHIVE_MEMBER_COUNT_OR_DUPLICATES')
        need({i.filename for i in infos}==set(expected),'ARCHIVE_MEMBER_SET')
        for i in infos:
            e = expected[i.filename]
            need(not i.flag_bits&1 and i.create_system==3 and not i.is_dir()
                 and stat.S_IFMT(i.external_attr>>16)==stat.S_IFREG
                 and stat.S_IMODE(i.external_attr>>16)==e['mode']
                 and i.file_size==e['bytes'] and i.file_size<=64*1024*1024,
                 'ARCHIVE_MEMBER_METADATA')
            with z.open(i,'r') as f:
                raw = f.read(e['bytes']+1)
            need(len(raw)==e['bytes'] and sha(raw)==e['sha256'], 'ARCHIVE_MEMBER_BYTES')
    out.seek(0);digest=hashlib.sha256();n=0
    while True:
        block=out.read(256*1024)
        if not block:break
        n+=len(block);need(n<=MAX_ARCHIVE,'ARCHIVE_SIZE_LIMIT');digest.update(block)
    return {'bytes':n, 'sha256':digest.hexdigest(), 'memberCount':len(expected),
            'runtimeFileCount':989, 'supportFileCount':len(expected)-989,
            'allMembersVerified':True, 'extracted':False}

def execute(root=ROOT):
    r={'commandId':'MMHB_EXPORT_VERIFIED_RUNTIME', 'status':'STOPPED', 'releaseDecision':'NO_GO',
       'startupAuthorized':False,'applicationStarted':False,'nodeExecuted':False,
       'databaseStarted':False,'namespaceProbeRerun':False,'dockerContacted':False,
       'installRun':False,'buildRun':False,'sourceFilesModified':0,'layoutFilesModified':0,
       'uploaded':False,'gitOperationsRun':False,'deployed':False,
       'rawLogsPrinted':False,'secretFreeCertified':False,'contentApprovedForPublication':False,
       'operationPhase':'VERIFY_REFERENCE_AND_ACCEPTED_LAYOUT', 'preservation':{},
       'nextAction':'RETURN_RESULT_ONLY;KEEP_ARCHIVE_PRIVATE;DO_NOT_START_OR_DEPLOY'}
    ref=None;job=None;before=None;prior=None;controls={};expected=None
    try:
        ref=load_reference(root)
        job=PrivateJob(root,ref)
        need(not os.path.lexists(job.path), 'EXISTING_HANDOFF_REVIEW_FIRST')
        before=ref['layout_snapshot'](root)
        need(before['treeSha256']==LAYOUT_TREE and before['fileCount']==989,'LAYOUT_IDENTITY_MISMATCH')
        for name in CONTROL_MEMBERS:
            controls[name]=ref['read'](root/LAYOUT_REL/name,2*1024*1024)[0]
        prior=blocked_snapshot(root,ref)
        entries=ref['jload'](controls['layout-manifest.private.json'])['files']
        total=sum(e['bytes'] for e in entries)
        need(shutil.disk_usage(root/BASE_REL).free>=total+256*1024*1024, 'EXPORT_STORAGE_REQUIRED')
        extras={CONTROL_MEMBERS[k]:v for k,v in controls.items()}
        extras['evidence/environment-blocker-summary.json']=prior[2]
        handoff={
            'schema':'MMHB_EXACT_RUNTIME_HANDOFF_V1',
            'runtimeDirectory':'run-root','entrypointRelativePath':'dist/server.mjs',
            'runtimeFileCount':989,'layoutTreeSha256':LAYOUT_TREE,
            'layoutManifestMember':'evidence/layout-manifest.json',
            'evidenceSha256':{k:sha(v) for k,v in extras.items()},
            'lastQualifiedRuntimeReported':'Node v24.22.1 linux x64',
            'destinationRuntimeQualified':False,'nativeCompatibilityOnDestinationTested':False,
            'destinationChosen':False,'startupAuthorized':False,'releaseDecision':'NO_GO',
            'controlsRequire':[
                'PRIVATE_DESTINATION_NO_PRODUCTION_SECRETS',
                'PROCESS_NETWORK_FILESYSTEM_ISOLATION_VERIFIED',
                'DESTINATION_TOOLCHAIN_AND_NATIVE_MODULE_REQUALIFICATION',
                'DISPOSABLE_DATABASE_AND_CONTROLLED_OIDC',
                'FRESH_WRITABLE_STATE_AND_DISABLED_MAINTENANCE',
                'READINESS_AND_APPLICATION_ACCEPTANCE',
            ],
            'payloadScope':'EXACT_LAYOUT_ONLY;NOT_WORKSPACE_OR_GIT_ARCHIVE',
            'containsProprietaryCodePromptsAndEditorialContent':True,
            'secretScanPerformed':False,'contentApprovedForPublication':False,
            'compiledCodeMayContainEmbeddedConfiguration':True,
            'nixExecutablesIncluded':False,'sourceHistoryIncluded':False,
            'liveDataDirectoriesIncluded':False,'environmentFilesIncluded':False,
            'logsIncluded':False,'currentGitStateReviewed':False,
        }
        extras['handoff.json']=encode(handoff)
        job.create();r['evidenceDirectory']=str(job.path)
        r['operationPhase']='WRITE_LOCAL_PRIVATE_ARCHIVE'
        print('PROGRESS=EXACT_LAYOUT_EXPORT_INPUTS_VERIFIED',flush=True)
        with job.open_new(ARCHIVE_NAME) as out:
            expected=write_archive(out,root,ref,entries,extras)
            need(len(expected)==994,'EXPORT_FILE_COUNT')
            r['operationPhase']='VERIFY_ARCHIVE_WITHOUT_EXTRACTION'
            archived=verify_archive(out,expected)
            fdinfo=os.fstat(out.fileno())
            need(fdinfo.st_nlink==1 and stat.S_IMODE(fdinfo.st_mode)==0o600,'ARCHIVE_NOT_PRIVATE_INDEPENDENT')
            r['archive']={**archived,'path':str(job.path/ARCHIVE_NAME),
                          'layoutTreeSha256':LAYOUT_TREE, 'encrypted':False,
                          'localPrivatePermissions':True}
        job.verify()
        job.put(ARCHIVE_NAME+'.sha256',(archived['sha256']+'  '+ARCHIVE_NAME+'\n').encode())
        r['operationPhase']='VERIFY_ORIGINAL_PRESERVATION'
        r['status']='PRIVATE_RUNTIME_HANDOFF_EXPORTED_NOT_STARTUP_APPROVAL'
    except Exception as exc:
        code=getattr(exc,'code','EXPORT_OPERATION_FAILED')
        r.update(status='STOPPED',reason=code if re.fullmatch('[A-Z_]{1,100}',str(code)) else 'EXPORT_OPERATION_FAILED',
                 errorType=type(exc).__name__,failedGate=r['operationPhase'])
    finally:
        # Cancel the main alarm; these final bounded reads preserve evidence after failures.
        signal.alarm(0)
        if ref is not None and before is not None:
            try:
                p=r['preservation']
                p['verifiedLayoutAndControlsUnchanged']=ref['layout_snapshot'](root)==before
                p['layoutControlsUnchanged']=all(ref['read'](root/LAYOUT_REL/k,2*1024*1024)[0]==v for k,v in controls.items())
                if prior is not None:p['blockedProbeReceiptAndLogUnchanged']=blocked_snapshot(root,ref)==prior
                p['referenceHelperUnchanged']=sha(reference_bytes(root))==REFERENCE_SHA
                need(all(p.values()),'PRESERVATION_MISMATCH')
                if r['status']!='STOPPED':r['operationPhase']='COMPLETE'
            except Exception as exc:
                r.update(status='STOPPED',reason='PRESERVATION_NOT_VERIFIED',preservationErrorType=type(exc).__name__)
        if job is not None and job.created:
            r['partialOutputRetained']=r['status']=='STOPPED'
            try:
                job.verify()
                if r['status'] != 'STOPPED' and expected is not None:
                    fd = os.open(ARCHIVE_NAME, os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK, dir_fd=job.fd)
                    with os.fdopen(fd, 'rb') as archive:
                        info = os.fstat(archive.fileno())
                        need(stat.S_ISREG(info.st_mode) and info.st_nlink==1 and
                             stat.S_IMODE(info.st_mode)==0o600 and info.st_size<=MAX_ARCHIVE,
                             'FINAL_ARCHIVE_TYPE_OR_SIZE')
                        observed = verify_archive(archive,expected)
                        need(observed['sha256']==r['archive']['sha256'] and observed['bytes']==r['archive']['bytes'],
                             'EXPORTED_ARCHIVE_CHANGED')
                    r['archive']['verifiedAgainAfterPreservation']=True
                job.put('result.json',encode(r))
            except Exception as exc:
                r.update(status='STOPPED',reason='RESULT_SAVE_FAILED',resultSaveErrorType=type(exc).__name__)
        if job is not None:job.close()
    return r

def main():
    os.umask(0o077)
    def timeout(sig,frame):raise Stop('EXPORT_TIME_LIMIT')
    previous=signal.getsignal(signal.SIGALRM)
    signal.signal(signal.SIGALRM,timeout);signal.alarm(240)
    try:
        need(Path.cwd()==ROOT,'WRONG_WORKSPACE')
        result=execute()
    except Exception as exc:
        result={'commandId':'MMHB_EXPORT_VERIFIED_RUNTIME','status':'STOPPED','releaseDecision':'NO_GO',
                'reason':exc.code if isinstance(exc,Stop) else 'PREPARATION_FAILED',
                'applicationStarted':False,'uploaded':False,'deployed':False}
    finally:
        signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='PRIVATE_RUNTIME_HANDOFF_EXPORTED_NOT_STARTUP_APPROVAL' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_PRIVATE_EXPORT_PY
)
