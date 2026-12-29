#!/usr/bin/env bash
# Requires the unchanged, checksum-bound MMHB-package-server.sh beside package.json.
# Replaces only the previous pasted continuation; it does not rewrite the packager.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_SERVER_NEXT_PY'
"""Preserve the reviewed candidate; permit clean tracked state or the one excluded mockup edit.
Unknown staged/unstaged changes still stop with their filtered names in the receipt.
No source repair, package install, application startup, or deployment is requested.
"""
import hashlib, json, os, re, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
HELPER = 'MMHB-package-server.sh'
HELPER_SHA = 'f706fa48598093a2cd9ee4e76a4e24c44c2dfc1180373646ea9e1626312fec4e'
SOURCE_SHA = 'ea3bb9ba21b35aa117785d48421b4a70e60f7a82f77f21eb66bdb86effa84ff8'
REVIEW_BASE = '1bb84758325c07db62df23712482bbb83262c62c'
REVIEW_HEAD = '46da9194332197ba449db63d530941f4c464f4b0'
REVIEW_TREE = '21c0971c0b16838913726a8a024b94e953c13889'
CHANGE_SHA = 'b0c84dd5aa783b698c2c71731aafce6c57c4b980c8ce98666238bc6b98f50160'
MOCKUP = 'artifacts/mockup-sandbox/src/.generated/mockup-components.ts'
UNSTAGED_SHA = '9c1df802cf12a7b6d69773e5545b86dca33bea6fded3341b11ae8c04e0405579'
ADDITIONAL_PINS = {
    'server/routes/journal.mjs':'7667310339822db37a6d14ab7acfd692ae8a7b12db4f5ac7455f115a6c689103',
    'server/utils/communityShare.mjs':'e917eb99d0fbb313fa2f896ed8701911990abef13d74514522340ebb560c33c0',
}

class Stop(Exception): pass

