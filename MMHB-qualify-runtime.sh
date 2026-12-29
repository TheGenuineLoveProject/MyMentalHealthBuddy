#!/usr/bin/env bash
# Reuse retained npm dependencies; qualify copied runtime packages, without starting MMHB.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_RUNTIME_PY'
"""Qualify a copied runtime package closure; never start MMHB or reinstall."""
import hashlib, json, os, re, selectors, shutil, signal, stat, subprocess, sys, time
from pathlib import Path, PurePosixPath

ROOT = Path('/home/runner/workspace')
BASE = ROOT / '.git/mmhb-review-evidence'
OLD = BASE / 'recovery-20261019-v1'
INSTALL = OLD / 'mmhb-npm-vendor-20261016-g3mv9c5u'
JOB = BASE / 'runtime-package-qualification-v1'
NODE = Path('/nix/store/s7awkfc4pym4zj139fsxrjs5xwf5hhnd-nodejs-24.13.0-wrapped/bin/node')
NODE_SHA = 'a2fc88ef460a3c98b07dde6a841b6904e50e9f6ae3349ec7cb6258a33bd3f1c5'
HEAD = '1bb84758325c07db62df23712482bbb83262c62c'
BRANCH = 'mmhb/deploy-ed35be885b6d'
PINS = {
 'package.json':'0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66',
 'package-lock.json':'8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254',
 'scripts/build-server.mjs':'6c3536f15a387597f75f8b50d565ca8fb4fe222831032940144d09b0e1698c03',
 'scripts/runtime-package.mjs':'c153dcef90c9c71de89ed31c1090b56f7a91e4415383c7bb346bed9cd09279f3',
 'scripts/test-runtime-package.mjs':'9da61965d71830c4a0259ac9a460c03af3e7433825657b07cdf978e79a380289',
 'server/app.mjs':'8c9eefefc1193d2b5a8654197c0c864893285e4cb2d9d98b523f334cc5f3bbfa',
 'server/startupReadiness.mjs':'22747454dfdbd1e04e1f82c6e6ae046206d2ef16e0a40c8ea26fec33403e60f3',
 'server/db/ensureSchema.mjs':'f8db060b03d1b85c632cc8a183d9843fe05701a73fdcd9e3a2c752fdafacf451',
 'server/db/schema.canonical.sql':'e92e18c4d6bbfdf6faef7760e1116aa786b7b9dddc266db37c2f03998913e712',
 'shared/schema.mjs':'bcd740ef7e5ffcb76d41c375ad8018a1d620c9854a995e86cd3ee2236607efa9',
 '.replit':'2b34e162e3f8ece6be11807bdcc899b506f3fc04809d7221b654afeaeef17bc2',
}
INSTALL_RECEIPT_SHA = '56fea404c37ca7ef5f4a2da89762a7a93f1d7169db3836d6f9ec3eafb45d007d'
FRONT_MANIFEST_SHA = 'f8a638f644fdb8f0f3ac841939e8552dfd045076aaa1b05e2c08610286c6155f'
FRONT_RECEIPT_SHA = 'd4e5151f7000946453a865e916c65fb5e2e0da8afaf52f70f40c377e1cd8d64d'
MAX_LOG = 8 * 1024 * 1024
MAX_FILE = 64 * 1024 * 1024

class Stop(Exception):
    def __init__(self, code, path=None): self.code, self.path = code, path; super().__init__(code)

def sha(raw): return hashlib.sha256(raw).hexdigest()
def canonical(value): return json.dumps(value,sort_keys=True,separators=(',',':')).encode()
def check(ok, code, path=None):
    if not ok: raise Stop(code, path)
def fingerprint(st): return tuple(getattr(st,k) for k in ('st_dev','st_ino','st_size','st_mtime_ns','st_ctime_ns','st_mode'))

