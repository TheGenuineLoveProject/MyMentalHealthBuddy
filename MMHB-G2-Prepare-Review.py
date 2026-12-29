#!/usr/bin/env python3
"""Create a private, explicit G2 code/evidence review export; do NOT run the app.

This is a transfer of selected existing files as text, not a qualification.
Only a new ignored folder and its files are written. No package tree rehash,
application imports, builds, tests, DB operations, remote calls or deployment.
One read-only git check-ignore verifies exclusion of the export. No raw logs,
.env files, database data, private keys, node_modules or compiled bundles copied.
Source may contain embedded sensitive information: review before sharing.
"""
from __future__ import annotations
import hashlib, json, os, re, signal, stat, subprocess, shutil, sys
from pathlib import Path

ROOT = Path('/home/runner/workspace')
CANDIDATE_REL = '.local/qualification/g2-totp-509810b'
OBSERVATION_REL = '.git/mmhb-review-evidence/g2-current-package-e000c47737906ab4-v1'
OUTPUT_REL = 'MMHB-G2-REVIEW-EXPORT'
OUTPUT_NAME = 'MMHB-G2-Qualification-Review.txt'
SOURCE_SHA = 'bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3'
PACKAGE_SHA = 'e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e'
SERVER_SHA = '31306657a01069fa347addcb32343dd5d355751e6e3bef0b4d6cc9732d24c22d'
EVIDENCE_PINS = {
 'source-current.manifest.json': '72a1c45492fcbb95316fe4bd4e92700db90fa6a001545250cb3062ddbb7fc211',
 'package-current.manifest.json': '0c12b673ffd73f4238c7ccbe18b46c81c4f5a35e5578d2c6e418731ef4b1e2ad',
 'method.json': '1318cd9f664dc1bcf6bc50375747b626fe570e2169bb1194c5ecdc8ba68d6fd2',
}
REPORT_PINS = {
 'G2-CONTINUATION-EVIDENCE.md': '8caaf8ea5797298a934201ceb6465c9d6a9a7d3444232a24ad93bbcd08da5374',
 'G2-CLOCK-EVIDENCE.md': '1cda895444069b1e73a170908e6e7720ada5bbd3b2924671fe837e5de3e0eed8',
}
REQUIRED_SOURCE = (
 'package.json', 'package-lock.json', 'server/auth/mfa.service.mjs',
 'server/routes/auth.mjs', 'server/routes/account.mjs',
 'server/services/mfaTotpLogin.service.mjs', 'server/services/mfaRecoveryLogin.service.mjs',
 'server/services/sessionBoundary.mjs', 'server/services/mfaChallenges.service.mjs',
 'server/db/migrations/mfa-totp-replay.sql',
)
OPTIONAL_SOURCE = (
 'server/app.mjs', 'server/startupReadiness.mjs', 'server/db/client.mjs',
 'server/db/connection.mjs', 'server/db/ensureSchema.mjs', 'shared/schema.mjs',
)
BUILDER_PATHS = ('scripts/build-server.mjs', 'scripts/runtime-package.mjs')
MAX_FILE = 4 * 1024 * 1024
MAX_BYTES = 16 * 1024 * 1024
MAX_SCRIPT_COUNT = 24
MAX_TOP_ENTRIES = 256
SCRIPT_EXT = ('.mjs', '.cjs', '.js', '.sh', '.py')
SCRIPT_WORD = re.compile(r'(?:^|[-_.])(g2|test|tests|run|runner|worker|restart|clock|build|harness|verify|qualification)(?:[-_.]|$)', re.I)
HIGH_CONFIDENCE_SECRET = re.compile(
 r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|'
 r'\b(?:sk_live_|rk_live_)[A-Za-z0-9]{16,}|'
 r'\bsk-proj-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{25,}|'
 r'\bgithub_pat_[A-Za-z0-9_]{25,}|\bAKIA[0-9A-Z]{16}\b|'
 r'\bxox[baprs]-[A-Za-z0-9-]{20,}')

