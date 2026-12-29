#!/usr/bin/env bash
# Same server packaging checks; add observations from the original Git guard.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_SERVER_OBSERVED_PY'
import hashlib, json, os, re, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
FILE_SHA = 'f706fa48598093a2cd9ee4e76a4e24c44c2dfc1180373646ea9e1626312fec4e'
SOURCE_SHA = 'ea3bb9ba21b35aa117785d48421b4a70e60f7a82f77f21eb66bdb86effa84ff8'
REPORTING_SHA = '1eafc92320bcca984e11e1d83f7518809d5ed3341a67797fa7a97c8012d08ce2'
class Stop(Exception): pass

def sha(raw): return hashlib.sha256(raw).hexdigest()
def stamp(s):
    return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def load():
    path=ROOT/'MMHB-package-server.sh'
    if path.resolve(strict=True)!=path: raise Stop('HELPER_PATH_REQUIRES_REVIEW')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    try:
        before=os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_size>128*1024:
            raise Stop('HELPER_TYPE_OR_SIZE')
    except BaseException:
        os.close(fd);raise
    with os.fdopen(fd,'rb') as stream:
        raw=stream.read(128*1024+1)
        if stamp(before)!=stamp(os.fstat(stream.fileno())) or stamp(before)!=stamp(os.lstat(path)):
            raise Stop('HELPER_CHANGED_DURING_READ')
    if sha(raw)!=FILE_SHA: raise Stop('HELPER_CHECKSUM_MISMATCH')
    text=raw.decode('utf-8'); start="<<'MMHB_SERVER_PACKAGE_PY'\n"; end='\nMMHB_SERVER_PACKAGE_PY\n'
    if text.count(start)!=1 or text.count(end)!=1: raise Stop('HELPER_BOUNDARY_CHANGED')
    source=text.split(start,1)[1].split(end,1)[0]
    if sha(source.encode())!=SOURCE_SHA: raise Stop('HELPER_SOURCE_MISMATCH')
    old="'productionEnvironmentEquivalent':False,"
    if source.count(old)!=1: raise Stop('REPORTING_LOCATION_CHANGED')
    source=source.replace(old,old+"'workspaceIdentityChecks':IDENTITY_CHECKS,",1)
    if sha(source.encode())!=REPORTING_SHA: raise Stop('REPORTING_SOURCE_MISMATCH')
    ns={'__name__':'mmhb_observed_server_packager','IDENTITY_CHECKS':[]}
    exec(compile(source,'<verified-server-packager>','exec'),ns)
    return ns

def safe_label(value):
    if (len(value)>180 or not re.fullmatch(r'[A-Za-z0-9_./+@()-]*',value)
        or re.search(r'(?i)(secret|credential|token|password|patient|@.+\.)',value)):
        return 'REDACTED_SHA256_'+sha(value.encode())[:16]
    return value if value else 'EMPTY_VALUE'

def observe(ns):
    original_guard=ns['git_state']
    def observed_guard():
        original_process=ns['subprocess']
        expected={'root':str(ns['ROOT']),'head':ns['HEAD'],'branch':ns['BRANCH']}
        entry={'expected':expected,'observed':{},'matches':{},'guardPassed':False}
        ns['IDENTITY_CHECKS'].append(entry)
        tails={'root':('rev-parse','--show-toplevel'),
               'head':('rev-parse','--verify','HEAD'),'branch':('branch','--show-current')}
        class Observer:
            def __getattr__(self,name): return getattr(original_process,name)
            def run(self,*args,**kwargs):
                completed=original_process.run(*args,**kwargs)
                argv=tuple(args[0])
                for key,tail in tails.items():
                    if argv[-len(tail):]==tail:
                        raw=completed.stdout
                        value=raw.decode('utf-8','replace').strip()
                        entry['observed'][key]={'value':safe_label(value),
                            'queryExitCode':completed.returncode,'rawOutputSha256':sha(raw)}
                        entry['matches'][key]=value==expected[key]
                return completed
        ns['subprocess']=Observer()
        try:
            state=original_guard()
            entry['guardPassed']=True
            return state
        finally:
            ns['subprocess']=original_process
    ns['git_state']=observed_guard
    return ns

def main():
    previous=signal.getsignal(signal.SIGALRM)
    def timeout(signum,frame): raise Stop('PREPARATION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout);signal.alarm(20)
    try:
        if Path.cwd()!=ROOT: raise Stop('WRONG_WORKSPACE')
        ns=observe(load())
    except Exception as exc:
        reason=str(exc) if isinstance(exc,Stop) else 'HELPER_PREPARATION_FAILED'
        print('RESULT='+json.dumps({'commandId':'MMHB_SERVER_IDENTITY_REPORTING',
            'status':'STOPPED','releaseDecision':'NO_GO','failedGate':'PREPARATION',
            'reason':reason,'errorType':type(exc).__name__,'sourceWrites':0,
            'installRun':False,'buildRun':False,'serverStarted':False,'deployed':False},separators=(',',':')))
        return 2
    finally:
        signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('PROGRESS=SERVER_IDENTITY_REPORTING_READY;SECONDS=0',flush=True)
    # The ORIGINAL guard and all original packaging gates still decide whether work proceeds.
    return ns['main']()

if __name__=='__main__': raise SystemExit(main())
MMHB_SERVER_OBSERVED_PY
)
