(
  set -euo pipefail
  cd /home/runner/workspace
  python3 -I - <<'PY'
import hashlib, json, os, pathlib, re, stat, subprocess

ROOT = pathlib.Path('/home/runner/workspace')
EXPECTED = ('459f3956ecf5435a9f37d51c4f32c989ebcd9e7e',
            'f15edf60900ffe2cb91f55809c762ab64f604af7', 'mmhb/deploy-ed35be885b6d')
RUNTIME_SHA = '12b103333ce8c092849989d4f8752d660873ce40ba2b1276c85512a01c5e35bb'
SOURCE = {
 'server/routes/auth.mjs': 'fd4d9d7cfc75e23fc60dde5df5139ffb1fc826a338acf3c9cc7c2faba4ce362c',
 'server/middleware/rateLimit.mjs': 'b8a8255e03ad0873e57b9a22ea264dfeca9a8c855fc4c4caae9e67e41e19b574',
 'server/db/sslConfig.mjs': '5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa',
 'server/app.mjs': 'b45e08aeac03fff78f4bb932b035ada905dad1566298e8b3537957ca553620d7',
 'server/middleware/requestId.mjs': '762e7d3dd687d39ac9e34c1902784074c8b4bb0504eb14aaa5aad8f8397c2d92',
 'package-lock.json': 'b7d2a18cfba708d6bc41d24fa2b18d0dba7e9cf0bea3527586aa62f7d9917112',
 'client/src/pages/admin/AdminTools.jsx': '2dd70fd140c676e284a477042e7220dffaa876e9dcb334ebcfd3545dc34d3d34',
 'client/src/pages/admin/_adminToolsShared.js': '8f0bfce458055e85a6f176656b2c8f4b5fcf4a47dbc90ef72ba387501bef4a38',
}
EVIDENCE = {
 'original/client/src/pages/admin/AdminTools.jsx': SOURCE['client/src/pages/admin/AdminTools.jsx'],
 'original/client/src/pages/admin/_adminToolsShared.js': SOURCE['client/src/pages/admin/_adminToolsShared.js'],
 'candidate/client/src/pages/admin/AdminTools.jsx': 'd5bc2c8e05e998c8620d924841e9736b34229576ffda5e64420928cec59176ae',
 'candidate/client/src/pages/admin/_adminToolsShared.js': '2f0f1438bd600901d37bcd4d1be1f150e3095f1b0aa9f33884b2439055b20d41',
 'monitor-classification.patch': '5a8a5fe95509447d38f2d9eea0b7f3a11ac28ac48be33970be4954e775ff8322',
 'regression-results.json': '0ba233bd6f93bd39a4c73e2908d0459c2dddfd61fa6eeb89c0623a9ad79536d2',
 'regression.cjs': 'a372366364b743b15850cdd2d0965def6965bdf59b911314a775e00efe274318',
 'regression.log': '191508ce1c66c0a045254bf3228c40fd16fc17739f06832a086496033d68f871',
}
SCRIPT_KEYS = ('build','prebuild','postbuild','lint','prelint','postlint','typecheck',
               'pretypecheck','posttypecheck','preinstall','install','postinstall','prepare')
CONFIG = re.compile(r'(?:client/)?(?:(?:vite|eslint|postcss|tailwind)\.config\.[cm]?[jt]s|tsconfig(?:\.[A-Za-z0-9_-]+)?\.json|\.eslintrc(?:\.(?:json|[cm]?js))?)')

def check(ok):
    if not ok: raise RuntimeError('GUARD_FAILED')

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def environment():
    return dict(PATH=os.environ.get('PATH','/usr/bin:/bin'), LC_ALL='C',
        GIT_NO_REPLACE_OBJECTS='1', GIT_OPTIONAL_LOCKS='0', GIT_NO_LAZY_FETCH='1',
        GIT_TERMINAL_PROMPT='0', GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null')

def git(*args):
    return subprocess.check_output(['git','--no-replace-objects','--no-optional-locks',
        '-c','core.fsmonitor=false','-c','core.hooksPath=/dev/null',*args],
        cwd=ROOT,env=environment(),stderr=subprocess.PIPE,timeout=30)

def snapshot():
    return (git('rev-parse','HEAD').decode().strip(),
        git('rev-parse','HEAD^{tree}').decode().strip(),
        git('branch','--show-current').decode().strip(),
        git('status','--porcelain=v1','-z','--untracked-files=all'))

def read(p, limit=16777216):
    check(p.is_file() and not p.is_symlink() and p.resolve()==p and p.stat().st_size<=limit)
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        first=os.fstat(stream.fileno())
        check(stat.S_ISREG(first.st_mode) and first.st_size<=limit)
        raw=stream.read(limit+1)
        last=os.fstat(stream.fileno())
    check(len(raw)<=limit and (first.st_size,first.st_mtime_ns,first.st_ctime_ns)==
        (last.st_size,last.st_mtime_ns,last.st_ctime_ns))
    return raw

def command_view(value):
    check(isinstance(value,str) and len(value)<=4096)
    return value if value in ('vite build','eslint .','tsc --noEmit') else {
        'sha256':sha(value.encode()),'value':'WITHHELD_FOR_PRIVATE_REVIEW'}

def engine_view(value):
    check(isinstance(value,str) and len(value)<=128)
    return value if re.fullmatch(r'[0-9v<>=^~.*| -]+',value) else {'sha256':sha(value.encode()),'value':'WITHHELD'}

def inspect():
    result={'commandId':'MMHB-FRONTEND-BUILD-PREFLIGHT','status':'STOPPED','failedGate':'SOURCE_IDENTITY',
        'sourceWrites':0,'accountQueries':0,'networkRequests':0,'packagesInstalled':0,
        'lintRun':False,'buildRun':False,'browserTested':False,'deployed':False,
        'runtimeContentsRead':False,'credentialsPrinted':False,'releaseQualified':False}
    captured={}
    before=None
    def remember(p,limit=16777216):
        raw=read(p,limit);captured[p]=raw;return raw
    def tracked(name,limit=16777216):
        raw=remember(ROOT/name,limit)
        check(raw==git('show','HEAD:'+name));return raw
    try:
        check(ROOT.resolve()==ROOT and pathlib.Path.cwd().resolve()==ROOT)
        check((ROOT/'.git').is_dir() and not (ROOT/'.git').is_symlink() and (ROOT/'.git').resolve()==ROOT/'.git')
        before=snapshot()
        result['observedSource']=dict(zip(('head','tree','branch'),before[:3]))
        check(before[:3]==EXPECTED and git('rev-parse','--show-toplevel').decode().strip()==str(ROOT))
        result['failedGate']='CHECKOUT_METADATA'
        rows=before[3].split(b'\0')[:-1]
        check(not before[3] or before[3].endswith(b'\0'))
        check(all(row.startswith(b'?? ') and len(row)>3 for row in rows))
        paths=[row[3:] for row in rows];check(len(paths)==len(set(paths)))
        runtime=sorted(p for p in paths if p.startswith(b'.config/') or p==b'.upm/store.json')
        check(len(runtime)==302 and sha(b'\0'.join(runtime))==RUNTIME_SHA)
        result['untrackedPathCount']=len(paths)
        result['failedGate']='EIGHT_SOURCE_PINS'
        for name,pin in SOURCE.items():check(sha(tracked(name))==pin)
        result['failedGate']='PASSED_CANDIDATE_CHECKPOINT'
        parent=ROOT/'.git/mmhb-review-evidence'
        check(parent.is_dir() and not parent.is_symlink() and parent.resolve()==parent)
        directories=sorted(p for p in parent.iterdir() if p.name.startswith('monitor-classification-'))
        check(0<len(directories)<=64)
        matching=[]
        for directory in directories:
            check(directory.is_dir() and not directory.is_symlink() and directory.resolve()==directory)
            summary=json.loads(remember(directory/'summary.json',1048576))
            if summary.get('status')!='MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS':continue
            if summary.get('observedSource')!=result['observedSource']:continue
            check(summary.get('casesPassed')==32 and summary.get('primaryCheckoutPreserved') is True)
            check(all(summary.get(k) is False for k in ('applicationApplied','deployed','releaseQualified')))
            check(summary.get('accountQueries')==0 and summary.get('sourceFilesWritten')==0)
            check(summary.get('evidenceFileSha256')==EVIDENCE)
            for name,pin in EVIDENCE.items():check(sha(remember(directory/name,1048576))==pin)
            manifest=remember(directory/'SHA256SUMS',65536).decode().splitlines()
            check(len(manifest)==len(EVIDENCE) and set(manifest)=={pin+'  '+name for name,pin in EVIDENCE.items()})
            tests=json.loads(captured[directory/'regression-results.json'])
            check(tests.get('status')=='ACTUAL_MONITOR_SYNTHETIC_REGRESSION_PASS' and tests.get('casesPassed')==32)
            check(len(tests['cases'])==32 and all(case.get('status')=='PASS' for case in tests['cases']))
            matching.append(directory)
        check(matching)
        result['evidenceDirectory']=str(matching[-1])
        result['verifiedEquivalentCheckpoints']=len(matching)
        result['candidateCasesVerified']=32
        result['failedGate']='BUILD_CONTRACT'
        files=set(os.fsdecode(p) for p in git('ls-files','-z').split(b'\0') if p)
        packages={}
        for name in ('package.json','client/package.json'):
            if name not in files:continue
            raw=tracked(name,1048576);package=json.loads(raw)
            if name=='package.json':check(package.get('name')=='mymentalhealthbuddy')
            scripts=package.get('scripts',{});check(isinstance(scripts,dict))
            packages[name]={'sha256':sha(raw),'scripts':{key:command_view(scripts[key]) for key in SCRIPT_KEYS if key in scripts},
                'nodeEngine':engine_view(package['engines']['node']) if package.get('engines',{}).get('node') else None}
        check('package.json' in packages and 'build' in packages['package.json']['scripts'])
        lock=json.loads(captured[ROOT/'package-lock.json'])
        locked=lock.get('packages');check(isinstance(locked,dict))
        hooks=sorted(name for name,data in locked.items() if isinstance(data,dict) and data.get('hasInstallScript'))
        check(len(hooks)<=64 and all(re.fullmatch(r'[A-Za-z0-9_./@-]*',name) is not None for name in hooks))
        configs={}
        names=sorted(name for name in files if CONFIG.fullmatch(name));check(len(names)<=32)
        for name in names:
            raw=tracked(name,262144);text=raw.decode()
            configs[name]={'sha256':sha(raw),'envLoadingMentioned':bool(re.search(r'\b(loadEnv|dotenv)\b',text)),
                'networkPrimitivesMentioned':bool(re.search(r'\b(fetch|https|http|connect)\b',text))}
        result['buildContract']={'packages':packages,'lockfileVersion':lock.get('lockfileVersion'),
            'installHookPackages':hooks,'configs':configs,'configModulesExecuted':False}
        result.update(status='READ_ONLY_FRONTEND_BUILD_CONTRACT_CAPTURED',failedGate=None,
            nextGate='REVIEW_BUILD_CONTRACT_AND_PREPARE_ISOLATED_LOCKED_INSTALL')
    except Exception:
        result['status']='STOPPED'
    finally:
        if before is not None:
            try:
                preserved=(snapshot()==before and all(read(p)==raw for p,raw in captured.items()))
            except Exception:preserved=False
            result['inspectedStatePreserved']=preserved
            if not preserved:result.update(status='STOPPED',failedGate='INSPECTED_STATE_CHANGED')
    return result

if __name__=='__main__':
    result=inspect()
    print('RESULT='+json.dumps(result,separators=(',',':')))
    raise SystemExit(0 if result['status']=='READ_ONLY_FRONTEND_BUILD_CONTRACT_CAPTURED' else 2)
PY
)
