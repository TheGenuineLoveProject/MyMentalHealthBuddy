#!/usr/bin/env bash
# Isolated server packaging only. No installation, application startup or deployment.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_SERVER_PACKAGE_PY'
import difflib, hashlib, io, json, os, re, selectors, shutil, signal, stat, subprocess, sys, time, zipfile
from pathlib import Path

ROOT = Path('/home/runner/workspace')
BASE = ROOT / '.git/mmhb-review-evidence'
FRONT = BASE / 'recovery-20261019-v1/frontend-evidence'
INSTALL = BASE / 'recovery-20261019-v1/mmhb-npm-vendor-20261016-g3mv9c5u'
RUNTIME = BASE / 'runtime-package-qualification-v2'
JOB = BASE / 'server-package-candidate-v1'
NODE = Path('/nix/store/s7awkfc4pym4zj139fsxrjs5xwf5hhnd-nodejs-24.13.0-wrapped/bin/node')
NODE_SHA = 'a2fc88ef460a3c98b07dde6a841b6904e50e9f6ae3349ec7cb6258a33bd3f1c5'
HEAD = '1bb84758325c07db62df23712482bbb83262c62c'
BRANCH = 'mmhb/deploy-ed35be885b6d'
FRONT_TREE = '730ea0d05599611dabddbadaa2dbb4e3c65f016212426f74b01f343936f36909'
RUNTIME_TREE = 'e45314c1feed8ac5c08e67a93b1e69000d9e4401bd94cf339fa7f457598f3824'
RUNTIME_RECEIPT_SHA = 'b38e1fca37d529fb7abbcea8fd704841e67fee972ba6a2cd39c24dfab0f87177'
FRONT_MANIFEST_SHA = 'f8a638f644fdb8f0f3ac841939e8552dfd045076aaa1b05e2c08610286c6155f'
FRONT_SOURCE_MANIFEST_SHA = 'ab0e564cab3f616c8951a623d173eea6a3134b5a3273989260e08289b85b6120'
FRONT_ARCHIVE_SHA = '57732a54a1251da68ef158a06c690adc4fe0235b211d523acd9304ce047ec3c5'
FRONT_RECEIPT_SHA = 'd4e5151f7000946453a865e916c65fb5e2e0da8afaf52f70f40c377e1cd8d64d'
INSTALL_RECEIPT_SHA = '56fea404c37ca7ef5f4a2da89762a7a93f1d7169db3836d6f9ec3eafb45d007d'
SMOKE_SHA = 'f443bf2725dad0aa592eb2157690195cb073a41af1cd95b9c013bf936246e175'
FRONT_COUNT = 566
RUNTIME_COUNT = 385
SOURCE_COUNT = 1691
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
MAX_ENTRIES = 30000
MIN_FREE = 256 * 1024 * 1024
PINS = {'package.json': '0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66', 'package-lock.json': '8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254', 'scripts/build-server.mjs': '6c3536f15a387597f75f8b50d565ca8fb4fe222831032940144d09b0e1698c03', 'scripts/runtime-package.mjs': '0e66289befdd0bb0c0464082fcc87ddb344e5d676e0683922ad4362535d784a1', 'scripts/test-runtime-package.mjs': '92c8252c16aadd2cb162587b92c63f86f87ae6939369acdd2a81d7c77b4fc7b0', 'server/app.mjs': '8c9eefefc1193d2b5a8654197c0c864893285e4cb2d9d98b523f334cc5f3bbfa', 'server/startupReadiness.mjs': '22747454dfdbd1e04e1f82c6e6ae046206d2ef16e0a40c8ea26fec33403e60f3', 'server/db/ensureSchema.mjs': 'f8db060b03d1b85c632cc8a183d9843fe05701a73fdcd9e3a2c752fdafacf451', 'server/db/schema.canonical.sql': 'e92e18c4d6bbfdf6faef7760e1116aa786b7b9dddc266db37c2f03998913e712', 'shared/schema.mjs': 'bcd740ef7e5ffcb76d41c375ad8018a1d620c9854a995e86cd3ee2236607efa9', '.replit': '2b34e162e3f8ece6be11807bdcc899b506f3fc04809d7221b654afeaeef17bc2', 'tsconfig.json': 'ca65a65cc06d0224dde35f5a8a635fc8f9527770d8c96211ce36b3ebb29548ed'}

class Stop(Exception):
    def __init__(self, code, path=None):
        self.code, self.path = code, str(path) if path is not None else None
        super().__init__(code)

def check(ok, code, path=None):
    if not ok: raise Stop(code, path)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def canonical(value): return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()
