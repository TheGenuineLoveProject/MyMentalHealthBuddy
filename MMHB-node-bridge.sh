#!/usr/bin/env bash
# Qualify the specifically observed replacement Node, then package in isolation.
# No npm install, working-source replacement, server startup or deployment.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_NODE_BRIDGE_PY'
"""Qualify the observed replacement Node, then conditionally package MMHB.
No installs, working-source edits, application startup, database use or deployment.
"""
import hashlib, json, os, re, signal, stat, tempfile, time
from pathlib import Path

ROOT = Path('/home/runner/workspace')
FILES = {
    'MMHB-package-server.sh': ('f706fa48598093a2cd9ee4e76a4e24c44c2dfc1180373646ea9e1626312fec4e', 'MMHB_SERVER_PACKAGE_PY'),
    'MMHB-server-next.sh': ('9446a933ca18609eb756826d7996dfc0c453b9e30d16ea5191e45334943cbd17', 'MMHB_SERVER_NEXT_PY'),
}
PACKAGER_SOURCE_SHA = 'ea3bb9ba21b35aa117785d48421b4a70e60f7a82f77f21eb66bdb86effa84ff8'
NODE = Path('/nix/store/rja9gmclbsvr4m49jpcpwz49a2hgb3ni-nodejs-24.22.1-wrapped/bin/node')
NODE_SHA = '09f240e790c33c7e18c0bcfd50e78d971739cfab995c64ffcc2a3d95475d90b3'
VERSION = 'v24.22.1'
OLD_VERSION = 'v24.13.0'
COMPILER_VERSION = '0.28.2'
COMPILER_PINS = {
    'node_modules/esbuild/package.json': '9d0bc453f4e791553c4cc2298ba023b409241fd9801e494741666eb0f6051490',
    'node_modules/esbuild/lib/main.js': '61ec0ba144ff93f4bf0e96ad6fab6f430ede0aa13e27ace8063ed63ba416b3cd',
}

class Stop(Exception): pass

def check(ok, code):
    if not ok: raise Stop(code)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def stamp(s):
    return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def ordinary_read(path, limit=128*1024):
    path=Path(path)
    check(path.is_absolute(), 'ABSOLUTE_PATH_REQUIRED')
    current=Path(path.anchor)
    for part in path.parts[1:-1]:
        current/=part
        check(stat.S_ISDIR(os.lstat(current).st_mode), 'ORDINARY_PARENT_REQUIRED')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as f:
        s=os.fstat(f.fileno())
        check(stat.S_ISREG(s.st_mode) and s.st_size<=limit, 'INPUT_TYPE_OR_SIZE')
        raw=f.read(limit+1)
        check(len(raw)<=limit and stamp(s)==stamp(os.fstat(f.fileno()))==stamp(os.lstat(path)),
              'INPUT_CHANGED_DURING_READ')
    return raw

def shell_source(name):
    pin,tag=FILES[name]
    raw=ordinary_read(ROOT/name)
    check(sha(raw)==pin, 'UPLOADED_HELPER_CHECKSUM_CHANGED')
    text=raw.decode('utf-8');start="<<'"+tag+"'\n";end='\n'+tag+'\n'
    check(text.count(start)==text.count(end)==1, 'HELPER_BOUNDARY_CHANGED')
    return text.split(start,1)[1].split(end,1)[0]