class Stop(Exception): pass

def need(ok, code):
    if not ok: raise Stop(code)

def sha(raw): return hashlib.sha256(raw).hexdigest()
def encode(obj):
    return (json.dumps(obj, ensure_ascii=True, sort_keys=True, indent=2, allow_nan=False)+'\n').encode('ascii')
def stamp(s):
    return (s.st_dev,s.st_ino,s.st_mode,s.st_nlink,s.st_uid,s.st_gid,s.st_size,s.st_mtime_ns,s.st_ctime_ns)
def rel(name):
    need(isinstance(name,str) and name and not name.startswith('/') and '\\' not in name and
         all(p not in ('','.','..') for p in name.split('/')) and len(name.encode('utf-8'))<=2048 and
         not any(ord(c)<32 or ord(c)==127 or 0xD800<=ord(c)<=0xDFFF for c in name),'UNSAFE_RELATIVE_PATH')
    return name

def dirfd(path):
    path=Path(path); need(path.is_absolute() and '..' not in path.parts,'UNSAFE_DIRECTORY')
    fd=os.open('/',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            child=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd); fd=child
        return fd
    except BaseException:
        os.close(fd); raise

def read(path,limit=MAX_FILE):
    path=Path(path); parent=dirfd(path.parent)
    try:
        fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent)
        with os.fdopen(fd,'rb') as f:
            before=os.fstat(f.fileno())
            need(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE')
            data=f.read(limit+1)
            need(len(data)==before.st_size and len(data)<=limit and stamp(before)==stamp(os.fstat(f.fileno()))==
                 stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),'INPUT_CHANGED_DURING_READ')
            return data,stamp(before)
    finally: os.close(parent)

def parse(raw):
    def pairs(items):
        result={}
        for k,v in items:
            need(k not in result,'DUPLICATE_JSON_KEY'); result[k]=v
        return result
    def bad(_): raise Stop('INVALID_JSON_NUMBER')
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=bad)

def text(raw):
    value=raw.decode('utf-8')
    need(not any(ord(c)<32 and c not in '\n\r\t' for c in value),'NON_TEXT_REVIEW_INPUT')
    need(HIGH_CONFIDENCE_SECRET.search(value) is None,'POSSIBLE_EMBEDDED_SECRET_DO_NOT_SHARE')
    return value

def manifest(raw,root,count,digest,source=False):
    m=parse(raw)
    need(isinstance(m,dict) and m.get('root')==str(root) and type(m.get('file_count')) is int and
         m['file_count']==count and m.get('raw_stream_sha256')==digest,'MANIFEST_IDENTITY_MISMATCH')
    rows=m.get('files'); need(isinstance(rows,list) and len(rows)==count,'MANIFEST_COUNT_MISMATCH')
    by={}
    for row in rows:
        need(isinstance(row,dict) and set(row)=={'path','type','bytes','sha256','mode_octal'},'MANIFEST_ROW_SHAPE')
        name=rel(row['path'])
        need(name not in by and row['type']=='regular' and type(row['bytes']) is int and
             0<=row['bytes']<=64*1024*1024 and isinstance(row['sha256'],str) and
             re.fullmatch('[a-f0-9]{64}',row['sha256']) and isinstance(row['mode_octal'],str) and
             re.fullmatch('0o[0-7]{1,4}',row['mode_octal']),'MANIFEST_ROW_INVALID')
        if source:
            need(name in ('package.json','package-lock.json') or name.startswith(('server/','shared/')),
                 'SOURCE_SCOPE_UNEXPECTED')
        by[name]=row
    need(list(by)==sorted(by,key=lambda p:p.encode('utf-16-be')),'MANIFEST_ORDER_INVALID')
    return by

