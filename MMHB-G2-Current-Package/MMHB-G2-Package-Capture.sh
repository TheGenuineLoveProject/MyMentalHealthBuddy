(
set -eu
if [ "$(pwd -P)" != /home/runner/workspace ]; then
  echo 'STOP=USE_THE_EXISTING_MMHB_REPLIT_SHELL_NOT_MAC_TERMINAL'
  exit 2
fi
env -i PATH="$PATH" LC_ALL=C python3 -I -S -B - <<'MMHB_G2_PACKAGE_CAPTURE'
import hashlib
CONTROLLER = r'''#!/usr/bin/env python3
"""Observe ONE proposed G2 package location; never build, execute, or deploy it.

A matching current digest is not recovered historical provenance. This trusts
installed Python/OS, records bounded stable observations, and is not attestation
against a hostile host. No dependency imports or report-command execution.
"""
import hashlib, json, os, signal, stat, sys
from pathlib import Path

ROOT = Path('/home/runner/workspace')
CANDIDATE = ROOT / '.local/qualification/g2-totp-509810b'
ARCHIVE = ROOT / '.git/mmhb-review-evidence/g2-source-capture-72a1c45492fcbb95'
OUT_NAME = 'g2-package-current-e000c47737906ab4'
EXPECTED = 'e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e'
SOURCE = 'bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3'
PINS = {
 'source-current.manifest.json':'72a1c45492fcbb95316fe4bd4e92700db90fa6a001545250cb3062ddbb7fc211',
 'main-scoped-source.manifest.json':'4170ed0af987204aa67cf4316720b51bd51276332276b8d58f337515acb3ab35',
 'method.json':'b8f41f67838d509df6fc1aa403f8ccf4d968ca79d37c2b37d8f7d54d318fa556',
 'generator.py':'80f4fa44640104ddb862575404a6319e3f7dff1aee8556a6994ae81da02d41b0'}
REPORTS = {
 'G2-CONTINUATION-EVIDENCE.md':'8caaf8ea5797298a934201ceb6465c9d6a9a7d3444232a24ad93bbcd08da5374',
 'G2-CLOCK-EVIDENCE.md':'1cda895444069b1e73a170908e6e7720ada5bbd3b2924671fe837e5de3e0eed8'}

class Stop(Exception): pass

def need(ok, code):
    if not ok: raise Stop(code)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def enc(obj): return (json.dumps(obj,sort_keys=True,separators=(',',':'),ensure_ascii=True,allow_nan=False)+'\n').encode()
def stamp(s): return (s.st_dev,s.st_ino,s.st_mode,s.st_nlink,s.st_uid,s.st_gid,s.st_size,s.st_mtime_ns,s.st_ctime_ns)
def order(name): return name.encode('utf-16-be','strict')
def directory(path):
    path=Path(path); need(path.is_absolute() and '..' not in path.parts,'UNSAFE_DIRECTORY')
    fd=os.open('/',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd); fd=nxt
        return fd
    except BaseException:
        os.close(fd); raise

def read(path,limit=2*1024*1024):
    path=Path(path); parent=directory(path.parent)
    try:
        fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent)
        with os.fdopen(fd,'rb') as f:
            before=os.fstat(f.fileno())
            need(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE')
            raw=f.read(limit+1)
            need(len(raw)==before.st_size and stamp(before)==stamp(os.fstat(f.fileno()))==
                 stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),'FILE_CHANGED_DURING_READ')
            return raw,stamp(before)
    finally: os.close(parent)

def parse(raw):
    def unique(pairs):
        out={}
        for k,v in pairs: need(k not in out,'DUPLICATE_JSON_KEY'); out[k]=v
        return out
    def invalid(_): raise Stop('INVALID_JSON_NUMBER')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)

def entries(root):
    files={}; dirs={}; budget=[0]
    def walk(relative,depth):
        need(depth<=32 and len(dirs)<1024,'DIRECTORY_LIMIT')
        p=root/relative; fd=directory(p)
        try:
            before=stamp(os.fstat(fd)); dirs[relative]=before
            names=sorted(os.listdir(fd),key=order)
            budget[0]+=len(names); need(budget[0]<=4096,'ENTRY_LIMIT')
            for name in names:
                name.encode('utf-8','strict')
                need(name not in ('','.','..') and not any(ord(c)<32 or ord(c)==127 for c in name) and
                     '\\' not in name and len(name)<=255,'UNSAFE_PACKAGE_NAME')
                low=name.lower()
                need(not low.startswith('.env') and low not in ('.git','.ssh','secrets.json','credentials.json','id_rsa','id_ed25519') and
                     not low.endswith(('.pem','.key','.p12','.pfx','.db','.sqlite','.sqlite3','.log')),'PRIVATE_FILE_SCOPE_REVIEW')
                rel=relative+'/'+name if relative else name
                need(len(rel)<=1024,'PACKAGE_PATH_LIMIT')
                info=os.stat(name,dir_fd=fd,follow_symlinks=False)
                if stat.S_ISDIR(info.st_mode): walk(rel,depth+1)
                else:
                    need(stat.S_ISREG(info.st_mode),'SYMLINK_OR_SPECIAL_FILE_REVIEW')
                    need(info.st_size<=64*1024*1024 and len(files)<1200,'PACKAGE_FILE_LIMIT')
                    files[rel]=stamp(info)
            need(stamp(os.fstat(fd))==before,'DIRECTORY_CHANGED_DURING_READ')
        finally: os.close(fd)
        check=directory(p)
        try: need(stamp(os.fstat(check))==before,'DIRECTORY_PATH_CHANGED')
        finally: os.close(check)
    walk('',0)
    need(sum(s[6] for s in files.values())<=512*1024*1024,'PACKAGE_BYTE_LIMIT')
    return files,dirs

def snapshot(root):
    found,dirs=entries(root); h=hashlib.sha256(); rows=[]
    for name in sorted(found,key=order):
        raw,seen=read(root/name,64*1024*1024)
        need(seen==found[name],'PACKAGE_CHANGED_DURING_HASH')
        h.update(name.encode('utf-8')); h.update(b'\0'); h.update(raw); h.update(b'\0')
        rows.append({'path':name,'bytes':len(raw),'sha256':sha(raw),'mode':stat.S_IMODE(seen[2])})
    need(entries(root)==(found,dirs),'PACKAGE_SET_CHANGED_DURING_HASH')
    return rows,h.hexdigest(),found,dirs

def new_file(folder,name,raw):
    fd=directory(folder)
    try:
        f=os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd)
        with os.fdopen(f,'wb') as stream: stream.write(raw); stream.flush(); os.fsync(stream.fileno())
        os.fsync(fd)
    finally: os.close(fd)
    need(read(folder/name)[0]==raw,'NEW_EVIDENCE_READBACK_FAILED')

def collect(candidate,archive,out_name,source_sha,expected,count,pins,reports,delivery,result):
    watched={}; result['phase']='VERIFY_EXISTING_EVIDENCE'
    def observe(path,pin=None):
        got=read(path); need(pin is None or sha(got[0])==pin,'EXISTING_EVIDENCE_CHANGED')
        watched[path]=got; return got[0]
    archived={name:observe(archive/name,pin) for name,pin in pins.items()}
    m=parse(archived['source-current.manifest.json'])
    need(m.get('root')==str(candidate) and m.get('raw_stream_sha256')==source_sha and
         m.get('file_count')==417 and len(m.get('files',[]))==417,'SOURCE_CAPTURE_IDENTITY_DIFFERS')
    receipt=parse(observe(archive/'source-capture.result.json'))
    need(receipt.get('status')=='CURRENT_SOURCE_CAPTURED_NOT_G2_ACCEPTANCE' and
         receipt.get('source_raw_stream_sha256')==source_sha and receipt.get('artifact_sha256')==pins,'SOURCE_RECEIPT_DIFFERS')
    report_bytes={name:observe(candidate/name,pin) for name,pin in reports.items()}
    need(b'dist/server.mjs' in report_bytes['G2-CONTINUATION-EVIDENCE.md'],'REPORTED_RELATIVE_OUTPUT_CHANGED')
    root=candidate/'dist'  # ONE proposed scope, never a search or historical-root assertion.
    result.update(phase='OBSERVE_ONE_PROPOSED_PACKAGE',proposed_package_root=str(root))
    first=snapshot(root); rows,digest=first[:2]
    result.update(observed_package_file_count=len(rows),observed_package_raw_stream_sha256=digest)
    need(len(rows)==count,'PROPOSED_PACKAGE_COUNT_DIFFERS_NO_ALTERNATE_SEARCH')
    need(digest==expected,'PROPOSED_PACKAGE_DIGEST_DIFFERS_NO_ALTERNATE_SEARCH')
    need(sum(r['path']=='server.mjs' for r in rows)==1,'ROOT_SERVER_ENTRY_MISSING')
    need(snapshot(root)==first,'PACKAGE_CHANGED_BETWEEN_OBSERVATIONS')
    for path,got in watched.items(): need(read(path)==got,'EXISTING_EVIDENCE_CHANGED_DURING_CAPTURE')
    manifest={'schema':'mmhb-g2-current-package/v1','root':str(root),'file_count':len(rows),'files':rows,
              'raw_stream_sha256':digest,'historical_linkage':'UNVERIFIED','source_to_package_link_verified':False}
    method={'scope':'all regular files recursively in ONE proposed candidate/dist; no exclusions or alternate roots',
            'root_selection':'current isolated candidate plus reported relative dist/server.mjs; validated ONLY against user-reported current digest',
            'sort':'JavaScript default string order / UTF-16 code units','encoding':'UTF-8 relative path, NUL, raw bytes, NUL',
            'raw_stream_omits':'metadata, timestamps and manifest JSON; recorded modes do not enter raw digest',
            'read_bounds':{'files':1200,'entries':4096,'directories':1024,'per_file_bytes':67108864,'total_file_bytes':536870912},
            'generator_sha256':sha(delivery),'application_code_executed':False,'historical_procedure_recovered':False}
    links={'archive':str(archive),'pinned_archived_artifacts':pins,'report_sha256':reports,
           'source_raw_stream_sha256_as_recorded':source_sha,'source_contents_reread':False,
           'source_capture_receipt_sha256_observed_now':sha(watched[archive/'source-capture.result.json'][0])}
    payloads={'package-current.manifest.json':enc(manifest),'package-capture-method.json':enc(method),
              'source-capture-links.json':enc(links),'package-capture-controller.py':delivery}
    record={'status':'CURRENT_PACKAGE_CAPTURED_NOT_G2_ACCEPTANCE','G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
            'package_root_observed':str(root),'package_file_count':len(rows),'package_raw_stream_sha256':digest,
            'server_sha256_observed_now':next(r['sha256'] for r in rows if r['path']=='server.mjs'),
            'artifact_sha256':{n:sha(b) for n,b in payloads.items()},'historical_provenance':'UNRESOLVED',
            'historical_package_root_verified':False,'source_to_package_link_verified':False,
            'full_runtime_closure_verified':False,'main_head_reverified':False,'source_contents_reverified':False,
            'application_source_writes':0,'builds_run':0,'application_tests_run':0,'database_actions':0,'deployments':0,
            'network_operations_requested':0,'agent_requests':0,'observed_inputs_stable_before_receipt':True,
            'next_action':'REVIEW_CURRENT_PACKAGE_MANIFEST_AND_SUCCESSOR_QUALIFICATION_SCOPE;NO_AUTOMATIC_BUILD_TEST_OR_DEPLOY'}
    folder=archive.parent/out_name; result.update(phase='SAVE_NEW_PACKAGE_EVIDENCE',output_directory=str(folder))
    parent=directory(folder.parent)
    try:
        info=os.fstat(parent); need(info.st_uid==os.geteuid() and not info.st_mode&0o022,'EVIDENCE_PARENT_REVIEW')
        try: os.mkdir(folder.name,0o700,dir_fd=parent); created=True; result['partial_archive_may_exist']=True
        except FileExistsError: created=False
    finally: os.close(parent)
    d=directory(folder)
    try:
        info=os.fstat(d); need(info.st_uid==os.geteuid() and not info.st_mode&0o077,'OUTPUT_DIRECTORY_NOT_PRIVATE')
        existing=set(os.listdir(d))
    finally: os.close(d)
    if not created:
        need(existing==set(payloads)|{'result.json'},'EXISTING_PACKAGE_CAPTURE_INCOMPLETE_OR_DIFFERENT_KEEP_IT')
        for name,raw in payloads.items(): need(read(folder/name)[0]==raw,'EXISTING_PACKAGE_CAPTURE_DIFFERS_KEEP_IT')
        need(read(folder/'result.json')[0]==enc(record),'EXISTING_PACKAGE_RECEIPT_DIFFERS_KEEP_IT')
    else:
        for name,raw in payloads.items(): new_file(folder,name,raw); result['new_evidence_files_written'].append(name)
    need(snapshot(root)==first,'PACKAGE_CHANGED_BEFORE_RECEIPT')
    for path,got in watched.items(): need(read(path)==got,'EXISTING_EVIDENCE_CHANGED_BEFORE_RECEIPT')
    for name,raw in payloads.items(): need(read(folder/name)[0]==raw,'NEW_EVIDENCE_CHANGED_BEFORE_RECEIPT')
    if created: new_file(folder,'result.json',enc(record)); result['new_evidence_files_written'].append('result.json')
    result.update(record,phase='COMPLETE',existing_capture_reused=not created,partial_archive_may_exist=False)
    return result

def main():
    r={'command_id':'MMHB-G2-CURRENT-PACKAGE-1','status':'STOPPED','G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
       'new_evidence_files_written':[],'application_source_writes':0,'builds_run':0,'application_tests_run':0,
       'database_actions':0,'deployments':0,'agent_requests':0,'network_operations_requested':0,
       'historical_provenance':'UNRESOLVED','source_to_package_link_verified':False,'partial_archive_may_exist':False}
    def deadline(*_): raise Stop('PACKAGE_CAPTURE_TIME_LIMIT')
    signal.signal(signal.SIGALRM,deadline); signal.alarm(90); os.umask(0o077)
    try:
        need(sys.platform.startswith('linux') and Path.cwd()==ROOT,'RUN_IN_EXISTING_REPLIT_SHELL')
        delivery=globals().get('__controller_bytes__')
        need(isinstance(delivery,bytes) and len(delivery)<=65536,'CONTROLLER_BYTES_REQUIRED')
        collect(CANDIDATE,ARCHIVE,OUT_NAME,SOURCE,EXPECTED,953,PINS,REPORTS,delivery,r); code=0
    except Exception as error:
        r.update(status='STOPPED',reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                 next_action='RETURN_RESULT;KEEP_EVIDENCE;DO_NOT_EDIT_PINS_OR_TRY_ALTERNATE_PACKAGE_ROOTS')
        code=2
    finally: signal.alarm(0)
    print('RESULT='+json.dumps(r,sort_keys=True,separators=(',',':')))
    return code
if __name__=='__main__': raise SystemExit(main())
'''
raw = CONTROLLER.encode('utf-8')
if hashlib.sha256(raw).hexdigest() != 'b7ae45ab966f386213f5eed029657275979e8dc5192d782cdee08b0a2fd79455':
    print('STOP=PACKAGE_COLLECTOR_PASTE_CHANGED;NOTHING_STARTED')
    raise SystemExit(2)
exec(compile(raw, '<verified-current-package-collector>', 'exec'),
     {'__name__':'__main__','__controller_bytes__':raw})
MMHB_G2_PACKAGE_CAPTURE
)