def prepare(transition):
    source=shell_source('MMHB-package-server.sh')
    check(sha(source.encode())==PACKAGER_SOURCE_SHA, 'PACKAGER_SOURCE_CHANGED')
    changes=(
        ("'productionEnvironmentEquivalent':False,", "'productionEnvironmentEquivalent':False,'baselineReconciliation':BASELINE_INFO,'nodeRuntimeTransition':NODE_TRANSITION,"),
        ("'helperTestsRerun':False,'nativeSmokeRerun':False,", "'helperTestsRerun':True,'nativeSmokeRerun':True,"),
        ("identity.get('version')=='v24.13.0'", "identity.get('version')==QUALIFIED_NODE_VERSION"),
    )
    for old,new in changes:
        check(source.count(old)==1, 'PACKAGER_ADAPTATION_LOCATION_CHANGED')
        source=source.replace(old,new,1)
    ns={'__name__':'mmhb_toolchain_transition_packager', 'BASELINE_INFO':{}, 'NODE_TRANSITION':transition,
        'QUALIFIED_NODE_VERSION':VERSION}
    exec(compile(source,'<checksum-bound-packager-with-runtime-transition>','exec'),ns)
    launcher={'__name__':'mmhb_checked_unstaged_policy'}
    exec(compile(shell_source('MMHB-server-next.sh'),'<checksum-bound-unstaged-policy>','exec'),launcher)
    launcher['configure'](ns) # Preserves reviewed commit, source and clean/mockup-only guards.
    ns['NODE']=NODE;ns['NODE_SHA']=NODE_SHA
    transition['adaptedPackagerPythonSha256']=sha(source.encode())
    return ns

def tool_fingerprint(ns, path, expected=None, elf=False):
    path=Path(path)
    check(path.is_relative_to('/nix/store'), 'TOOL_OUTSIDE_NIX_STORE')
    raw=ns['read'](path,256*1024*1024);s=os.lstat(path)
    check(stat.S_ISREG(s.st_mode) and not s.st_mode&0o022 and os.access(path,os.X_OK),
          'TOOL_PERMISSION_OR_TYPE')
    if expected is not None: check(sha(raw)==expected, 'OBSERVED_NODE_WRAPPER_CHANGED')
    if elf: check(raw.startswith(b'\x7fELF'), 'NODE_EXECUTABLE_NOT_ELF')
    return {'path':str(path),'bytes':len(raw),'sha256':sha(raw),'mode':s.st_mode&0o777}

def validate_identity(value):
    check(isinstance(value,dict) and set(value)=={'version','execPath','platform','arch','modules','napi','v8','openssl'},
          'NODE_IDENTITY_SHAPE')
    check(value['version']==VERSION and value['platform']=='linux' and
          value['arch'] in ('x64','arm64'), 'NODE_VERSION_OR_PLATFORM_MISMATCH')
    check(isinstance(value['execPath'],str) and
          re.fullmatch(r'/nix/store/[a-z0-9]{32}-[A-Za-z0-9+._-]+/(?:[A-Za-z0-9+._-]+/)*[A-Za-z0-9+._-]+',value['execPath']),
          'NODE_EXECUTABLE_LOCATION_REQUIRES_REVIEW')
    for name in ('modules','napi','v8','openssl'):
        check(isinstance(value[name],str) and bool(re.fullmatch(r'[A-Za-z0-9.+_-]{1,80}',value[name])),
              'NODE_IDENTITY_VALUE_REQUIRES_REVIEW')
    return value

def test_summary(raw):
    text=raw.decode('utf-8','strict');out={}
    for key in ('tests','pass','fail','cancelled','skipped','todo'):
        found=re.findall(r'^# '+key+r' (\d+)\s*$',text,re.M)
        out[key]=int(found[0]) if len(found)==1 else None
    return out

def smoke_summary(raw):
    rows=[json.loads(s[6:]) for s in raw.decode('utf-8','strict').splitlines() if s.startswith('SMOKE=')]
    check(len(rows)==1, 'NATIVE_SMOKE_SUMMARY_COUNT')
    obj=rows[0];required=('bcryptNativeLoaded','bcryptCorrectAndIncorrectInput','totpKnownVectorAndRejection',
                       'qrPngSignature','qrSvgGenerated','commonJsFallbackBlocked')
    check(obj.get('status')=='PACKAGED_RUNTIME_SMOKE_PASS' and all(obj.get(k) is True for k in required) and
          obj.get('applicationAuthenticationTested') is False and obj.get('serverStarted') is False,
          'NATIVE_SMOKE_NOT_PASS')
    return {k:obj[k] for k in ('status',*required,'applicationAuthenticationTested','serverStarted','qrDecodedByScanner')}