def stamp(s): return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))
def relative(name):
    check(isinstance(name,str) and name and not name.startswith('/') and '\\' not in name and
          all(p not in ('','.','..') for p in name.split('/')) and
          not any(ord(c)<32 or ord(c)==127 for c in name), 'UNSAFE_RELATIVE_PATH')
    return name

def directory(path, private=False):
    path=Path(path);check(path.is_absolute(),'ABSOLUTE_PATH_REQUIRED')
    current=Path(path.anchor)
    for part in path.parts[1:]:
        current/=part; s=os.lstat(current)
        check(stat.S_ISDIR(s.st_mode) and not stat.S_ISLNK(s.st_mode),'NONORDINARY_DIRECTORY',path)
    if private: check(s.st_uid==os.geteuid() and not s.st_mode & 0o077,'PRIVATE_DIRECTORY_REQUIRED',path)

def read(path, limit=MAX_FILE):
    path=Path(path);directory(path.parent)
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as f:
        before=os.fstat(f.fileno())
        check(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE',path)
        data=f.read(limit+1)
        check(len(data)<=limit and stamp(before)==stamp(os.fstat(f.fileno())) and
              stamp(before)==stamp(os.lstat(path)),'FILE_CHANGED_DURING_READ',path)
    return data

def put(path,data,mode=0o600):
    path=Path(path);directory(path.parent)
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as f: f.write(data)
    os.chmod(path,mode)

def pinned(path,expected,limit=MAX_FILE):
    data=read(path,limit);check(sha(data)==expected,'PINNED_INPUT_CHANGED',path);return data

def load_json(path,pin=None):
    data=read(path,8*1024*1024)
    if pin:check(sha(data)==pin,'PINNED_EVIDENCE_CHANGED',path)
    return json.loads(data)

def tree(root, modes=False):
    directory(root);out=[];count=total=0
    def visit(folder,depth=0):
        nonlocal count,total
        check(depth<=32,'TREE_DEPTH_LIMIT',folder)
        before=stamp(os.lstat(folder))
        with os.scandir(folder) as it:names=sorted(e.name for e in it)
        for name in names:
            count+=1;check(count<=MAX_ENTRIES,'TREE_ENTRY_LIMIT')
            p=folder/name;rel=relative(p.relative_to(root).as_posix());s=os.lstat(p)
            check(not stat.S_ISLNK(s.st_mode),'TREE_SYMLINK_REQUIRES_REVIEW',p)
            if stat.S_ISDIR(s.st_mode):visit(p,depth+1)
            else:
                check(stat.S_ISREG(s.st_mode),'TREE_SPECIAL_FILE',p)
                data=read(p);total+=len(data);check(total<=MAX_TOTAL,'TREE_BYTE_LIMIT')
                item={'path':rel,'bytes':len(data),'sha256':sha(data)}
                if modes:item['mode']=s.st_mode&0o777
                out.append(item)
        check(stamp(os.lstat(folder))==before,'TREE_CHANGED_DURING_CAPTURE',folder)
    visit(Path(root));out.sort(key=lambda e:e['path']);return out

def validate_entries(entries,count=None,digest=None,modes=False):
    check(isinstance(entries,list) and 0<len(entries)<=MAX_ENTRIES,'MANIFEST_SHAPE')
    if count is not None:check(len(entries)==count,'MANIFEST_COUNT')
    expected_keys={'path','bytes','sha256'}|({'mode'} if modes else set())
    for e in entries:
        check(isinstance(e,dict) and set(e)==expected_keys,'MANIFEST_ENTRY_SHAPE')
        relative(e['path']);check(type(e['bytes']) is int and 0<=e['bytes']<=MAX_FILE and
            re.fullmatch(r'[a-f0-9]{64}',e['sha256']) is not None,'MANIFEST_ENTRY_INVALID')
        if modes:check(type(e['mode']) is int and 0<=e['mode']<=0o777,'MANIFEST_MODE_INVALID')
    check(entries==sorted(entries,key=lambda e:e['path']) and len({e['path'] for e in entries})==len(entries),
          'MANIFEST_ORDER_OR_DUPLICATE')
    check(sum(e['bytes'] for e in entries)<=MAX_TOTAL,'MANIFEST_BYTE_LIMIT')
    if digest:check(sha(canonical(entries))==digest,'MANIFEST_TREE_MISMATCH')
    return entries

def copy_entries(source,target,entries):
    directory(source);target.mkdir(parents=True,exist_ok=True,mode=0o700);directory(target)
    for e in entries:
        relative(e['path']);data=read(source/e['path'])
        check(sha(data)==e['sha256'] and len(data)==e['bytes'],'COPY_SOURCE_CHANGED',source/e['path'])
        p=target/e['path'];p.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        put(p,data,e.get('mode',0o600))
        check(sha(read(p))==e['sha256'],'COPY_OUTPUT_MISMATCH',p)
        check(shutil.disk_usage(target).free>=MIN_FREE,'DISK_HEADROOM_LOST')

def archive_inputs(target=None):
    manifest=load_json(FRONT/'source-manifest.private.json',FRONT_SOURCE_MANIFEST_SHA)
    entries=validate_entries(manifest['files'],SOURCE_COUNT)
    raw=pinned(FRONT/'selected-source.private.zip',FRONT_ARCHIVE_SHA,MAX_TOTAL)
    # Read from the checked bytes; do not reopen an unverified archive for extraction.
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        infos=z.infolist();check(len(infos)==len(entries) and {i.filename for i in infos}=={e['path'] for e in entries},
                                 'SOURCE_ARCHIVE_PATH_SET')
        for e in entries:
            zi=z.getinfo(e['path']);mode=(zi.external_attr>>16)&0o170000
            check(not zi.is_dir() and not zi.flag_bits&1 and mode in (0,stat.S_IFREG) and zi.file_size==e['bytes'],
                  'SOURCE_ARCHIVE_ENTRY_TYPE_OR_SIZE')
            check(e['path'].split('/')[0] not in ('.git','node_modules','server','dist') and
                  not any(p.lower().startswith('.env') for p in e['path'].split('/')),'SOURCE_ARCHIVE_SCOPE')
            data=z.read(zi);check(sha(data)==e['sha256'],'SOURCE_ARCHIVE_BYTES_CHANGED')
            if target is not None:
                p=target/e['path'];p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);put(p,data)
    return entries