def sha(data): return hashlib.sha256(data).hexdigest()
def stamp(s):
    return tuple(getattr(s,k) for k in
                 ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def load():
    path=ROOT/HELPER
    if path.resolve(strict=True)!=path: raise Stop('HELPER_PATH_REQUIRES_REVIEW')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    try:
        before=os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_size>128*1024:
            raise Stop('HELPER_TYPE_OR_SIZE')
    except BaseException:
        os.close(fd);raise
    with os.fdopen(fd,'rb') as f:
        raw=f.read(128*1024+1)
        if stamp(before)!=stamp(os.fstat(f.fileno())) or stamp(before)!=stamp(os.lstat(path)):
            raise Stop('HELPER_CHANGED_DURING_READ')
    if sha(raw)!=HELPER_SHA: raise Stop('HELPER_CHECKSUM_MISMATCH')
    text=raw.decode('utf-8');start="<<'MMHB_SERVER_PACKAGE_PY'\n";end='\nMMHB_SERVER_PACKAGE_PY\n'
    if text.count(start)!=1 or text.count(end)!=1: raise Stop('HELPER_BOUNDARY_CHANGED')
    source=text.split(start,1)[1].split(end,1)[0]
    if sha(source.encode())!=SOURCE_SHA: raise Stop('HELPER_SOURCE_MISMATCH')
    old="'productionEnvironmentEquivalent':False,"
    if source.count(old)!=1: raise Stop('RECEIPT_LOCATION_CHANGED')
    source=source.replace(old,old+"'baselineReconciliation':BASELINE_INFO,",1)
    ns={'__name__':'mmhb_reconciled_server_packager','BASELINE_INFO':{}}
    exec(compile(source,'<verified-packager-with-baseline-report>','exec'),ns)
    return ns

def safe_path(raw):
    text=raw.decode('utf-8','replace')
    if (len(text)>180 or not re.fullmatch(r'[A-Za-z0-9_./() -]+',text)
        or re.search(r'(?i)(secret|credential|token|password|patient|\.env|[a-z0-9]{32})',text)):
        return 'REDACTED_PATH_SHA256_'+sha(raw)
    return text

def diff_summary(raw):
    if raw==b'':
        return {'formatRecognized':True,'count':0,'entries':[],
                'omitted':0,'listSha256':sha(raw)}
    parts=raw.split(b'\0')
    valid=(parts[-1]==b'' and (len(parts)-1)%2==0)
    pairs=list(zip(parts[:-1:2],parts[1:-1:2])) if valid else []
    valid=valid and all(re.fullmatch(b'[ADMTUXB]',status) and path for status,path in pairs)
    return {'formatRecognized':bool(valid),'count':len(pairs) if valid else None,
            'entries':[{'change':status.decode('ascii'),'path':safe_path(path)}
                       for status,path in pairs[:40]] if valid else [],
            'omitted':max(0,len(pairs)-40) if valid else None,'listSha256':sha(raw)}

def unstaged_review(raw):
    previous=b'M\0'+MOCKUP.encode()+b'\0'
    result=diff_summary(raw)
    result.update(policy='CLEAN_OR_EXACT_PREVIOUSLY_REVIEWED_MOCKUP_ONLY',
                  previousListSha256=UNSTAGED_SHA,
                  matchesPreviouslyReportedList=raw==previous and sha(raw)==UNSTAGED_SHA,
                  classification=('CLEAN_TRACKED_WORKTREE' if raw==b'' else
                                  'REVIEWED_MOCKUP_ONLY' if raw==previous and sha(raw)==UNSTAGED_SHA else
                                  'OTHER_UNSTAGED_CHANGE_REQUIRES_REVIEW'),
                  acceptedForPackaging=(raw==b'' or (raw==previous and sha(raw)==UNSTAGED_SHA)))
    return result

def configure(ns):
    check=ns['check']
    check(ns['HEAD']==REVIEW_BASE and len(ns['PINS'])==12,'ORIGINAL_BASELINE_CHANGED')
    check(not set(ADDITIONAL_PINS)&set(ns['PINS']),'ADDITIONAL_PIN_COLLISION')
    ns['HEAD']=REVIEW_HEAD
    ns['PINS'].update(ADDITIONAL_PINS)
    info=ns['BASELINE_INFO']
    info.update(previousHead=REVIEW_BASE,currentHead=REVIEW_HEAD,
                scope='ISOLATED_PACKAGING_ONLY_NOT_WHOLE_COMMIT_ACCEPTANCE',
                committedChangeCount=206,committedChangeListSha256=CHANGE_SHA,
                additionalServerPins=dict(ADDITIONAL_PINS),
                mockupPolicy='PRESERVE_BYTES_AND_EXCLUDE_FROM_CANDIDATE',
                allChangedFileContentsReviewed=False,
                extraIgnoredOrUntrackedFilesFullyReviewed=False,
                continuationVersion='UNSTAGED_POLICY_V2',
                unstagedPolicy='CLEAN_OR_EXACT_PREVIOUSLY_REVIEWED_MOCKUP_ONLY')
    original_git=ns['git_state']
    def git_state():
        state=original_git()  # Same strict guard, now against the explicit reviewed HEAD.
        executable=Path(ns['shutil'].which('git')).resolve(strict=True)
        env={'PATH':str(executable.parent)+':/usr/bin:/bin','LC_ALL':'C',
             'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_OPTIONAL_LOCKS':'0',
             'GIT_NO_LAZY_FETCH':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0'}
        def g(*args):
            p=ns['subprocess'].run([str(executable),'--no-pager','--no-replace-objects',
                '--no-optional-locks','-c','core.fsmonitor=false',*args],cwd=ns['ROOT'],env=env,
                stdin=ns['subprocess'].DEVNULL,stdout=ns['subprocess'].PIPE,
                stderr=ns['subprocess'].DEVNULL,timeout=20)
            check(p.returncode==0 and len(p.stdout)<=8*1024*1024,'RECONCILIATION_GIT_QUERY_FAILED')
            return p.stdout
        check(g('rev-parse',REVIEW_HEAD+'^{tree}').strip()==REVIEW_TREE.encode(),'REVIEWED_TREE_CHANGED')
        g('merge-base','--is-ancestor',REVIEW_BASE,REVIEW_HEAD)
        flags=('--name-status','--no-renames','--no-ext-diff','--no-textconv','-z')
        delta=g('diff-tree','--no-commit-id','-r',*flags,REVIEW_BASE,REVIEW_HEAD,'--')
        check(sha(delta)==CHANGE_SHA and delta.count(b'\0')==412,'REVIEWED_CHANGESET_CHANGED')
        staged=g('diff','--cached',*flags,'--ignore-submodules=none',REVIEW_HEAD,'--')
        info.setdefault('stagedChecks',[]).append(diff_summary(staged))
        check(staged==b'', 'STAGED_CHANGES_REQUIRE_REVIEW')
        unstaged=g('diff-files',*flags,'--ignore-submodules=none','--')
        review=unstaged_review(unstaged)
        info.setdefault('unstagedChecks',[]).append(review)
        check(review['acceptedForPackaging'], 'UNSTAGED_CHANGESET_REQUIRES_REVIEW')
        untracked=g('ls-files','--others','--exclude-standard','-z')
        check(not any(p.startswith((b'server/',b'shared/')) for p in untracked.split(b'\0')),
              'UNTRACKED_SERVER_OR_SHARED_SOURCE_REQUIRES_REVIEW')
        for name,pin in ADDITIONAL_PINS.items():
            check(sha(g('cat-file','blob',REVIEW_HEAD+':'+name))==pin,
                  'COMMITTED_SERVER_REPAIR_DIFFERS',name)
        state['reviewedChangeListSha256']=sha(delta)
        state['unstagedChangeListSha256']=sha(unstaged)
        info['commitChecksPassed']=True
        return state
    ns['git_state']=git_state
    original_controls=ns['controls']
    def controls():
        values=original_controls()  # All original pins, plus the two added server pins.
        check(sha(ns['read'](ns['ROOT']/HELPER,128*1024))==HELPER_SHA,'PACKAGER_FILE_CHANGED')
        values[HELPER]=HELPER_SHA
        manifest=ns['load_json'](ns['FRONT']/'source-manifest.private.json',ns['FRONT_SOURCE_MANIFEST_SHA'])
        entries=ns['validate_entries'](manifest['files'],ns['SOURCE_COUNT'])
        check(MOCKUP not in {e['path'] for e in entries},'MOCKUP_INSIDE_CANDIDATE_SOURCE')
        for e in entries:
            data=ns['pinned'](ns['ROOT']/e['path'],e['sha256'])
            check(len(data)==e['bytes'],'RECORDED_FRONTEND_SOURCE_SIZE_CHANGED',e['path'])
            values['frontend-source:'+e['path']]=e['sha256']
        values['preserved-mockup']=sha(ns['read'](ns['ROOT']/MOCKUP,8*1024*1024))
        info['recordedFrontendSourceFilesMatched']=len(entries)
        info['mockupContentsIncludedInPreservationChecks']=True
        return values
    ns['controls']=controls
    return ns

def main():
    previous=signal.getsignal(signal.SIGALRM)
    def timeout(signum,frame): raise Stop('PREPARATION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout);signal.alarm(20)
    try:
        if Path.cwd()!=ROOT: raise Stop('WRONG_WORKSPACE')
        ns=configure(load())
    except Exception as exc:
        message=str(exc)
        print('RESULT='+json.dumps({'commandId':'MMHB_SERVER_UNSTAGED_CONTINUATION',
            'status':'STOPPED','releaseDecision':'NO_GO','failedGate':'PREPARATION',
            'reason':message if re.fullmatch('[A-Z_]{1,100}',message) else 'PREPARATION_FAILED',
            'errorType':type(exc).__name__,'sourceWrites':0,'installRun':False,
            'buildRun':False,'serverStarted':False,'deployed':False},separators=(',',':')))
        return 2
    finally:
        signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('PROGRESS=SERVER_UNSTAGED_POLICY_READY;SECONDS=0',flush=True)
    return ns['main']()

if __name__=='__main__': raise SystemExit(main())
MMHB_SERVER_NEXT_PY
)