IDENTITY_JS="""console.log(JSON.stringify({version:process.version,execPath:process.execPath,
platform:process.platform,arch:process.arch,modules:process.versions.modules,napi:process.versions.napi,
v8:process.versions.v8,openssl:process.versions.openssl}));"""
LOOKUP_JS="""const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createRequire}=require('node:module');
const dir=os.tmpdir();if(dir!==process.env.TMPDIR||fs.realpathSync(dir)!==dir)throw Error('TMP_IDENTITY');
for(const name of ['node-gyp-build','base32.js']){
const req=createRequire(path.join(dir,'empty-probe','package.json'));
for(const base of req.resolve.paths(name)||[]){
try{fs.lstatSync(path.join(base,name));throw Error('AMBIENT_DEPENDENCY');}
catch(e){if(e.code!=='ENOENT')throw e;}}}
console.log('FIXTURE_LOOKUP_CLEAN');"""
COMPILER_JS="""const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
const root=fs.realpathSync(process.argv[1]);
const builtin=new Set(Module.builtinModules.flatMap(n=>[n,n.startsWith('node:')?n:'node:'+n]));
const resolve=Module._resolveFilename;
Module._resolveFilename=function(request,parent,isMain,options){
const answer=Reflect.apply(resolve,this,[request,parent,isMain,options]);
if(builtin.has(request)||builtin.has(answer))return answer;
assert.ok(fs.realpathSync(answer).startsWith(root+path.sep),'COMPILER_IMPORT_ESCAPES_SAVED_INSTALL');return answer;};
let esbuild;
(async()=>{
esbuild=require(path.join(root,'esbuild','lib','main.js'));
assert.equal(esbuild.version,process.argv[2]);
const input='const mmhbProbe: number = 7; module.exports = mmhbProbe;';
const output=await esbuild.transform(input,{loader:'ts',format:'cjs',platform:'node',target:'node24',logLevel:'silent'});
assert.equal(output.warnings.length,0);assert.ok(output.code.length>0);
new vm.Script(output.code); // Parse only; do not execute generated code.
console.log('COMPILER='+JSON.stringify({status:'COMPILER_SYNTHETIC_TRANSFORM_PASS',version:esbuild.version,
outputBytes:Buffer.byteLength(output.code),outputSha256:crypto.createHash('sha256').update(output.code).digest('hex'),
generatedCodeExecuted:false,applicationSourceCompiled:false}));
})().catch(()=>{console.log('COMPILER='+JSON.stringify({status:'STOPPED',reason:'COMPILER_PROBE_FAILED'}));process.exitCode=2;})
.finally(()=>{if(esbuild)esbuild.stop();});"""

def compiler_inputs(ns, identity):
    install=ns['INSTALL']/'project';out={}
    for relative,pin in COMPILER_PINS.items():
        out[str(install/relative)]=sha(ns['pinned'](install/relative,pin))
    lock=ns['load_json'](install/'package-lock.json',ns['PINS']['package-lock.json'])
    check(lock['packages']['node_modules/esbuild']['version']==COMPILER_VERSION, 'COMPILER_LOCK_VERSION_CHANGED')
    name='@esbuild/'+identity['platform']+'-'+identity['arch']
    metadata=ns['load_json'](install/'node_modules'/name/'package.json')
    check(metadata.get('name')==name and metadata.get('version')==COMPILER_VERSION and
          lock['packages']['node_modules/'+name]['version']==COMPILER_VERSION, 'COMPILER_NATIVE_METADATA_MISMATCH')
    for path in (install/'node_modules'/name/'package.json', install/'node_modules'/name/'bin/esbuild'):
        out[str(path)]=sha(ns['read'](path,128*1024*1024))
    binary=install/'node_modules'/name/'bin/esbuild'
    check(os.access(binary,os.X_OK) and ns['read'](binary,128*1024*1024).startswith(b'\x7fELF'),
          'COMPILER_NATIVE_EXECUTABLE_REQUIRES_REVIEW')
    return binary,out