# Only code/schema candidates are copied from the live server directory. Non-code
# resources are deliberately omitted and listed by digest; runtime resource closure
# is NOT established by compilation. No .env, keys, database files or logs are read.
SOURCE_SUFFIX={'.mjs','.cjs','.js','.ts','.mts','.cts','.tsx','.jsx','.json','.sql'}
PRUNE={'.git','node_modules','dist','coverage','.cache','logs','uploads','backups','secrets','credentials'}

def capture_server(target=None):
    root=ROOT/'server';directory(root);out=[];omitted=[];nodes=total=0
    def visit(folder,depth=0):
        nonlocal nodes,total
        check(depth<=24,'SERVER_SCOPE_DEPTH_LIMIT')
        before=stamp(os.lstat(folder))
        with os.scandir(folder) as it:names=sorted(e.name for e in it)
        for name in names:
            nodes+=1;check(nodes<=20000,'SERVER_SCOPE_ENTRY_LIMIT')
            p=folder/name;rel=relative(p.relative_to(ROOT).as_posix());s=os.lstat(p);low=name.lower()
            check(not stat.S_ISLNK(s.st_mode),'SERVER_SOURCE_SYMLINK_REQUIRES_REVIEW',p)
            if low in PRUNE or low.startswith('.env') or low in ('.npmrc','.netrc','.yarnrc'):
                omitted.append({'pathSha256':sha(rel.encode()),'reason':'EXCLUDED_DIRECTORY_OR_PRIVATE_NAME'});continue
            if stat.S_ISDIR(s.st_mode):visit(p,depth+1);continue
            check(stat.S_ISREG(s.st_mode),'SERVER_SPECIAL_FILE_REQUIRES_REVIEW',p)
            if Path(low).suffix not in SOURCE_SUFFIX:
                omitted.append({'pathSha256':sha(rel.encode()),'reason':'UNSELECTED_NONCODE_RESOURCE'});continue
            data=read(p);total+=len(data);check(total<=128*1024*1024,'SERVER_SOURCE_BYTE_LIMIT')
            e={'path':rel,'bytes':len(data),'sha256':sha(data)};out.append(e)
            if target is not None:
                dest=target/rel;dest.parent.mkdir(parents=True,exist_ok=True,mode=0o700);put(dest,data)
        check(stamp(os.lstat(folder))==before,'SERVER_DIRECTORY_CHANGED',folder)
    visit(root);out.sort(key=lambda e:e['path']);omitted.sort(key=lambda e:e['pathSha256'])
    check(any(e['path']=='server/app.mjs' for e in out),'SERVER_ENTRYPOINT_NOT_CAPTURED')
    return {'files':out,'treeSha256':sha(canonical(out)),'omitted':omitted}