def direct_scripts(candidate):
    """Names only initially; bounded top level, never recurse or read raw logs."""
    fd=dirfd(candidate)
    try:
        names=os.listdir(fd); need(len(names)<=MAX_TOP_ENTRIES,'TOP_LEVEL_ENTRY_LIMIT')
        chosen=[]
        for name in sorted(names):
            rel(name)
            if '/' in name or not name.lower().endswith(SCRIPT_EXT) or not SCRIPT_WORD.search(name): continue
            need(not name.startswith('.') and not any(w in name.lower() for w in
                 ('secret','credential','password','token','private','backup','before')),'SENSITIVE_RUNNER_NAME_REFUSED')
            info=os.stat(name,dir_fd=fd,follow_symlinks=False)
            need(stat.S_ISREG(info.st_mode),'RUNNER_SYMLINK_OR_SPECIAL_FILE')
            chosen.append(name)
        need(len(chosen)<=MAX_SCRIPT_COUNT,'TOO_MANY_TOP_LEVEL_RUNNERS')
        return chosen
    finally: os.close(fd)

def collect(root,*,evidence_pins=EVIDENCE_PINS,report_pins=REPORT_PINS,source_count=417,package_count=953,
            source_sha=SOURCE_SHA,package_sha=PACKAGE_SHA,server_sha=SERVER_SHA):
    candidate=root/CANDIDATE_REL; evidence=root/OBSERVATION_REL
    watched={}; payload=[]; absent=[]; absent_paths=[]; selected_source=[]; used=0
    def take(path,member,classification,pin=None,row=None,optional=False):
        nonlocal used
        try: raw,info=read(path)
        except FileNotFoundError:
            if optional:
                absent.append({'member':member,'state':'NOT_PRESENT_AT_NAMED_LOCATION'}); absent_paths.append(path); return None
            raise
        need(pin is None or sha(raw)==pin,'PINNED_REVIEW_INPUT_CHANGED')
        if row:
            need(len(raw)==row['bytes'] and sha(raw)==row['sha256'] and
                 oct(stat.S_IMODE(info[2]))==row['mode_octal'],'SELECTED_SOURCE_CHANGED')
        value=text(raw); used+=len(raw); need(used<=MAX_BYTES,'REVIEW_BYTE_BUDGET')
        watched[path]=(raw,info)
        payload.append({'member':rel(member),'classification':classification,'bytes':len(raw),
                        'sha256':sha(raw),'utf8_content':value})
        return raw
    for name,pin in evidence_pins.items(): take(evidence/name,'evidence/'+name,'PINNED_CURRENT_OBSERVATION',pin)
    rows=manifest(watched[evidence/'source-current.manifest.json'][0],candidate,source_count,source_sha,True)
    package_rows=manifest(watched[evidence/'package-current.manifest.json'][0],candidate/'dist',package_count,package_sha)
    need(package_rows.get('server.mjs',{}).get('sha256')==server_sha,'RECORDED_SERVER_IDENTITY_MISMATCH')
    rr=take(evidence/'result.json','evidence/package-capture.result.json','RECEIPT_FIELDS_CHECKED_NOT_PREVIOUSLY_HASH_PINNED')
    receipt=parse(rr)
    required={'command_id':'MMHB-G2-CURRENT-PACKAGE-CHECK-1','status':'CURRENT_PACKAGE_CAPTURED_NOT_G2_ACCEPTANCE',
              'G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO','source_root':str(candidate),
              'package_root_observed':str(candidate/'dist'),'source_file_count':source_count,
              'package_file_count':package_count,'source_raw_stream_sha256':source_sha,
              'package_raw_stream_sha256':package_sha,'server_file_sha256_observed_now':server_sha,
              'source_to_build_link_verified':False,'historical_provenance':'UNRESOLVED',
              'current_package_matches_reported_fingerprint':True,'two_observations_agree':True}
    need(all(type(receipt.get(k)) is type(v) and receipt[k]==v for k,v in required.items()),'RECEIPT_FIELDS_DISAGREE')
    need(isinstance(receipt.get('artifact_sha256'),dict) and all(receipt['artifact_sha256'].get(n)==h
         for n,h in evidence_pins.items()),'RECEIPT_ARTIFACT_DIGESTS_DISAGREE')
    for name,pin in report_pins.items(): take(candidate/name,'reports/'+name,'PINNED_SCOPED_HISTORICAL_REPORT',pin)
    for name in REQUIRED_SOURCE+OPTIONAL_SOURCE:
        if name not in rows:
            need(name in OPTIONAL_SOURCE,'REQUIRED_SOURCE_NOT_IN_MANIFEST')
            absent.append({'member':'candidate/'+name,'state':'NOT_IN_CAPTURED_SOURCE_MANIFEST'}); continue
        take(candidate/name,'candidate/'+name,'SELECTED_SOURCE_MATCHES_CAPTURED_MANIFEST',row=rows[name])
        selected_source.append(name)
    for label,base in (('candidate',candidate),('main-observed',root)):
        for name in BUILDER_PATHS:
            take(base/name,label+'/'+name,'OBSERVED_BUILD_SCRIPT_NOT_IN_SOURCE_MANIFEST',optional=True)
    runner_names=direct_scripts(candidate)
    for name in runner_names:
        take(candidate/name,'candidate-runners/'+name,'OBSERVED_RUNNER_NOT_QUALIFIED_OR_EXECUTED')
    def recheck():
        for path,old in watched.items(): need(read(path)==old,'REVIEW_INPUT_CHANGED_DURING_EXPORT')
        need(direct_scripts(candidate)==runner_names,'RUNNER_SET_CHANGED_DURING_EXPORT')
        for path in absent_paths:
            try: read(path)
            except FileNotFoundError: continue
            raise Stop('OPTIONAL_INPUT_APPEARED_DURING_EXPORT')
    recheck()
    result={'schema':'mmhb-g2-code-review-transfer/v1',
      'purpose':'Review the actual G2 source changes, build recipe and test isolation before successor qualification.',
      'source_fingerprint_as_recorded':source_sha,'package_fingerprint_as_recorded':package_sha,
      'server_file_sha256_as_recorded':server_sha,'source_root':str(candidate),
      'historical_provenance':'UNRESOLVED_NOT_RECONSTRUCTED_BY_EXPORT','G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
      'selected_source_files_rechecked':selected_source,'selected_runner_files_observed':runner_names,
      'missing_optional_inputs':absent,'files':payload,
      'limitations':['Not a build, integration, test pass, signature, or historical attestation.',
                    'Not all 417 source files were reread. No compiled package files were reread.',
                    'Build scripts and top-level test runners are observations, not qualified execution instructions.',
                    'A filename/known-secret-prefix check is not a comprehensive secret or personal-data scan.',
                    'Private code and evidence. Review before uploading; do not publish this file.'],
      'review_queue':['Read the actual TOTP repair and enrollment/reset/session interactions.',
                      'Inspect builder, transitive build imports, dependency/toolchain identity and resource-copy behavior.',
                      'Inspect test runners for DB/network/process side effects and map existing test identities.',
                      'Define a separately authorized build/test run with manifest-bound inputs and disposable state.']}
    return encode(result),recheck,{'selected_source_files':len(selected_source),'observed_runner_files':len(runner_names),
                                  'missing_optional_inputs':len(absent),'exported_records':len(payload)}