def directory(path, private=False):
    path=Path(path)
    check(path.is_absolute(),'ABSOLUTE_PATH_REQUIRED')
    current=Path(path.anchor)
    for part in path.parts[1:]:
        current/=part
        st=os.lstat(current)
        check(stat.S_ISDIR(st.st_mode) and not stat.S_ISLNK(st.st_mode),'NONORDINARY_DIRECTORY',str(path))
    if private:
        check(st.st_uid==os.geteuid() and not st.st_mode & 0o077,'PRIVATE_DIRECTORY_REQUIRED',str(path))

def read(path, limit=MAX_FILE):
    path=Path(path);directory(path.parent)
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as f:
        before=os.fstat(f.fileno())
        check(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE',str(path))
        data=f.read(limit+1);after=os.fstat(f.fileno())
        check(len(data)<=limit and fingerprint(before)==fingerprint(after),'FILE_CHANGED_DURING_READ',str(path))
        check(fingerprint(os.lstat(path))==fingerprint(after),'FILE_REPLACED_DURING_READ',str(path))
    return data

def put(path,data):
    path=Path(path);directory(path.parent)
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as f: f.write(data)

def tool(name):
    value=shutil.which(name)
    check(value is not None,'SYSTEM_TOOL_UNAVAILABLE',name)
    p=Path(value).resolve(strict=True)
    check(not p.is_relative_to(ROOT) and p.is_file() and os.access(p,os.X_OK),'SYSTEM_TOOL_REQUIRES_REVIEW',name)
    check(not p.stat().st_mode & 0o022,'SYSTEM_TOOL_WRITABLE',name)
    return p

def git_state(root, git):
    env={'PATH':os.environ.get('PATH','/usr/bin:/bin'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
      'GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0','LC_ALL':'C'}
    def g(*args):
        p=subprocess.run([str(git),'--no-pager','--no-replace-objects','--no-optional-locks','-c','core.fsmonitor=false',*args],
          cwd=root,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=15)
        check(p.returncode==0 and len(p.stdout)<=8*1024*1024,'GIT_READ_FAILED');return p.stdout
    top=g('rev-parse','--show-toplevel').decode().strip();head=g('rev-parse','--verify','HEAD').decode().strip()
    branch=g('branch','--show-current').decode().strip()
    check(top==str(root) and head==HEAD and branch==BRANCH,'SOURCE_IDENTITY_CHANGED')
    status=g('status','--porcelain=v1','-z','--untracked-files=all')
    return {'head':head,'branch':branch,'statusSha256':sha(status)}

def pinned_snapshot():
    values={}
    for relative,pin in PINS.items():
        data=read(ROOT/relative)
        check(sha(data)==pin,'REVIEWED_INPUT_CHANGED',relative);values[relative]=sha(data)
    for name,pin in (('package.json',PINS['package.json']),('package-lock.json',PINS['package-lock.json'])):
        data=read(INSTALL/'project'/name)
        check(sha(data)==pin,'SAVED_INSTALL_INPUT_CHANGED',name)
        values[str((INSTALL/'project'/name).relative_to(ROOT))]=sha(data)
    raw=read(INSTALL/'receipt.json');check(sha(raw)==INSTALL_RECEIPT_SHA,'INSTALL_RECEIPT_CHANGED')
    receipt=json.loads(raw)
    check(receipt.get('status')=='ISOLATED_ORIGINAL_LOCK_WITH_VENDOR_PASS' and receipt.get('installExitCode')==0,
          'INSTALL_RECEIPT_NOT_PASS')
    values[str((INSTALL/'receipt.json').relative_to(ROOT))]=sha(raw)
    for name,pin in (('receipt.json',FRONT_RECEIPT_SHA),('artifact-manifest.private.json',FRONT_MANIFEST_SHA)):
        path=OLD/'frontend-evidence'/name;raw=read(path)
        check(sha(raw)==pin,'RETAINED_FRONTEND_EVIDENCE_CHANGED',name);values[str(path.relative_to(ROOT))]=sha(raw)
    for relative in ('.git/HEAD','.git/index','.git/config','.git/packed-refs'):
        p=ROOT/relative;values[relative]=sha(read(p)) if os.path.lexists(p) else None
    return values

def tap_summary(raw,expected=31):
    text=raw.decode('utf-8','strict');out={}
    for key in ('tests','pass','fail','cancelled','skipped','todo'):
        found=re.findall(r'^# '+key+r' (\d+)\s*$',text,re.M)
        check(len(found)==1,'TEST_SUMMARY_MISSING_OR_AMBIGUOUS');out[key]=int(found[0])
    check(out=={'tests':expected,'pass':expected,'fail':0,'cancelled':0,'skipped':0,'todo':0},'RUNTIME_HELPER_TESTS_NOT_ALL_PASS')
    return out

def tree_manifest(root):
    directory(root);files=[];nodes=0;total=0
    def visit(path,depth=0):
        nonlocal nodes,total
        check(depth<=32,'OUTPUT_DEPTH_LIMIT');before=os.lstat(path);directory(path)
        with os.scandir(path) as it: names=sorted(e.name for e in it)
        for name in names:
            nodes+=1;check(nodes<=50000,'OUTPUT_ENTRY_LIMIT')
            child=path/name;st=os.lstat(child)
            check(not stat.S_ISLNK(st.st_mode),'OUTPUT_SYMLINK')
            if stat.S_ISDIR(st.st_mode): visit(child,depth+1)
            else:
                check(stat.S_ISREG(st.st_mode),'OUTPUT_SPECIAL_FILE')
                data=read(child);total+=len(data);check(total<=300*1024*1024,'OUTPUT_TOTAL_LIMIT')
                files.append({'path':child.relative_to(root).as_posix(),'bytes':len(data),
                              'mode':st.st_mode & 0o777,'sha256':sha(data)})
        check(fingerprint(before)==fingerprint(os.lstat(path)),'OUTPUT_DIRECTORY_CHANGED')
    visit(Path(root));files.sort(key=lambda x:x['path'])
    return {'files':files,'fileCount':len(files),'bytes':total,'treeSha256':sha(canonical(files))}

def execute(args, cwd, env, log, seconds, label):
    process=None;selector=selectors.DefaultSelector();total=0;start=time.monotonic();next_progress=start+15
    try:
        with open(log,'xb',buffering=0) as stream:
            process=subprocess.Popen(args,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                 stderr=subprocess.STDOUT,start_new_session=True)
            selector.register(process.stdout,selectors.EVENT_READ)
            while selector.get_map():
                now=time.monotonic()
                check(now-start<=seconds,'CHILD_TIME_LIMIT')
                check(shutil.disk_usage(cwd).free>=256*1024*1024,'DISK_HEADROOM_LOST')
                if now>=next_progress:
                    print('PROGRESS='+label+';SECONDS='+str(int(now-start)),flush=True);next_progress=now+15
                for key,_ in selector.select(0.25):
                    block=os.read(key.fileobj.fileno(),65536)
                    if not block:selector.unregister(key.fileobj);continue
                    total+=len(block);check(total<=MAX_LOG,'CHILD_LOG_LIMIT');stream.write(block)
            return process.wait(timeout=max(0.1,seconds-(time.monotonic()-start)))
    finally:
        selector.close()
        if process is not None:
            # Terminate only the newly created process group, including orphaned descendants.
            try:os.killpg(process.pid,signal.SIGTERM)
            except ProcessLookupError:pass
            try:process.wait(timeout=2)
            except subprocess.TimeoutExpired:pass
            try:os.killpg(process.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            process.wait(timeout=5)
            if process.stdout is not None:process.stdout.close()

def smoke_summary(raw):
    values=[json.loads(x[6:]) for x in raw.decode('utf-8','strict').splitlines() if x.startswith('SMOKE=')]
    check(len(values)==1,'SMOKE_SUMMARY_COUNT')
    result=values[0]
    required=('bcryptNativeLoaded','bcryptCorrectAndIncorrectInput','totpKnownVectorAndRejection',
              'qrPngSignature','qrSvgGenerated','commonJsFallbackBlocked')
    check(result.get('status')=='PACKAGED_RUNTIME_SMOKE_PASS' and all(result.get(k) is True for k in required),
          'PACKAGED_RUNTIME_SMOKE_FAILED')
    check(result.get('serverStarted') is False and result.get('applicationAuthenticationTested') is False,
          'SMOKE_SCOPE_CHANGED')
    return result

def main():
    result={'commandId':'MMHB_RUNTIME_PACKAGE_QUALIFICATION','status':'STOPPED','releaseDecision':'NO_GO',
       'startedAtUtc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'installRun':False,'frontendRebuilt':False,
       'serverBuildRun':False,'serverStarted':False,'databaseAccessRequested':False,'deployed':False,
       'applicationSourceWritesRequested':0,'workingNodeModulesReplacementRequested':False,
       'retainedFrontendBytesReverifiedThisStep':False,'fullWorkspaceIntegrityVerified':False,
       'fullDependencyTreeIntegrityVerified':False,'applicationAcceptanceTestsRun':False,
       'networkIsolation':'NOT_ENFORCED;NO_NETWORK_OPERATION_REQUESTED','nextAction':'RETURN_RESULT;DO_NOT_DEPLOY'}
    job=None;before=before_git=None;git=None;stage_manifest=None;phase='PREFLIGHT';handlers={};log=None
    try:
        os.umask(0o077)
        def interrupted(signum,frame):raise Stop('OWNER_INTERRUPTED')
        for sig in (signal.SIGINT,signal.SIGTERM,signal.SIGHUP):handlers[sig]=signal.signal(sig,interrupted)
        check(Path.cwd()==ROOT,'WRONG_WORKSPACE');directory(ROOT);directory(BASE,True);directory(OLD,True)
        directory(INSTALL,True);directory(INSTALL/'project');directory(INSTALL/'project/node_modules')
        check(not os.path.lexists(JOB),'EXISTING_RUNTIME_QUALIFICATION_JOB_REVIEW_FIRST')
        git=tool('git');mkfifo=tool('mkfifo');before_git=git_state(ROOT,git);before=pinned_snapshot()
        check(sha(read(NODE))==NODE_SHA and not NODE.stat().st_mode&0o022,'VERIFIED_NODE_CHANGED')
        check(shutil.disk_usage(BASE).free>=1024*1024*1024,'NEED_ONE_GIB_FREE_FOR_RUNTIME_QUALIFICATION')
        phase='CREATE_PRIVATE_JOB';JOB.mkdir(mode=0o700);job=JOB;result['evidenceDirectory']=str(job)
        for name in ('scripts','home','tmp'): (job/name).mkdir(mode=0o700)
        for name in ('runtime-package.mjs','test-runtime-package.mjs'):
            put(job/'scripts'/name,read(ROOT/'scripts'/name))
        put(job/'package-runtime.mjs',PACKAGE_RUNNER.encode())
        env={'PATH':str(NODE.parent)+':'+str(mkfifo.parent)+':/usr/bin:/bin','HOME':str(job/'home'),
             'TMPDIR':str(job/'tmp'),'LANG':'C.UTF-8','CI':'true','NO_COLOR':'1',
             'NODE_OPTIONS':'--max-old-space-size=512','NODE_ENV':'test'}
        result['source']=before_git
        phase='NODE_IDENTITY';log=job/'node-version.private.log'
        check(execute([str(NODE),'--version'],job,env,log,15,phase)==0 and read(log).strip()==b'v24.13.0','NODE_VERSION_CHANGED')
        phase='RUNTIME_HELPER_REGRESSION_TESTS';log=job/'runtime-helper-tests.private.tap'
        result['helperTestsRun']=True
        code=execute([str(NODE),'--test','--test-reporter=tap','--test-concurrency=1','scripts/test-runtime-package.mjs'],job,env,log,120,phase)
        result['helperTestExitCode']=code;check(code==0,'RUNTIME_HELPER_TEST_PROCESS_FAILED')
        result['helperTestSummary']=tap_summary(read(log))
        phase='COPY_VERIFIED_RUNTIME_CLOSURE';runtime=job/'runtime';log=job/'runtime-copy.private.log'
        result['runtimeCopyAttempted']=True
        code=execute([str(NODE),'package-runtime.mjs','copy',str(INSTALL/'project'),str(runtime)],job,env,log,180,phase)
        result['runtimeCopyExitCode']=code;check(code==0,'RUNTIME_CLOSURE_COPY_FAILED')
        report=json.loads(read(job/'runtime-copy.json'))
        check(report.get('status')=='RUNTIME_CLOSURE_COPIED' and report.get('lockSha256')==PINS['package-lock.json'],
              'COPY_SUMMARY_NOT_VERIFIED')
        check(type(report.get('packages')) is int and 5<=report['packages']<=100 and type(report.get('files')) is int,
              'COPY_COUNTS_INVALID')
        result['runtimeClosure']={k:report[k] for k in ('packages','files','seeds','lockSha256')}
        stage_manifest=tree_manifest(runtime);check(stage_manifest['fileCount']==report['files'],'COPY_FILE_COUNT_MISMATCH')
        put(job/'runtime-artifact-manifest.private.json',canonical(stage_manifest)+b'\n')
        put(runtime/'smoke-runtime.cjs',SMOKE_RUNNER.encode())
        phase='PACKAGED_RUNTIME_SMOKE';result['nativeSmokeAttempted']=True;log=job/'runtime-smoke.private.log'
        code=execute([str(NODE),'smoke-runtime.cjs'],runtime,env,log,90,phase)
        result['runtimeSmokeExitCode']=code;check(code==0,'PACKAGED_RUNTIME_SMOKE_FAILED')
        result['runtimeSmoke']=smoke_summary(read(log))
        phase='VERIFY_RUNTIME_SOURCE_UNCHANGED';log=job/'runtime-source-reverify.private.log'
        check(execute([str(NODE),'package-runtime.mjs','verify',str(INSTALL/'project'),str(runtime)],job,env,log,180,phase)==0,
              'RUNTIME_SOURCE_CHANGED_AFTER_COPY')
        check(read(log).strip()==b'RUNTIME_SOURCE_REVERIFIED','RUNTIME_SOURCE_VERIFY_MARKER_MISSING')
        after=tree_manifest(runtime)
        expected=list(stage_manifest['files'])+[{'path':'smoke-runtime.cjs','bytes':len(SMOKE_RUNNER.encode()),
                     'mode':0o600,'sha256':sha(SMOKE_RUNNER.encode())}]
        check(after['files']==sorted(expected,key=lambda x:x['path']),'PACKAGED_RUNTIME_CHANGED_DURING_SMOKE')
        result['runtimeSourceClosureUnchanged']=True;result['copiedRuntimeUnchanged']=True
        result['runtimeArtifactTreeSha256']=stage_manifest['treeSha256']
        result['runtimeArtifactDirectory']=str(runtime)
        result['status']='RUNTIME_CLOSURE_AND_NATIVE_SMOKE_PASS_NOT_RELEASE'
        result['nextAction']='REUSE_RUNTIME_EVIDENCE_FOR_ISOLATED_SERVER_PACKAGING;DO_NOT_REINSTALL_OR_DEPLOY'
    except Exception as exc:
        result['failedGate']=phase;result['errorType']=type(exc).__name__
        result['reason']=exc.code if isinstance(exc,Stop) else 'BOUNDED_RUNTIME_QUALIFICATION_ERROR'
        if isinstance(exc,Stop) and exc.path:
            fixed={*PINS,'git','mkfifo','package.json','package-lock.json','receipt.json','artifact-manifest.private.json'}
            result['checkedPath']=exc.path if exc.path in fixed else 'PATH_SHA256_'+sha(str(exc.path).encode())[:16]
    finally:
        if result['status']=='STOPPED' and log is not None:
            try:
                signals=[]
                for line in read(log).decode('utf-8','replace').splitlines():
                    if line.startswith('RUNTIME_ERROR='):
                        value=json.loads(line[len('RUNTIME_ERROR='):]).get('code','')
                        if re.fullmatch(r'RUNTIME_[A-Z_]{1,100}',value):signals.append(value)
                    elif line.startswith('SMOKE='):
                        value=json.loads(line[len('SMOKE='):])
                        for key in ('probe','errorCode'):
                            item=value.get(key)
                            if isinstance(item,str) and re.fullmatch(r'[A-Z_]{1,100}',item):signals.append(item)
                if signals:result['errorSignals']=sorted(set(signals))[:12]
            except Exception:result['logSignalsUnavailable']=True
        if before is not None:
            try:result['watchedFilesUnchanged']=pinned_snapshot()==before
            except Exception:result['watchedFilesUnchanged']=False
        if before_git is not None:
            try:result['gitStatusUnchanged']=git_state(ROOT,git)==before_git
            except Exception:result['gitStatusUnchanged']=False
        if result.get('watchedFilesUnchanged') is False or result.get('gitStatusUnchanged') is False:
            result['status']='STOPPED';result['preservationReason']='WATCHED_STATE_CHANGED_REVIEW_REQUIRED'
        if result['status']!='RUNTIME_CLOSURE_AND_NATIVE_SMOKE_PASS_NOT_RELEASE':result['nextAction']='STOP_AND_RETURN_RESULT;PRESERVE_JOB;DO_NOT_REINSTALL_OR_DEPLOY'
        if job is not None:
            try:put(job/'result.json',json.dumps(result,indent=2).encode()+b'\n')
            except Exception:result['status']='STOPPED';result['receiptWriteFailed']=True
        for sig,handler in handlers.items():signal.signal(sig,handler)
        print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='RUNTIME_CLOSURE_AND_NATIVE_SMOKE_PASS_NOT_RELEASE' else 2


PACKAGE_RUNNER = 'import assert from \'node:assert/strict\';\nimport fs from \'node:fs\';\nimport path from \'node:path\';\nimport { collectRuntimePackages, copyRuntimePackages } from \'./scripts/runtime-package.mjs\';\nasync function main() {\nconst [mode, input, stage] = process.argv.slice(2);\nassert.ok(mode === \'copy\' || mode === \'verify\');\nassert.equal(fs.realpathSync(input), input);\nconst plan = collectRuntimePackages(input);\nconst planFile = path.join(path.dirname(stage), \'runtime-plan.private.json\');\nif (mode === \'copy\') {\n  const result = copyRuntimePackages(plan, stage);\n  fs.writeFileSync(planFile, JSON.stringify(plan), { flag: \'wx\', mode: 0o600 });\n  const summary = { status: \'RUNTIME_CLOSURE_COPIED\', packages: result.packages, files: result.files,\n    seeds: [...plan.seeds], lockSha256: plan.lockSha256 };\n  fs.writeFileSync(path.join(path.dirname(stage), \'runtime-copy.json\'), JSON.stringify(summary), { flag: \'wx\', mode: 0o600 });\n  console.log(\'RUNTIME_CLOSURE_COPIED\');\n} else {\n  assert.equal(JSON.stringify(plan), fs.readFileSync(planFile, \'utf8\'), \'RUNTIME_SOURCE_PLAN_CHANGED\');\n  console.log(\'RUNTIME_SOURCE_REVERIFIED\');\n}\n}\nmain().catch(error => {\n  const code = /^(RUNTIME_[A-Z_]+)/.exec(error.message || "")?.[1] || "RUNTIME_PACKAGE_OPERATION_FAILED";\n  console.log("RUNTIME_ERROR=" + JSON.stringify({code}));\n  process.exitCode = 2;\n});\n'
SMOKE_RUNNER = '\'use strict\';\n// Public synthetic values only. No application entrypoint, account or network API is invoked.\nconst assert = require(\'node:assert/strict\');\nconst fs = require(\'node:fs\');\nconst path = require(\'node:path\');\nconst Module = require(\'node:module\');\nconst root = fs.realpathSync(__dirname);\nconst modules = path.join(root, \'node_modules\');\nconst builtin = new Set(Module.builtinModules.flatMap(n => [n, n.startsWith(\'node:\') ? n : \'node:\' + n]));\nconst resolve = Module._resolveFilename;\n// Fail rather than falling back to workspace or other ancestor dependencies.\nModule._resolveFilename = function(request, parent, isMain, options) {\n  const resolved = Reflect.apply(resolve, this, [request, parent, isMain, options]);\n  if (builtin.has(request) || builtin.has(resolved)) return resolved;\n  const real = fs.realpathSync(resolved);\n  assert.ok(real.startsWith(modules + path.sep), \'MODULE_ESCAPES_PACKAGED_RUNTIME\');\n  return resolved;\n};\nlet probe = "LOAD_PACKAGED_MODULES";\nasync function main() {\n  const bcrypt = require(\'bcrypt\');\n  assert.equal(typeof require(\'node-gyp-build\'), \'function\');\n  const speakeasy = require(\'speakeasy\');\n  assert.equal(typeof require(\'base32.js\').decode, \'function\');\n  const qr = require(\'qrcode\');\n  probe = \'BCRYPT_NATIVE\';\n  const input = \'MMHB_PUBLIC_SYNTHETIC_PACKAGING_TEST\';\n  const hash = bcrypt.hashSync(input, 4); // Low cost is ONLY for this synthetic probe.\n  assert.equal(bcrypt.compareSync(input, hash), true);\n  assert.equal(bcrypt.compareSync(input + \'_different\', hash), false);\n  assert.ok(Object.keys(require.cache).some(p => p.startsWith(modules + path.sep) && p.endsWith(\'.node\')),\n    \'BCRYPT_NATIVE_BINARY_NOT_OBSERVED\');\n  probe = \'TOTP_VECTOR\';\n  const options = {secret: \'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ\', encoding:\'base32\', time:59, step:30, digits:8, algorithm:\'sha1\'};\n  const token = speakeasy.totp(options);\n  assert.equal(token, \'94287082\');\n  assert.equal(speakeasy.totp.verify({...options, token, window:0}), true);\n  assert.equal(speakeasy.totp.verify({...options, token:\'00000000\', window:0}), false);\n  probe = \'QR_PNG\';\n  const png = await qr.toBuffer(\'MMHB public synthetic packaging test\', {type:\'png\', width:96});\n  assert.ok(Buffer.isBuffer(png) && png.length > 8);\n  assert.ok(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));\n  probe = \'QR_SVG\';\n  const svg = await qr.toString(\'MMHB public synthetic packaging test\', {type:\'svg\'});\n  assert.ok(typeof svg === \'string\' && /<svg\\b/.test(svg) && /<\\/svg>/.test(svg));\n  for (const filename of Object.keys(require.cache)) {\n    if (filename !== __filename) assert.ok(fs.realpathSync(filename).startsWith(modules + path.sep), \'LOADED_MODULE_OUTSIDE_STAGE\');\n  }\n  console.log(\'SMOKE=\' + JSON.stringify({status:\'PACKAGED_RUNTIME_SMOKE_PASS\',\n    bcryptNativeLoaded:true, bcryptCorrectAndIncorrectInput:true, totpKnownVectorAndRejection:true,\n    qrPngSignature:true, qrSvgGenerated:true, commonJsFallbackBlocked:true,\n    qrDecodedByScanner:false, applicationAuthenticationTested:false, serverStarted:false}));\n}\nmain().catch(error => {\n  // Do not print source, filesystem paths or dependency error messages.\n  console.log(\'SMOKE=\' + JSON.stringify({status:\'STOPPED\',reason:\'PACKAGED_RUNTIME_PROBE_FAILED\', probe,\n    errorCode:/^[A-Z0-9_]{1,80}$/.test(error.code || \'\') ? error.code : null}));\n  process.exitCode = 2;\n});\n'

if __name__=='__main__':raise SystemExit(main())
MMHB_RUNTIME_PY
)
