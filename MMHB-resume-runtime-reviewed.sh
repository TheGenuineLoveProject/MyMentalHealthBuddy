#!/usr/bin/env bash
(
  set -euo pipefail
  cd /home/runner/workspace
  env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_RUNTIME_REVIEW_PY'
import hashlib, json, os, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
FILE = 'MMHB-qualify-runtime.sh'
FILE_SHA = 'd4bd47f0c0ba553eb91979db8432a450c9dc9dabb15ff177a6fcb5b118dadd62'
SOURCE_SHA = '8d374f0e425075cda108bf3d63bc3700f89a137be40db4b5ddca2e378f959953'
UPDATED_SHA = '8458260981b2f85ca7fdf2c19b6f2c3a253657e2f8997ecb2bceb87b2a666d51'
CHANGES = (
 ("'scripts/runtime-package.mjs':'c153dcef90c9c71de89ed31c1090b56f7a91e4415383c7bb346bed9cd09279f3'",
  "'scripts/runtime-package.mjs':'0e66289befdd0bb0c0464082fcc87ddb344e5d676e0683922ad4362535d784a1'"),
 ("'scripts/test-runtime-package.mjs':'9da61965d71830c4a0259ac9a460c03af3e7433825657b07cdf978e79a380289'",
  "'scripts/test-runtime-package.mjs':'92c8252c16aadd2cb162587b92c63f86f87ae6939369acdd2a81d7c77b4fc7b0'"),
 ('def tap_summary(raw,expected=31):','def tap_summary(raw,expected=40):'),
 ("'fullDependencyTreeIntegrityVerified':False,'applicationAcceptanceTestsRun':False,",
  "'fullDependencyTreeIntegrityVerified':False,'applicationAcceptanceTestsRun':False,\n"
  "       'runtimeHelperReference':'ROOTS_CORRECTION_2026_10_10','expectedHelperTests':40,\n"
  "       'runtimeHelperSourceSha256':PINS['scripts/runtime-package.mjs'],\n"
  "       'runtimeHelperTestSha256':PINS['scripts/test-runtime-package.mjs'],"),
)

class Stop(Exception): pass

def sha(data): return hashlib.sha256(data).hexdigest()
def stamp(info):
    return tuple(getattr(info,k) for k in ('st_dev','st_ino','st_size','st_mtime_ns','st_ctime_ns','st_mode'))

def read_delivery():
    path=ROOT/FILE
    if path.resolve(strict=True)!=path: raise Stop('DELIVERY_PATH_REQUIRES_REVIEW')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    try:
        before=os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_size>128*1024:
            raise Stop('DELIVERY_FILE_TYPE_OR_SIZE')
    except BaseException:
        os.close(fd); raise
    with os.fdopen(fd,'rb') as stream:
        raw=stream.read(128*1024+1)
        if stamp(before)!=stamp(os.fstat(stream.fileno())) or stamp(before)!=stamp(os.lstat(path)):
            raise Stop('DELIVERY_CHANGED_DURING_READ')
    if sha(raw)!=FILE_SHA: raise Stop('DELIVERY_CHECKSUM_MISMATCH')
    return raw

def load():
    text=read_delivery().decode('utf-8')
    start="<<'MMHB_RUNTIME_PY'\n"; end='\nMMHB_RUNTIME_PY\n'
    if text.count(start)!=1 or text.count(end)!=1: raise Stop('DELIVERY_BOUNDARY_CHANGED')
    source=text.split(start,1)[1].split(end,1)[0]
    if sha(source.encode())!=SOURCE_SHA: raise Stop('ORIGINAL_QUALIFIER_CHANGED')
    for old,new in CHANGES:
        if source.count(old)!=1: raise Stop('ADAPTER_LOCATION_CHANGED')
        source=source.replace(old,new,1)
    if sha(source.encode())!=UPDATED_SHA: raise Stop('ADAPTED_QUALIFIER_CHANGED')
    ns={'__name__':'mmhb_reviewed_runtime_qualification'}
    exec(compile(source,'<verified-runtime-qualification>','exec'),ns)
    return ns

def inventory(ns):
    rows=[]
    for name,expected in ns['PINS'].items():
        row={'path':name,'expectedSha256':expected}
        try:
            data=ns['read'](ROOT/name,8*1024*1024)
            row.update(state='REGULAR_FILE',bytes=len(data),actualSha256=sha(data),matches=sha(data)==expected)
        except FileNotFoundError: row.update(state='MISSING',matches=False)
        except PermissionError: row.update(state='PERMISSION_DENIED',matches=False)
        except Stop: raise
        except Exception: row.update(state='PATH_OR_READ_REQUIRES_REVIEW',matches=False)
        rows.append(row)
    return rows

def main():
    result={'commandId':'MMHB_RUNTIME_SOURCE_RECONCILIATION','status':'STOPPED','releaseDecision':'NO_GO',
            'sourceWrites':0,'testsRun':False,'installRun':False,'buildRun':False,'deployed':False,
            'nextAction':'RETURN_RESULT_ONLY;DO_NOT_REPLACE_SOURCE_OR_BYPASS_CHECKS'}
    previous=signal.getsignal(signal.SIGALRM)
    def timeout(signum,frame): raise Stop('INPUT_COMPARISON_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout); signal.alarm(30)
    try:
        if Path.cwd()!=ROOT: raise Stop('WRONG_WORKSPACE')
        ns=load(); first=inventory(ns)
        result['checkedInputCount']=len(first)
        result['mismatches']=[row for row in first if not row['matches']]
        result['runtimeHelperPair']=[row for row in first if row['path'] in
            ('scripts/runtime-package.mjs','scripts/test-runtime-package.mjs')]
        second=inventory(ns); read_delivery()
        result['checkedInputHashesStable']=first==second
        if first!=second: raise Stop('CHECKED_INPUTS_CHANGED')
        if result['mismatches']: raise Stop('CURRENT_INPUTS_DO_NOT_MATCH_REVIEWED_CORRECTION')
    except Exception as exc:
        result['reason']=str(exc) if isinstance(exc,Stop) else 'INPUT_RECONCILIATION_FAILED'
        result['errorType']=type(exc).__name__
        print('RESULT='+json.dumps(result,separators=(',',':')))
        return 2
    finally:
        signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('PROGRESS=REVIEWED_RUNTIME_HELPER_PAIR_MATCHES;SECONDS=0',flush=True)
    # Repeats ALL original qualification checks; creates no replacement source files.
    return ns['main']()

if __name__=='__main__': raise SystemExit(main())
MMHB_RUNTIME_REVIEW_PY
)