def private_folder(root,name):
    rel(name); need('/' not in name,'OUTPUT_NAME_UNEXPECTED')
    fd=dirfd(root)
    try:
        try: os.mkdir(name,0o700,dir_fd=fd)
        except FileExistsError: pass
    finally: os.close(fd)
    directory=root/name; fd=dirfd(directory)
    try:
        info=os.fstat(fd)
        need(info.st_uid==os.geteuid() and not info.st_mode&0o077,'EXPORT_DIRECTORY_NOT_PRIVATE')
        need(set(os.listdir(fd)).issubset({'.gitignore',OUTPUT_NAME}),'EXPORT_DIRECTORY_HAS_UNEXPECTED_FILES')
    finally: os.close(fd)
    return directory

def put_or_reuse(directory,name,raw):
    fd=dirfd(directory)
    try:
        try: out=os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd)
        except FileExistsError:
            data,info=read(directory/name,MAX_BYTES*2)
            need(info[4]==os.geteuid() and not info[2]&0o077 and data==raw,'EXISTING_EXPORT_DIFFERS_KEEP_IT')
            return True
        with os.fdopen(out,'wb') as f:
            f.write(raw); f.flush(); os.fsync(f.fileno())
        os.fsync(fd)
    finally: os.close(fd)
    need(read(directory/name,MAX_BYTES*2)[0]==raw,'EXPORT_READBACK_FAILED')
    return False