def configure_qualified_packaging(ns, record, files):
    check(record.get('status')=='NODE_RUNTIME_TRANSITION_PASS_NOT_RELEASE', 'TOOLCHAIN_BRIDGE_NOT_PASS')
    check(all(record.get('preservation',{}).values()) and bool(record.get('preservation')), 'BRIDGE_PRESERVATION_NOT_PASS')
    original_controls=ns['controls']; original_execute=ns['execute']
    def verify_tools():
        for name,digest in files.items():
            check(sha(ns['read'](Path(name),256*1024*1024))==digest, 'QUALIFIED_TOOLCHAIN_OR_EVIDENCE_CHANGED')
    def controls():
        values=original_controls();verify_tools()
        values.update({'node-transition:'+p:h for p,h in files.items()});return values
    def execute(args,cwd,env,log,seconds,label):
        verify_tools()
        effective=dict(env)
        if label=='ISOLATED_SERVER_BUILD': effective['ESBUILD_BINARY_PATH']=record['compilerBinary']
        code=original_execute(args,cwd,effective,log,seconds,label)
        verify_tools();return code
    ns['controls']=controls;ns['execute']=execute
    return ns

def main():
    r={'commandId':'MMHB_NODE_RUNTIME_TRANSITION','status':'STOPPED','releaseDecision':'NO_GO',
       'startedAtUtc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),
       'previousRuntimeVersion':OLD_VERSION,'requestedRuntimeVersion':VERSION,
       'installRun':False,'frontendRebuilt':False,'serverBuildRun':False,'serverStarted':False,
       'databaseAccessRequested':False,'deployed':False,'applicationSourceWritesRequested':0,
       'workingNodeModulesReplacementRequested':False,'allDependencyBytesVerified':False,
       'networkIsolation':'NOT_ENFORCED;NO_NETWORK_OPERATION_REQUESTED',
       'nextAction':'RETURN_RESULT_ONLY;PRESERVE_ALL_EVIDENCE;DO_NOT_DEPLOY'}
    transition={'previousRuntimeVersion':OLD_VERSION,'requestedRuntimeVersion':VERSION,
                'scope':'QUALIFIED_TOOLCHAIN_CHANGE_FOR_ISOLATED_PACKAGING;NOT_PRODUCTION_APPROVAL'}
    phase='PREFLIGHT';ns=job=before=before_git=saved=server=tools=clone_manifest=None
    flags={}; log=None
    try:
        os.umask(0o077)
        def interrupt(signum,frame): raise Stop('OWNER_INTERRUPTED')
        for sig in (signal.SIGINT,signal.SIGTERM,signal.SIGHUP): flags[sig]=signal.signal(sig,interrupt)
        check(Path.cwd()==ROOT,'WRONG_WORKSPACE')
        ns=prepare(transition)
        job_path=ns['BASE']/'node-runtime-transition-v1'
        ns['directory'](ns['BASE'],True)
        check(not os.path.lexists(job_path), 'EXISTING_NODE_TRANSITION_REVIEW_FIRST')
        check(not os.path.lexists(ns['JOB']), 'EXISTING_SERVER_CANDIDATE_REVIEW_FIRST')
        before_git=ns['git_state']();before=ns['controls']();server=ns['capture_server']();saved=ns['verify_saved']()
        wrapper=tool_fingerprint(ns,NODE,NODE_SHA)
        check(wrapper['bytes']==513, 'OBSERVED_WRAPPER_SIZE_CHANGED')
        r['wrapper']=wrapper
        # Check both launchers again at completion; no source edits are made.
        for name,(pin,_) in FILES.items():before['launcher:'+name]=sha(ns['pinned'](ROOT/name,pin))
        for relative,pin in COMPILER_PINS.items():ns['pinned'](ns['INSTALL']/'project'/relative,pin)
        check(ns['shutil'].disk_usage(ns['BASE']).free>=2*1024**3,'NEED_TWO_GIB_FREE')
        memory=ns['available_memory']();check(memory is None or memory>=1024**3,'NEED_ONE_GIB_HEADROOM')
        phase='CREATE_TRANSITION_EVIDENCE';job_path.mkdir(mode=0o700);job=job_path
        r['evidenceDirectory']=str(job)
        for name in ('home','tmp','scripts'):(job/name).mkdir(mode=0o700)
        mkfifo=ns['shutil'].which('mkfifo');check(mkfifo is not None,'SYSTEM_MKFIFO_MISSING')
        mkfifo=Path(mkfifo).resolve(strict=True)
        check(not mkfifo.is_relative_to(ROOT) and not mkfifo.stat().st_mode&0o022,'SYSTEM_MKFIFO_REQUIRES_REVIEW')
        env={'PATH':str(NODE.parent)+':'+str(mkfifo.parent)+':/usr/bin:/bin','HOME':str(job/'home'),
             'TMPDIR':str(job/'tmp'),'LANG':'C.UTF-8','CI':'true','NO_COLOR':'1','NODE_ENV':'test',
             'NODE_OPTIONS':'--max-old-space-size=512'}
        def run(label,args,timeout=30,cwd=None,child_env=None):
            nonlocal log
            log=job/(label.lower()+'.private.log')
            code=ns['execute'](args,cwd or job,child_env or env,log,timeout,label)
            return code,ns['read'](log,8*1024*1024)
        phase='REPLACEMENT_NODE_IDENTITY'
        r['nodeExecuted']=True
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','-e',IDENTITY_JS],15)
        check(code==0,'NODE_IDENTITY_PROCESS_FAILED')
        identity=validate_identity(json.loads(raw));r['observedIdentity']=identity
        actual=tool_fingerprint(ns,Path(identity['execPath']),elf=True);r['actualNodeExecutable']=actual
        tools={str(NODE):NODE_SHA,actual['path']:actual['sha256']}
        phase='VERIFY_COMPILER_NATIVE_INPUTS'
        binary,compiler_files=compiler_inputs(ns,identity);tools.update(compiler_files)
        r['compilerBinary']=str(binary)
        print('PROGRESS=REPLACEMENT_NODE_IDENTITY_VERIFIED;SECONDS=0',flush=True)
        phase='COPY_EXISTING_VERIFIED_TEST_INPUTS'
        for name in ('runtime-package.mjs','test-runtime-package.mjs'):
            ns['put'](job/'scripts'/name,ns['pinned'](ROOT/'scripts'/name,ns['PINS']['scripts/'+name]))
        # The previous passing packages are copied, not installed, into a new probe-only directory.
        runtime=job/'runtime'
        ns['copy_entries'](ns['RUNTIME']/'runtime',runtime,saved['runtime'])
        ns['put'](runtime/'smoke-runtime.cjs',ns['pinned'](ns['RUNTIME']/'runtime/smoke-runtime.cjs',ns['SMOKE_SHA']))
        clone_manifest=ns['tree'](runtime,True)
        ns['put'](job/'probe-runtime-manifest.private.json',ns['canonical'](clone_manifest)+b'\n')
        ns['directory'](Path('/tmp'))
        check(ns['shutil'].disk_usage('/tmp').free>=256*1024*1024,'NEED_FIXTURE_TEMP_SPACE')
        fixtures=Path(tempfile.mkdtemp(prefix='mmhb-node-transition-',dir='/tmp'))
        ns['directory'](fixtures,True)
        check(not fixtures.is_relative_to(ROOT),'FIXTURES_INSIDE_WORKSPACE')
        test_env=dict(env,TMPDIR=str(fixtures))
        r['fixtureDirectory']=str(fixtures)
        phase='FIXTURE_LOOKUP_BEFORE'
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','-e',LOOKUP_JS],15,child_env=test_env)
        check(code==0 and raw.strip()==b'FIXTURE_LOOKUP_CLEAN','FIXTURE_LOOKUP_NOT_NEUTRAL')
        phase='HELPER_TESTS_UNDER_REPLACEMENT_NODE';r['helperTestsRerun']=True
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','--test','--test-reporter=tap',
                           '--test-concurrency=1','scripts/test-runtime-package.mjs'],120,child_env=test_env)
        r['helperTestExitCode']=code;r['helperTestSummary']=test_summary(raw)
        r['failedTestNumbers']=[int(n) for n in re.findall(rb'^not ok (\d+)\b',raw,re.M)][:40]
        check(code==0 and r['helperTestSummary']=={'tests':40,'pass':40,'fail':0,'cancelled':0,'skipped':0,'todo':0},
              'REPLACEMENT_NODE_HELPER_TESTS_NOT_ALL_PASS')
        phase='FIXTURE_LOOKUP_AFTER'
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','-e',LOOKUP_JS],15,child_env=test_env)
        check(code==0 and raw.strip()==b'FIXTURE_LOOKUP_CLEAN','FIXTURE_LOOKUP_NOT_NEUTRAL')
        r['fixtureLookupCleanBeforeAndAfter']=True
        phase='NATIVE_SMOKE_UNDER_REPLACEMENT_NODE';r['nativeSmokeRerun']=True
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','smoke-runtime.cjs'],90,cwd=runtime)
        r['nativeSmokeExitCode']=code;check(code==0,'REPLACEMENT_NODE_NATIVE_SMOKE_FAILED')
        r['runtimeSmoke']=smoke_summary(raw)
        phase='COMPILER_SYNTHETIC_PROBE';r['compilerProbeRun']=True
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','-e',COMPILER_JS,
                          str(ns['INSTALL']/'project/node_modules'),COMPILER_VERSION],30,
                     child_env=dict(env,ESBUILD_BINARY_PATH=str(binary)))
        check(code==0,'COMPILER_PROBE_PROCESS_FAILED')
        rows=[json.loads(x[9:]) for x in raw.decode().splitlines() if x.startswith('COMPILER=')]
        check(len(rows)==1 and rows[0].get('status')=='COMPILER_SYNTHETIC_TRANSFORM_PASS' and
              rows[0].get('version')==COMPILER_VERSION and rows[0].get('generatedCodeExecuted') is False and
              rows[0].get('applicationSourceCompiled') is False,'COMPILER_PROBE_NOT_PASS')
        r['compilerProbe']={k:rows[0][k] for k in ('status','version','outputBytes','outputSha256',
                                                  'generatedCodeExecuted','applicationSourceCompiled')}
        phase='RECHECK_REPLACEMENT_IDENTITY'
        code,raw=run(phase,[str(NODE),'--no-global-search-paths','-e',IDENTITY_JS],15)
        check(code==0 and validate_identity(json.loads(raw))==identity,'NODE_IDENTITY_CHANGED_DURING_QUALIFICATION')
        r['status']='NODE_RUNTIME_TRANSITION_PASS_NOT_RELEASE'
    except Exception as exc:
        r.update(status='STOPPED',failedGate=phase,errorType=type(exc).__name__)
        message=getattr(exc,'code',str(exc))
        r['reason']=message if re.fullmatch(r'[A-Z_]{1,120}',message) else 'NODE_TRANSITION_OPERATION_FAILED'
        if isinstance(exc,FileNotFoundError):
            r['reason']='NODE_TRANSITION_REQUIRED_PATH_MISSING'
            missing=getattr(exc,'filename',None)
            if isinstance(missing,str):
                p=Path(missing)
                fixed_prefixes=(NODE.parent, ns['INSTALL']/'project/node_modules/esbuild' if ns else ROOT/'unused',
                                ns['INSTALL']/'project/node_modules/@esbuild' if ns else ROOT/'unused')
                if any(p.is_relative_to(prefix) for prefix in fixed_prefixes): r['checkedPath']=missing
                else: r['checkedPath']='PATH_SHA256_'+sha(missing.encode())
    finally:
        checks={}
        if ns is not None:
            def verify(name,fn):
                try:checks[name]=bool(fn())
                except Exception:checks[name]=False
            if before is not None:
                def current_controls():
                    values=ns['controls']()
                    for name,(pin,_) in FILES.items():values['launcher:'+name]=sha(ns['pinned'](ROOT/name,pin))
                    return values
                verify('watchedInputsUnchanged',lambda:current_controls()==before)
            if before_git is not None:verify('gitStatusUnchanged',lambda:ns['git_state']()==before_git)
            if server is not None:verify('selectedServerSourceUnchanged',lambda:ns['capture_server']()==server)
            if saved is not None:verify('retainedFrontendAndRuntimeUnchanged',lambda:ns['verify_saved']()==saved)
            if tools is not None:verify('observedToolchainBytesUnchanged',lambda:all(sha(ns['read'](Path(p),256*1024*1024))==h for p,h in tools.items()))
            if clone_manifest is not None:verify('probeRuntimeBytesUnchanged',lambda:ns['tree'](job/'runtime',True)==clone_manifest)
            if job is not None and (job/'scripts/test-runtime-package.mjs').exists():
                verify('copiedHelperSourcesUnchanged',lambda:all(sha(ns['read'](job/'scripts'/n))==ns['PINS']['scripts/'+n]
                      for n in ('runtime-package.mjs','test-runtime-package.mjs')))
        r['preservation']=checks
        if any(v is False for v in checks.values()):r.update(status='STOPPED',preservationReason='CHECKED_INPUT_CHANGED_REVIEW_REQUIRED')
        if job is not None:
            if log is not None and os.path.lexists(log):
                try:r['lastLogSha256']=sha(ns['read'](log,8*1024*1024))
                except Exception:pass
            try:ns['put'](job/'result.json',json.dumps(r,indent=2).encode()+b'\n')
            except Exception:r.update(status='STOPPED',receiptWriteFailed=True)
        for sig,handler in flags.items():signal.signal(sig,handler)
    if r['status']!='NODE_RUNTIME_TRANSITION_PASS_NOT_RELEASE':
        print('RESULT='+json.dumps(r,separators=(',',':')));return 2
    # Only a fully passing transition enables the existing isolated server packager.
    receipt=job/'result.json';receipt_sha=sha(ns['read'](receipt));tools[str(receipt)]=receipt_sha
    for name,(digest,_) in FILES.items():tools[str(ROOT/name)]=digest
    for name in ('runtime-package.mjs','test-runtime-package.mjs'):
        tools[str(job/'scripts'/name)]=ns['PINS']['scripts/'+name]
    transition.update(status=r['status'],evidenceDirectory=str(job),receiptSha256=receipt_sha,
                      wrapper=r['wrapper'],actualNodeExecutable=r['actualNodeExecutable'],
                      observedIdentity=r['observedIdentity'],helperTestSummary=r['helperTestSummary'],
                      runtimeSmoke=r['runtimeSmoke'],compilerProbe=r['compilerProbe'],
                      previousPassesPreserved=True,fullRuntimeDependencyClosureAttested=False)
    try:
        configure_qualified_packaging(ns,r,tools)
        print('PROGRESS=NODE_RUNTIME_REQUALIFIED_SERVER_PACKAGING_NEXT;SECONDS=0',flush=True)
        return ns['main']()
    except Exception as exc:
        print('RESULT='+json.dumps({'commandId':'MMHB_NODE_TRANSITION_PACKAGING_HANDOFF','status':'STOPPED',
              'releaseDecision':'NO_GO','reason':'QUALIFIED_HANDOFF_FAILED','errorType':type(exc).__name__,
              'nodeTransitionReceiptSha256':receipt_sha,'nextAction':'RETURN_RESULT_ONLY;PRESERVE_EVIDENCE'},separators=(',',':')))
        return 2

if __name__=='__main__':raise SystemExit(main())
MMHB_NODE_BRIDGE_PY
)