def shared_matches(entries):
    expected=[dict(e,path=e['path'][len('shared/'):]) for e in entries if e['path'].startswith('shared/')]
    check(tree(ROOT/'shared')==expected,'SHARED_SOURCE_DIFFERS_FROM_FRONTEND_CANDIDATE')

def verify_saved():
    front=load_json(FRONT/'receipt.json',FRONT_RECEIPT_SHA)
    check(front.get('status')=='ISOLATED_FRONTEND_BUILD_PASS_NOT_RELEASE','FRONTEND_RECEIPT_NOT_PASS')
    installed=load_json(INSTALL/'receipt.json',INSTALL_RECEIPT_SHA)
    check(installed.get('status')=='ISOLATED_ORIGINAL_LOCK_WITH_VENDOR_PASS' and installed.get('installExitCode')==0,
          'INSTALL_RECEIPT_NOT_PASS')
    fm=load_json(FRONT/'artifact-manifest.private.json',FRONT_MANIFEST_SHA)
    ff=validate_entries(fm['files'],FRONT_COUNT,FRONT_TREE)
    check(tree(FRONT/'artifact-project/client/dist')==ff,'RETAINED_FRONTEND_CHANGED')
    rr=load_json(RUNTIME/'result.json',RUNTIME_RECEIPT_SHA)
    check(rr.get('status')=='RUNTIME_CLOSURE_AND_NATIVE_SMOKE_PASS_NOT_RELEASE' and
          rr.get('runtimeArtifactTreeSha256')==RUNTIME_TREE and rr.get('runtimeSmokeExitCode')==0 and
          rr.get('helperTestSummary')=={'tests':40,'pass':40,'fail':0,'cancelled':0,'skipped':0,'todo':0} and
          rr.get('runtimeClosure')=={'packages':34,'files':385,'seeds':['bcrypt','speakeasy','qrcode'],'lockSha256':PINS['package-lock.json']} and
          rr.get('watchedFilesUnchanged') is True and rr.get('gitStatusUnchanged') is True,'RUNTIME_RECEIPT_NOT_EXPECTED_PASS')
    rm=load_json(RUNTIME/'runtime-artifact-manifest.private.json')
    rf=validate_entries(rm['files'],RUNTIME_COUNT,RUNTIME_TREE,True)
    smoke=pinned(RUNTIME/'runtime/smoke-runtime.cjs',SMOKE_SHA)
    expected=rf+[{'path':'smoke-runtime.cjs','bytes':len(smoke),'mode':0o600,'sha256':SMOKE_SHA}]
    check(tree(RUNTIME/'runtime',True)==sorted(expected,key=lambda e:e['path']),'VERIFIED_RUNTIME_CHANGED')
    return {'frontend':ff,'runtime':rf,'runtimeManifestSha256':sha(read(RUNTIME/'runtime-artifact-manifest.private.json'))}

def controls():
    out={p:sha(pinned(ROOT/p,h)) for p,h in PINS.items()}
    for name in ('package.json','package-lock.json'):
        out[str(INSTALL/'project'/name)]=sha(pinned(INSTALL/'project'/name,PINS[name]))
    for name in ('.git/HEAD','.git/index','.git/config','.git/packed-refs'):
        out[name]=sha(read(ROOT/name)) if os.path.lexists(ROOT/name) else None
    return out

def git_state():
    tool=shutil.which('git');check(tool is not None,'SYSTEM_GIT_MISSING')
    executable=Path(tool).resolve(strict=True)
    check(not executable.is_relative_to(ROOT) and not executable.stat().st_mode&0o022,'SYSTEM_GIT_REQUIRES_REVIEW')
    env={'PATH':str(executable.parent)+':/usr/bin:/bin','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
         'GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0','LC_ALL':'C'}
    def g(*args):
        p=subprocess.run([str(executable),'--no-pager','--no-replace-objects','--no-optional-locks','-c','core.fsmonitor=false',*args],
            cwd=ROOT,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=20)
        check(p.returncode==0 and len(p.stdout)<=8*1024*1024,'GIT_QUERY_FAILED');return p.stdout
    head=g('rev-parse','--verify','HEAD').decode().strip();branch=g('branch','--show-current').decode().strip()
    check(g('rev-parse','--show-toplevel').decode().strip()==str(ROOT) and head==HEAD and branch==BRANCH,'WORKSPACE_IDENTITY_CHANGED')
    return {'head':head,'branch':branch,'statusSha256':sha(g('status','--porcelain=v1','-z','--untracked-files=all'))}

