#!/usr/bin/env bash
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_PREREQUISITES_PY'
"""Read fixed preflight inputs without invoking Node, npm, Git or the packager."""
import hashlib, json, os, re, shutil, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
INSTALL = ROOT / '.git/mmhb-review-evidence/recovery-20261019-v1/mmhb-npm-vendor-20261016-g3mv9c5u/project'
NODE = Path('/nix/store/s7awkfc4pym4zj139fsxrjs5xwf5hhnd-nodejs-24.13.0-wrapped/bin/node')
NODE_SHA = 'a2fc88ef460a3c98b07dde6a841b6904e50e9f6ae3349ec7cb6258a33bd3f1c5'
LOCK_SHA = '8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254'

class Stop(Exception): pass

def stamp(s):
    return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def inspect(path, limit, expected=None, metadata=None):
    row={'path':str(path)}; current=Path(path.anchor)
    try:
        for part in path.parts[1:]:
            current/=part; info=os.lstat(current)
            if stat.S_ISLNK(info.st_mode):
                return dict(row,state='SYMLINK_REQUIRES_REVIEW',checkedComponent=str(current))
            if current!=path and not stat.S_ISDIR(info.st_mode):
                return dict(row,state='PARENT_NOT_DIRECTORY',checkedComponent=str(current))
        if not stat.S_ISREG(info.st_mode) or info.st_size>limit:
            return dict(row,state='FILE_TYPE_OR_SIZE_REQUIRES_REVIEW')
        fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
        with os.fdopen(fd,'rb') as f:
            first=os.fstat(f.fileno())
            if stamp(first)!=stamp(info): raise Stop('FILE_CHANGED_BEFORE_READ')
            digest=hashlib.sha256(); chunks=[]; total=0
            while True:
                block=f.read(min(65536,limit+1-total))
                if not block: break
                total+=len(block)
                if total>limit: raise Stop('READ_LIMIT_EXCEEDED')
                digest.update(block)
                if metadata: chunks.append(block)
            if stamp(first)!=stamp(os.fstat(f.fileno())) or stamp(first)!=stamp(os.lstat(path)):
                raise Stop('FILE_CHANGED_DURING_READ')
        row.update(state='REGULAR_FILE',bytes=total,sha256=digest.hexdigest())
        if expected: row['matchesExpectedSha256']=row['sha256']==expected
        if metadata and (not expected or row['matchesExpectedSha256']):
            try:
                obj=json.loads(b''.join(chunks))
                if not isinstance(obj,dict): raise ValueError()
                if metadata=='lock': obj=obj.get('packages',{}).get('node_modules/esbuild')
                row['esbuildEntryPresent']=isinstance(obj,dict)
                if isinstance(obj,dict):
                    version=obj.get('version')
                    row['version']=version if isinstance(version,str) and re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+',version) else 'UNRECOGNIZED'
                    if metadata=='package': row['nameIsEsbuild']=obj.get('name')=='esbuild'
            except (ValueError,TypeError,AttributeError,RecursionError): row['metadataState']='NOT_PARSED'
        return row
    except FileNotFoundError:
        return dict(row,state='MISSING_PATH_OR_PARENT',checkedComponent=str(current))
    except PermissionError:
        return dict(row,state='PERMISSION_DENIED',checkedComponent=str(current))

def snapshot():
    specs={
        'pinnedNode':(NODE,256*1024*1024,NODE_SHA,None),
        'savedLock':(INSTALL/'package-lock.json',8*1024*1024,LOCK_SHA,'lock'),
        'esbuildPackage':(INSTALL/'node_modules/esbuild/package.json',128*1024,None,'package'),
        'esbuildEntry':(INSTALL/'node_modules/esbuild/lib/main.js',8*1024*1024,None,None),
    }
    out={'checks':{key:inspect(*args) for key,args in specs.items()}}
    value=shutil.which('node')
    out['nodeOnPath']={'found':value is not None,'executed':False}
    if value:
        candidate=Path(value).absolute()
        # Only report/read a discovered system Node; never execute or adopt it.
        try:
            resolved=candidate.resolve(strict=True)
            allowed=any(resolved.is_relative_to(Path(p)) for p in ('/nix/store','/usr','/opt'))
            if allowed and not resolved.is_relative_to(ROOT) and resolved.name=='node':
                out['nodeOnPath'].update(inspect(resolved,256*1024*1024,NODE_SHA))
                out['nodeOnPath']['samePathAsPinned']=resolved==NODE
            else: out['nodeOnPath']['state']='UNREVIEWED_LOCATION_NOT_READ'
        except (OSError,RuntimeError): out['nodeOnPath']['state']='PATH_RESOLUTION_FAILED'
    return out

def main():
    result={'commandId':'MMHB_SERVER_PREREQUISITE_PATHS','status':'STOPPED','releaseDecision':'NO_GO',
        'sourceWrites':0,'nodeExecuted':False,'installRun':False,'testsRun':False,'buildRun':False,
        'serverStarted':False,'deployed':False,'rawContentsPrinted':False,
        'nextAction':'RETURN_RESULT_ONLY;DO_NOT_REINSTALL_REPIN_OR_RERUN_PACKAGING'}
    def timeout(signum,frame): raise Stop('INSPECTION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout);signal.alarm(30)
    try:
        if Path.cwd()!=ROOT: raise Stop('WRONG_WORKSPACE')
        first=snapshot();result.update(first)
        result['checkedStateStable']=snapshot()==first
        if not result['checkedStateStable']: raise Stop('CHECKED_PATHS_CHANGED')
        result['status']='READ_ONLY_SERVER_PREREQUISITES_CAPTURED'
    except Exception as exc:
        result['reason']=str(exc) if isinstance(exc,Stop) else 'BOUNDED_INSPECTION_FAILED'
        result['errorType']=type(exc).__name__
    finally: signal.alarm(0)
    print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='READ_ONLY_SERVER_PREREQUISITES_CAPTURED' else 2

if __name__=='__main__': raise SystemExit(main())
MMHB_PREREQUISITES_PY
)