def confirm_ignored(root,relative_target):
    raw=shutil.which('git'); need(raw is not None,'SYSTEM_GIT_REQUIRED_NO_INSTALL')
    git=Path(raw).resolve(strict=True)
    need(not git.is_relative_to(root) and stat.S_ISREG(git.stat().st_mode) and
         not git.stat().st_mode&0o022,'SYSTEM_GIT_PATH_REQUIRES_REVIEW')
    env={'PATH':str(git.parent)+':/usr/bin:/bin','LC_ALL':'C','GIT_CONFIG_NOSYSTEM':'1',
         'GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1',
         'GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':''}
    run=subprocess.run([str(git),'--no-pager','--no-replace-objects','--no-optional-locks',
        '-c','core.fsmonitor=false','check-ignore','-q','--',relative_target],cwd=root,env=env,
        stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15)
    need(run.returncode==0,'EXPORT_GIT_IGNORE_NOT_CONFIRMED')

def main():
    result={'command_id':'MMHB-G2-PREPARE-CODE-REVIEW-1','status':'STOPPED','G2_STATUS':'OPEN',
      'RELEASE_DECISION':'NO_GO','application_source_writes':0,'application_tests_run':0,'builds_run':0,
      'database_actions':0,'deployments':0,'agent_requests':0,'network_operations_requested':0,
      'full_current_source_tree_reverified':False,'package_bytes_rechecked':False,
      'automatic_upload':False,'git_ignore_check_attempted':False,'export_file_may_exist':False}
    def timeout(*_): raise Stop('REVIEW_EXPORT_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout); signal.alarm(90); os.umask(0o077)
    try:
        need(sys.platform.startswith('linux') and Path.cwd()==ROOT,'USE_EXISTING_MMHB_REPLIT_SHELL')
        payload,recheck,counts=collect(ROOT)
        need(len(payload)<=MAX_BYTES*2,'ENCODED_EXPORT_BYTE_BUDGET')
        output=private_folder(ROOT,OUTPUT_REL)
        put_or_reuse(output,'.gitignore',b'*\n')
        result['git_ignore_check_attempted']=True
        confirm_ignored(ROOT,OUTPUT_REL+'/'+OUTPUT_NAME)
        recheck()
        result['export_file_may_exist']=True
        reused=put_or_reuse(output,OUTPUT_NAME,payload)
        recheck()
        need(read(output/OUTPUT_NAME,MAX_BYTES*2)[0]==payload,'FINAL_EXPORT_CHANGED')
        result.update(counts,status='G2_REVIEW_FILE_PREPARED_NOT_ACCEPTANCE',
            export_path=OUTPUT_REL+'/'+OUTPUT_NAME,export_bytes=len(payload),export_sha256=sha(payload),
            existing_identical_export_reused=reused,selected_inputs_stable=True,
            raw_contents_printed=False,secret_free_certified=False,
            next_action='PRIVATELY_REVIEW_EXPORT_THEN_ATTACH_REVIEW_FILE;NO_BUILD_TEST_OR_DEPLOY')
        code=0
    except BaseException as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      next_action='RETURN_FIXED_ERROR_CODE;PRESERVE_INPUTS_AND_ANY_OUTPUT;DO_NOT_BYPASS_CHECKS')
        code=2
    finally: signal.alarm(0)
    print('RESULT='+json.dumps(result,sort_keys=True,separators=(',',':')))
    return code
if __name__=='__main__': raise SystemExit(main())