def available_memory():
    """Best-effort host/cgroup headroom; sampled evidence, not an OS quota."""
    budgets=[]
    try:
        with open('/proc/meminfo','r') as f: text=f.read(65536)
        found=re.search(r'^MemAvailable:\s+(\d+) kB$',text,re.M)
        if found: budgets.append(int(found[1])*1024)
    except (OSError,ValueError): pass
    for limit_path,current_path in (
        ('/sys/fs/cgroup/memory.max','/sys/fs/cgroup/memory.current'),
        ('/sys/fs/cgroup/memory/memory.limit_in_bytes','/sys/fs/cgroup/memory/memory.usage_in_bytes')):
        try:
            with open(limit_path,'r') as f: limit=f.read(100).strip()
            with open(current_path,'r') as f: current=f.read(100).strip()
            if limit.isdigit() and current.isdigit(): budgets.append(max(0,int(limit)-int(current)))
        except (OSError,ValueError): pass
    return min(budgets) if budgets else None

def execute(args,cwd,env,log,seconds,label):
    process=None;selector=selectors.DefaultSelector();total=0;start=time.monotonic();next_progress=start+15
    try:
        with open(log,'xb',buffering=0) as stream:
            process=subprocess.Popen(args,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                                     stderr=subprocess.STDOUT,start_new_session=True)
            selector.register(process.stdout,selectors.EVENT_READ)
            while selector.get_map():
                now=time.monotonic();check(now-start<=seconds,'CHILD_TIME_LIMIT')
                check(shutil.disk_usage(cwd).free>=MIN_FREE,'DISK_HEADROOM_LOST')
                memory=available_memory()
                check(memory is None or memory>=384*1024*1024,'SHARED_MEMORY_FLOOR_REACHED')
                if now>=next_progress:
                    print('PROGRESS='+label+';SECONDS='+str(int(now-start)),flush=True);next_progress=now+15
                for key,_ in selector.select(.25):
                    b=os.read(key.fileobj.fileno(),65536)
                    if not b:selector.unregister(key.fileobj);continue
                    total+=len(b);check(total<=8*1024*1024,'CHILD_LOG_LIMIT');stream.write(b)
            return process.wait(timeout=max(.1,seconds-(time.monotonic()-start)))
    finally:
        selector.close()
        if process is not None:
            try:os.killpg(process.pid,signal.SIGTERM)
            except ProcessLookupError:pass
            try:process.wait(timeout=2)
            except subprocess.TimeoutExpired:pass
            try:os.killpg(process.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            process.wait(timeout=5)
            if process.stdout is not None:process.stdout.close()

def adapt_builder(raw,install):
    check(sha(raw)==PINS['scripts/build-server.mjs'],'SERVER_BUILDER_CHANGED')
    source=raw.decode();changes=(
      ('const runtimePlan = collectRuntimePackages(ROOT);',
       'const runtimePlan = collectRuntimePackages('+json.dumps(str(install/'project'))+');'),
      ('  await build({','  const bundleResult = await build({\n    metafile: true,'),
      ('  // Ship SQL as data only.',
       '  fs.writeFileSync(path.join(ROOT, "server-metafile.private.json"), JSON.stringify(bundleResult.metafile), {flag:"wx", mode:0o600});\n\n  // Ship SQL as data only.')
    )
    for a,b in changes:
        check(source.count(a)==1,'SERVER_BUILDER_ADAPTER_LOCATION_CHANGED');source=source.replace(a,b,1)
    return source.encode()

def candidate_inputs_unchanged(project,entries,adapted):
    for e in entries:
        data=read(project/e['path'])
        check(sha(data)==e['sha256'] and len(data)==e['bytes'],'CANDIDATE_SOURCE_CHANGED',project/e['path'])
    check(read(project/'scripts/build-server.candidate.mjs')==adapted,'CANDIDATE_BUILDER_CHANGED')
    check((project/'node_modules').is_symlink() and (project/'node_modules').resolve(strict=True)==INSTALL/'project/node_modules',
          'CANDIDATE_DEPENDENCY_LINK_CHANGED')

def analyze_meta(project,builtins):
    meta=load_json(project/'server-metafile.private.json')
    check(isinstance(meta.get('inputs'),dict) and isinstance(meta.get('outputs'),dict),'COMPILER_METADATA_SHAPE')
    inputs=[];dependency_count=0;own_count=0
    for name in meta['inputs']:
        check(isinstance(name,str) and len(name)<4096,'COMPILER_INPUT_PATH')
        if name.startswith('<') and name.endswith('>'):continue
        actual=(project/name).resolve(strict=True) if not Path(name).is_absolute() else Path(name).resolve(strict=True)
        own=actual.is_relative_to(project) and not actual.is_relative_to(project/'node_modules')
        dependency=actual.is_relative_to(INSTALL/'project/node_modules') or actual.is_relative_to(INSTALL/'project/vendor/braces')
        check(own or dependency,'COMPILER_INPUT_OUTSIDE_REVIEWED_CANDIDATE')
        data=read(actual)
        # SHA records the observed source bytes after compilation, not an atomic
        # compiler-read attestation. Installed implementation remains trusted.
        inputs.append({'path':name,'sha256':sha(data),'bytes':len(data),'origin':'CANDIDATE' if own else 'SAVED_INSTALL'})
        own_count+=int(own);dependency_count+=int(dependency)
    external=sorted({v['path'] for out in meta['outputs'].values() for v in out.get('imports',[]) if v.get('external') is True})
    nonbuiltin=[name for name in external if name not in builtins and not name.startswith('node:')]
    allowed={'pg-native','pg-cloudflare','bufferutil','utf-8-validate','bcrypt'}
    check(all(name in allowed for name in nonbuiltin),'UNREVIEWED_EXTERNAL_IMPORT_IN_SERVER_BUNDLE')
    put(JOB/'compiler-input-observations.private.json',canonical(inputs)+b'\n')
    return {'candidateInputCount':own_count,'dependencyInputCount':dependency_count,
            'nonBuiltinExternalImports':nonbuiltin,'dynamicRuntimeResourceClosureVerified':False,
            'metafileSha256':sha(read(project/'server-metafile.private.json'))}

def verify_outputs(project,saved):
    dist=project/'dist';items=tree(dist,True)
    expected_names={'server.mjs','schema.canonical.sql'}|{'client/dist/'+e['path'] for e in saved['frontend']}|{e['path'] for e in saved['runtime']}
    check({e['path'] for e in items}==expected_names,'SERVER_PACKAGE_PATH_SET_MISMATCH')
    check(tree(dist/'client/dist')==saved['frontend'],'PACKAGED_FRONTEND_DIFFERS')
    actual_runtime=[e for e in items if e['path'].startswith('node_modules/')]
    check(actual_runtime==saved['runtime'],'PACKAGED_RUNTIME_DIFFERS_FROM_PASSED_CLOSURE')
    check(sha(read(dist/'schema.canonical.sql'))==PINS['server/db/schema.canonical.sql'],'PACKAGED_SCHEMA_DIFFERS')
    check(len(read(dist/'server.mjs'))>0,'EMPTY_SERVER_BUNDLE')
    return {'files':items,'fileCount':len(items),'treeSha256':sha(canonical(items)),
            'serverSha256':sha(read(dist/'server.mjs')),'schemaSha256':sha(read(dist/'schema.canonical.sql')),
            'frontendTreeSha256':FRONT_TREE,'runtimeTreeSha256':RUNTIME_TREE}

def main():
    result={'commandId':'MMHB_ISOLATED_SERVER_PACKAGE','status':'STOPPED','releaseDecision':'NO_GO',
      'startedAtUtc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'installRun':False,'frontendRebuilt':False,
      'helperTestsRerun':False,'nativeSmokeRerun':False,'serverBuildRun':False,'serverSyntaxChecked':False,
      'serverStarted':False,'databaseAccessRequested':False,'deployed':False,'applicationSourceWritesRequested':0,
      'workingOutputsReplacementRequested':False,'fullWorkspaceIntegrityVerified':False,'fullDependencyTreeIntegrityVerified':False,
      'networkIsolation':'NOT_ENFORCED;NO_NETWORK_OPERATION_REQUESTED','productionEnvironmentEquivalent':False,
      'nextAction':'RETURN_RESULT_ONLY;DO_NOT_START_SERVER_OR_DEPLOY'}
    job=project=None;before_controls=before_git=server=archived=saved=adapted=None;phase='PREFLIGHT';log=None;handlers={}
    try:
        os.umask(0o077)
        def interrupted(signum,frame):raise Stop('OWNER_INTERRUPTED')
        for sig in (signal.SIGINT,signal.SIGTERM,signal.SIGHUP):handlers[sig]=signal.signal(sig,interrupted)
        check(Path.cwd()==ROOT,'WRONG_WORKSPACE');directory(ROOT);directory(BASE,True);directory(INSTALL,True);directory(RUNTIME,True)
        check(not os.path.lexists(JOB),'EXISTING_SERVER_CANDIDATE_REVIEW_FIRST')
        before_git=git_state();before_controls=controls();saved=verify_saved();archived=archive_inputs();shared_matches(archived)
        server=capture_server()
        check(sha(read(NODE,256*1024*1024))==NODE_SHA and not NODE.stat().st_mode&0o022,'VERIFIED_NODE_CHANGED')
        check(shutil.disk_usage(BASE).free>=2*1024**3,'NEED_TWO_GIB_FREE_FOR_SERVER_CANDIDATE')
        memory=available_memory();check(memory is None or memory>=1024**3,'NEED_ONE_GIB_MEMORY_HEADROOM')
        meta=load_json(INSTALL/'project/node_modules/esbuild/package.json')
        lock=load_json(INSTALL/'project/package-lock.json')
        check(meta.get('name')=='esbuild' and meta.get('version')==lock['packages']['node_modules/esbuild']['version'],
              'ESBUILD_METADATA_DIFFERS_FROM_LOCK')
        result['compilerVersion']=meta['version'];result['source']=before_git
        result['retainedFrontendReverified']=True;result['retainedRuntimeReverified']=True
        result['sourceSelection']={'serverFileCount':len(server['files']),'serverSourceTreeSha256':server['treeSha256'],
            'serverResourcesOmitted':len(server['omitted']),'frontendSourceArchiveReused':True,'sharedBytesMatchFrontendSource':True}
        phase='CREATE_SEPARATE_SERVER_CANDIDATE';JOB.mkdir(mode=0o700);job=JOB
        result['evidenceDirectory']=str(job);project=job/'project';project.mkdir(mode=0o700)
        for name in ('home','tmp'):(job/name).mkdir(mode=0o700)
        archive_inputs(project);captured=capture_server(project);check(captured==server,'SERVER_CHANGED_DURING_COPY')
        for name in ('scripts/build-server.mjs','scripts/runtime-package.mjs'):
            p=project/name;p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);put(p,pinned(ROOT/name,PINS[name]))
        adapted=adapt_builder(read(project/'scripts/build-server.mjs'),INSTALL)
        put(project/'scripts/build-server.candidate.mjs',adapted)
        (project/'node_modules').symlink_to(INSTALL/'project/node_modules',target_is_directory=True)
        copy_entries(FRONT/'artifact-project/client/dist',project/'client/dist',saved['frontend'])
        source_entries=sorted(archived+server['files']+[{'path':n,'bytes':len(read(project/n)),'sha256':sha(read(project/n))}
              for n in ('scripts/build-server.mjs','scripts/runtime-package.mjs')],key=lambda e:e['path'])
        check(len({e['path'] for e in source_entries})==len(source_entries),'CANDIDATE_INPUT_COLLISION')
        put(job/'candidate-source-manifest.private.json',canonical(source_entries)+b'\n')
        put(job/'server-omitted-path-digests.json',canonical(server['omitted'])+b'\n')
        put(job/'builder-adaptation.diff',''.join(difflib.unified_diff(read(project/'scripts/build-server.mjs').decode().splitlines(True),
             adapted.decode().splitlines(True),fromfile='reviewed-builder',tofile='isolated-candidate-builder')).encode())
        result['candidateSourceTreeSha256']=sha(canonical(source_entries));result['adaptedBuilderSha256']=sha(adapted)
        env={'PATH':str(NODE.parent)+':/usr/bin:/bin','HOME':str(job/'home'),'TMPDIR':str(job/'tmp'),'LANG':'C.UTF-8',
             'NODE_ENV':'production','CI':'true','NO_COLOR':'1','NODE_OPTIONS':'--max-old-space-size=1024'}
        phase='NODE_IDENTITY';log=job/'node-identity.private.json'
        code=execute([str(NODE),'--no-global-search-paths','-e',"console.log(JSON.stringify({version:process.version,builtins:require('node:module').builtinModules}))"],project,env,log,15,phase)
        identity=load_json(log);check(code==0 and identity.get('version')=='v24.13.0','NODE_VERSION_CHANGED')
        candidate_inputs_unchanged(project,source_entries,adapted)
        check(controls()==before_controls and capture_server()==server,'INPUT_CHANGED_BEFORE_BUILD')
        phase='ISOLATED_SERVER_BUILD';log=job/'server-build.private.log';result['serverBuildRun']=True
        print('PROGRESS=ISOLATED_SERVER_BUILD;SECONDS=0',flush=True)
        code=execute([str(NODE),'--no-global-search-paths','scripts/build-server.candidate.mjs'],project,env,log,600,phase)
        result['serverBuildExitCode']=code;check(code==0,'SERVER_BUILD_FAILED')
        phase='SERVER_SYNTAX_CHECK';log=job/'server-syntax.private.log'
        code=execute([str(NODE),'--no-global-search-paths','--check','dist/server.mjs'],project,env,log,60,phase)
        result['serverSyntaxExitCode']=code;check(code==0,'GENERATED_SERVER_SYNTAX_FAILED');result['serverSyntaxChecked']=True
        phase='PACKAGE_OUTPUT_VERIFICATION';outputs=verify_outputs(project,saved)
        put(job/'server-package-manifest.private.json',canonical(outputs)+b'\n')
        result['serverPackage']={k:v for k,v in outputs.items() if k!='files'}
        result['serverPackage']['directory']=str(project/'dist')
        result['compilerInputs']=analyze_meta(project,set(identity['builtins']))
        candidate_inputs_unchanged(project,source_entries,adapted)
        result['candidateSourceUnchanged']=True
        result['status']='ISOLATED_SERVER_PACKAGE_PASS_NOT_RELEASE'
        result['nextAction']='REVIEW_RUNTIME_RESOURCES_AND_DISPOSABLE_STARTUP_PLAN;DO_NOT_START_WITH_PRODUCTION_SECRETS_OR_DEPLOY'
    except Exception as exc:
        result['failedGate']=phase;result['reason']=exc.code if isinstance(exc,Stop) else 'SERVER_CANDIDATE_OPERATION_FAILED'
        result['errorType']=type(exc).__name__
        if isinstance(exc,Stop) and exc.path:
            try:
                path=Path(exc.path);rel=path.relative_to(ROOT).as_posix()
                result['checkedPath']=rel if rel in PINS else 'PATH_SHA256_'+sha(str(path).encode())[:16]
            except ValueError:result['checkedPath']='PATH_SHA256_'+sha(exc.path.encode())[:16]
    finally:
        checks={}
        if before_controls is not None:
            try:checks['watchedInputsUnchanged']=controls()==before_controls
            except Exception:checks['watchedInputsUnchanged']=False
        if before_git is not None:
            try:checks['gitStatusUnchanged']=git_state()==before_git
            except Exception:checks['gitStatusUnchanged']=False
        if server is not None:
            try:checks['selectedServerSourceUnchanged']=capture_server()==server
            except Exception:checks['selectedServerSourceUnchanged']=False
        if saved is not None:
            try:checks['retainedFrontendAndRuntimeUnchanged']=verify_saved()==saved
            except Exception:checks['retainedFrontendAndRuntimeUnchanged']=False
        if archived is not None:
            try:checks['savedSourceArchiveAndSharedUnchanged']=archive_inputs()==archived;shared_matches(archived)
            except Exception:checks['savedSourceArchiveAndSharedUnchanged']=False
        result['preservation']=checks
        if any(v is False for v in checks.values()):
            result['status']='STOPPED';result['preservationReason']='CHECKED_INPUT_CHANGED_REVIEW_REQUIRED'
        if result['status']=='STOPPED' and log is not None and os.path.lexists(log):
            try:
                raw=read(log,8*1024*1024);text=raw.decode('utf-8','replace');result['lastLogSha256']=sha(raw)
                result['errorSignals']=[name for name,pattern in (
                  ('UNRESOLVED_IMPORT',r'Could not resolve'),('MISSING_EXPORT',r'No matching export'),
                  ('SYNTAX_ERROR',r'SyntaxError|Unexpected token'),('MEMORY_LIMIT',r'heap out of memory|Allocation failed'),
                  ('RUNTIME_COPY_REJECTION',r'RUNTIME_[A-Z_]+')) if re.search(pattern,text)]
            except Exception:result['logSummaryUnavailable']=True
        if result['status']!='ISOLATED_SERVER_PACKAGE_PASS_NOT_RELEASE':
            result['nextAction']='RETURN_RESULT_ONLY;PRESERVE_CANDIDATE;DO_NOT_REINSTALL_REBUILD_FRONTEND_START_SERVER_OR_DEPLOY'
        if job is not None:
            try:put(job/'result.json',json.dumps(result,indent=2).encode()+b'\n')
            except Exception:result['status']='STOPPED';result['receiptWriteFailed']=True
        for sig,handler in handlers.items():signal.signal(sig,handler)
        print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='ISOLATED_SERVER_PACKAGE_PASS_NOT_RELEASE' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_SERVER_PACKAGE_PY
)
