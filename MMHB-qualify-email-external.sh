#!/usr/bin/env bash
# Saved candidate verification only. No rebuild, application start, or real email.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_EMAIL_EXTERNAL_PY'
"""Qualify one optional external against the SAVED candidate; do not build or start it."""
import ast, hashlib, json, os, re, signal, stat, time
from pathlib import Path

ROOT=Path('/home/runner/workspace')
BASE=ROOT/'.git/mmhb-review-evidence'
CANDIDATE=BASE/'server-package-candidate-v1'
PROJECT=CANDIDATE/'project'
REVIEW=BASE/'server-email-external-review-v1'
HELPER_SHA='f706fa48598093a2cd9ee4e76a4e24c44c2dfc1180373646ea9e1626312fec4e'
SOURCE_SHA='ea3bb9ba21b35aa117785d48421b4a70e60f7a82f77f21eb66bdb86effa84ff8'
SAVED_PINS={
 'result.json':'01965c150644a650f5ab2f60be334abea721b79b15a66ea7ec27a2bdaeb30732',
 'server-package-manifest.private.json':'2eb7e349a648d691fbdbffa35790355737c8b0b8fee467c0325aa82aba14eee5',
 'node-identity.private.json':'5a4322bab4fd9c92413dfa4c73992fe7fb1876573bc21606a115a3a001cbf34b',
 'project/server-metafile.private.json':'e7931acb28af9ad45b9e6e01b155e075c2228d2c4946d4f6465b31e19d1ebd8e',
 'project/dist/server.mjs':'17858e60832b37054eab93b0f751ad53828fa26a2d6d85ec2dd326e3e8ec781e'}
PACKAGE_TREE='225a07d0022b348b94058c7c77e7d0efbd61884806b3e220b61f718a8e4304bd'
CANDIDATE_SOURCE='b4837215968c6e034e0c96dde1da476284bab95496b58b052feb4fd8a0fcc714'
BUILDER_SHA='347be0458e3ea7071e882b4444ddb8e525210354af439399a1677bcaf7a8320d'
LOCK_SHA='8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254'
SDK_SHA='3b3514f7301900eb8614b05ef03d563b66e15d0b5b640a179fe8f7879553928c'
TARGET='@react-email/render'
ORIGINAL_ALLOWED={'pg-native','pg-cloudflare','bufferutil','utf-8-validate','bcrypt'}
EMAIL_PINS={
 'server/services/email.mjs':'815fba3d724995e1f809f861be476b32facbad298b99bae1284bb225804929df',
 'server/utils/email.mjs':'9a787e04026ec9225fca35420546d744fc78874958739eab76a0c9754fef7113',
 'server/routes/blog.mjs':'ad22034ff650b56c65d1d9dcee916e32d9f22ab04bde0a7d4a738b7188ec12e5',
 'server/services/newsletterSend.mjs':'f39a0864816fabc44395c676df8ef6bac4d13b499b6725912257f3b4705c52e1'}
DIRECT_CALLERS=set(EMAIL_PINS)-{'server/services/newsletterSend.mjs'}
NODE=Path('/nix/store/rja9gmclbsvr4m49jpcpwz49a2hgb3ni-nodejs-24.22.1-wrapped/bin/node')
NODE_SHA='09f240e790c33c7e18c0bcfd50e78d971739cfab995c64ffcc2a3d95475d90b3'
NODE_REAL=Path('/nix/store/vz8pfqyhxhllhlsbdzxyh4nmc6ryx0wk-nodejs-slim-24.22.1/bin/node')
NODE_REAL_SHA='d9a49c87562a834a3a1e81773a81ff1135458c99a2d80414bc8349b8d9da2f13'
VERSION='v24.22.1'

PROBE = "// SDK-only probe: synthetic inputs, fake HTTP transport, blocked renderer.\nimport fs from 'node:fs';\nimport path from 'node:path';\nimport {pathToFileURL, fileURLToPath} from 'node:url';\nimport {createHash} from 'node:crypto';\nimport assert from 'node:assert/strict';\nimport {registerHooks, createRequire, syncBuiltinESMExports, isBuiltin} from 'node:module';\nconst c=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));\nassert.equal(process.version,c.nodeVersion);\nassert.equal(fs.realpathSync(process.execPath),c.nodeExecutable);\nfor(const k of ['RESEND_API_KEY','REPL_IDENTITY','WEB_REPL_RENEWAL','DATABASE_URL','NODE_OPTIONS','NODE_PATH'])\n assert.ok(!process.env[k]);\nlet rendererAttempts=0,networkAttempts=0;\nconst networkBlocked=()=>{networkAttempts++;throw Error('PROBE_NETWORK_BLOCKED');};\nglobalThis.fetch=async()=>networkBlocked();\nconst req=createRequire(import.meta.url);\nfor(const [name,keys] of [['node:http',['request','get']],['node:https',['request','get']],\n ['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']]]){\n const obj=req(name);for(const key of keys)obj[key]=networkBlocked;\n}\nreq('node:net').Socket.prototype.connect=networkBlocked;\nsyncBuiltinESMExports();\nconst loaded=new Map();\nconst digest=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');\nfunction contained(url){\n if(isBuiltin(url))return null;\n assert.ok(url.startsWith('file:'));\n const p=fs.realpathSync(fileURLToPath(url));\n assert.ok(p.startsWith(c.installModules+path.sep));\n assert.ok(fs.statSync(p).isFile());\n return p;\n}\nconst hook=registerHooks({\n resolve(specifier,context,next){\n  if(specifier==='@react-email/render'){\n   rendererAttempts++;const e=Error('SYNTHETIC_RENDERER_ABSENT');e.code='ERR_MODULE_NOT_FOUND';throw e;\n  }\n  const r=next(specifier,context);contained(r.url);return r;\n },\n load(url,context,next){\n  const p=contained(url);if(p)loaded.set(p,digest(p));\n  return next(url,context);\n }\n});\nconst checks=[],calls=[];\nfunction ok(name,fn){fn();checks.push(name);}\ntry{\n const {Resend}=await import(pathToFileURL(c.sdkEntry).href);\n const sdk=new Resend('re_MMHB_SYNTHETIC_NOT_A_REAL_KEY');\n const response={data:{id:'mmhb-synthetic-id'},error:null};\n sdk.post=async(url,body,options)=>{calls.push({url,body,options});return response;};\n ok('import_and_constructor_without_renderer',()=>assert.equal(rendererAttempts,0));\n const base={from:'sender@example.invalid',to:'recipient@example.invalid',subject:'Synthetic contract test'};\n for(const [name,extra] of [\n  ['html_without_renderer',{html:'<p>Synthetic</p>'}],\n  ['text_without_renderer',{text:'Synthetic'}],\n  ['html_text_without_renderer',{html:'<p>Synthetic</p>',text:'Synthetic'}],\n  ['null_react_without_renderer',{html:'<p>Synthetic</p>',react:null}]\n ]){\n  const payload=Object.freeze({...base,...extra}),before=JSON.stringify(payload),n=calls.length;\n  const value=await sdk.emails.send(payload);\n  ok(name,()=>{assert.equal(value,response);assert.equal(calls.length,n+1);assert.equal(calls[n].url,'/emails');\n   assert.equal(rendererAttempts,0);assert.equal(JSON.stringify(payload),before);\n   if(extra.html)assert.equal(calls[n].body.html,extra.html);\n   if(extra.text)assert.equal(calls[n].body.text,extra.text);});\n }\n const opts={idempotencyKey:'synthetic-mmhhb-key'};\n await sdk.emails.send({...base,html:'<p>Options</p>'},opts);\n ok('request_options_preserved',()=>assert.equal(calls.at(-1).options,opts));\n const rejected={data:null,error:{name:'validation_error',message:'Synthetic',statusCode:422}};\n sdk.post=async()=>rejected;\n const rejectedResult=await sdk.emails.send({...base,html:'<p>Rejected</p>'});\n ok('sdk_provider_error_preserved',()=>assert.equal(rejectedResult,rejected));\n sdk.post=async(url,body,options)=>{calls.push({url,body,options});return response;};\n for(const [name,extra] of [\n  ['react_requires_renderer',{react:{synthetic:true}}],\n  ['html_does_not_mask_react',{html:'<p>HTML</p>',react:{synthetic:true}}]\n ]){\n  const count=calls.length,attempts=rendererAttempts;let rejected=false;\n  try{await sdk.emails.send({...base,...extra});}catch(e){rejected=/Failed to render React component/.test(String(e.message));}\n  ok(name,()=>{assert.ok(rejected);assert.equal(calls.length,count);assert.ok(rendererAttempts>attempts);});\n }\n ok('no_observed_network_calls',()=>assert.equal(networkAttempts,0));\n assert.equal(checks.length,10);\n for(const [p,h]of loaded)assert.equal(digest(p),h);\n console.log('PROBE_RESULT='+JSON.stringify({status:'OPTIONAL_EMAIL_SDK_PROBE_PASS',checks,passed:10,\n  rendererAttempts,networkAttempts,realEmailSent:false,applicationModulesExecuted:false,\n  emailDeliveryTested:false,nodeVersion:process.version,nodeExecutable:process.execPath,\n  loadedFiles:[...loaded].sort(([a],[b])=>a.localeCompare(b)).map(([path,sha256])=>({path,sha256}))}));\n}finally{hook.deregister();}\n"

class Stop(Exception):pass
def check(ok,reason):
 if not ok:raise Stop(reason)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def canonical(obj):return json.dumps(obj,sort_keys=True,separators=(',',':')).encode()
def jload(raw):
 def obj(pairs):
  out={}
  for k,v in pairs:check(k not in out,'DUPLICATE_JSON_KEY');out[k]=v
  return out
 def bad(v):raise Stop('NONFINITE_JSON_VALUE')
 return json.loads(raw,object_pairs_hook=obj,parse_constant=bad)

def read_boot(path):
 current=Path(path.anchor)
 for p in path.parts[1:-1]:
  current/=p;check(stat.S_ISDIR(os.lstat(current).st_mode),'UNSAFE_HELPER_PARENT')
 fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
 try:
  s=os.fstat(fd);check(stat.S_ISREG(s.st_mode) and s.st_size<=128*1024,'HELPER_TYPE_OR_SIZE')
 except BaseException:
  os.close(fd);raise
 with os.fdopen(fd,'rb') as f:
  raw=f.read(128*1024+1)
  stamp=lambda x:(x.st_dev,x.st_ino,x.st_size,x.st_mtime_ns,x.st_ctime_ns)
  check(stamp(s)==stamp(os.fstat(f.fileno()))==stamp(os.lstat(path)),'HELPER_CHANGED')
 return raw

def load_helper():
 raw=read_boot(ROOT/'MMHB-package-server.sh');check(sha(raw)==HELPER_SHA,'PACKAGER_CHECKSUM_MISMATCH')
 text=raw.decode();start="<<'MMHB_SERVER_PACKAGE_PY'\n";end='\nMMHB_SERVER_PACKAGE_PY\n'
 check(text.count(start)==text.count(end)==1,'PACKAGER_BOUNDARY_CHANGED')
 source=text.split(start,1)[1].split(end,1)[0];check(sha(source.encode())==SOURCE_SHA,'PACKAGER_SOURCE_CHANGED')
 ns={'__name__':'mmhb_saved_package_functions'}
 exec(compile(source,'<checksum-bound-packager-functions>','exec'),ns)
 # Only use its bounded read/hash/manifest/child-process functions. Never call main().
 return ns,source

def pinned(ns,path,pin,limit=64*1024*1024):
 raw=ns['read'](path,limit);check(sha(raw)==pin,'CHECKED_FILE_HASH_CHANGED');return raw

def metadata_contract(meta,identity,project,sdk_entry):
 check(isinstance(meta,dict) and isinstance(meta.get('inputs'),dict) and isinstance(meta.get('outputs'),dict),'METADATA_SHAPE')
 check(len(meta['inputs'])<=30000 and len(meta['outputs'])==1,'METADATA_OUTPUT_SET')
 output_name,out=next(iter(meta['outputs'].items()))
 output_path=(project/output_name).resolve()
 final_path=(project/'dist/server.mjs').resolve()
 staged=(output_path.parent.parent==project.resolve() and output_path.name=='server.mjs' and
         re.fullmatch(r'mmhb-server-build-[A-Za-z0-9]{6}',output_path.parent.name) is not None)
 check(output_path==final_path or staged,'METADATA_OUTPUT_PATH')
 builtins=set(identity['builtins'])
 check(identity['version']==VERSION,'RECORDED_NODE_VERSION_CHANGED')
 external={v['path'] for v in out.get('imports',[]) if v.get('external') is True}
 check(len(external)==39,'EXTERNAL_SET_COUNT_CHANGED')
 is_builtin=lambda n:n in builtins or (n.startswith('node:') and n[5:] in builtins)
 check({n for n in external if not is_builtin(n)}==ORIGINAL_ALLOWED|{TARGET},'EXTERNAL_SET_REQUIRES_NEW_REVIEW')
 uses=[v for v in out['imports'] if v['path']==TARGET]
 check(len(uses)==1 and uses[0].get('external') is True and uses[0].get('kind')=='dynamic-import','RENDERER_OUTPUT_CONTRACT_CHANGED')
 owners=[];callers=set()
 for name,rec in meta['inputs'].items():
  for imp in rec.get('imports',[]):
   if imp['path']==TARGET and imp.get('external') is True:owners.append((name,imp.get('kind')))
   if not imp.get('external') and (project/imp['path']).resolve()==sdk_entry:
    src=(project/name).resolve();check(src.is_relative_to(project),'SDK_CALLER_OUTSIDE_CANDIDATE')
    callers.add(src.relative_to(project).as_posix())
 check(len(owners)==1 and owners[0][1]=='dynamic-import' and (project/owners[0][0]).resolve()==sdk_entry,'RENDERER_IMPORT_OWNER_CHANGED')
 check(callers==DIRECT_CALLERS,'RESEND_DIRECT_CALLER_SET_CHANGED')
 check(out.get('inputs',{}).get(owners[0][0],{}).get('bytesInOutput',0)>0,'SDK_NOT_RECORDED_IN_OUTPUT')
 return {'recordedCompilerOutputKind':'STAGED_THEN_MOVED' if staged else 'FINAL_PATH','renderer':TARGET,'sdkVersion':'6.22.1','directCallers':sorted(callers),'additionalReviewedConsumer':'server/services/newsletterSend.mjs',
         'reviewedCandidateSourceSha256':dict(EMAIL_PINS),'sdkEntrySha256':SDK_SHA,'policy':'EXACT_HTML_TEXT_CALLERS_ONLY;REACT_RENDERING_NOT_SUPPORTED',
         'otherExternalsArePriorAllowlistNotNewRuntimeApproval':True}

def sdk_metadata(lock,manifest):
 records=lock.get('packages',{});entry=records.get('node_modules/resend',{})
 check(entry.get('version')=='6.22.1' and manifest.get('version')=='6.22.1' and manifest.get('name')=='resend','RESEND_VERSION_CHANGED')
 check(entry.get('peerDependencies',{}).get(TARGET)=='*' and entry.get('peerDependenciesMeta',{}).get(TARGET,{}).get('optional') is True,'RENDERER_NOT_OPTIONAL_IN_LOCK')
 check(not any(n=='node_modules/'+TARGET or n.endswith('/node_modules/'+TARGET) for n in records),'RENDERER_LOCK_NOW_CHANGED')
 for name in ('dependencies','optionalDependencies','peerDependencies','peerDependenciesMeta'):
  check((entry.get(name) or {})==(manifest.get(name) or {}),'RESEND_METADATA_DIFFERS_FROM_LOCK')

def check_probe(value):
 names=['import_and_constructor_without_renderer','html_without_renderer','text_without_renderer',
 'html_text_without_renderer','null_react_without_renderer','request_options_preserved','sdk_provider_error_preserved',
 'react_requires_renderer','html_does_not_mask_react','no_observed_network_calls']
 check(value.get('status')=='OPTIONAL_EMAIL_SDK_PROBE_PASS' and value.get('checks')==names and value.get('passed')==10,'PROBE_CHECKS_INCOMPLETE')
 check(value.get('networkAttempts')==0 and value.get('realEmailSent') is False and value.get('applicationModulesExecuted') is False,'PROBE_SCOPE_CHANGED')
 check(type(value.get('rendererAttempts')) is int and value['rendererAttempts']>=2,'NEGATIVE_RENDERER_CHECK_MISSING')
 check(value.get('nodeVersion')==VERSION and value.get('nodeExecutable')==str(NODE_REAL),'PROBE_NODE_CHANGED')
 check(isinstance(value.get('loadedFiles'),list) and 0<len(value['loadedFiles'])<=5000,'PROBE_LOADED_FILES_SHAPE')

def main():
 r={'commandId':'MMHB_SAVED_EMAIL_EXTERNAL_QUALIFICATION','status':'STOPPED','releaseDecision':'NO_GO',
 'sourceWrites':0,'installRun':False,'buildRun':False,'serverStarted':False,'databaseAccessRequested':False,'deployed':False,
 'realEmailSent':False,'emailDeliveryTested':False,'applicationAcceptanceTestsRun':False,'sdkProbeRun':False,
 'originalReceiptRewritten':False,'compiledPackageModified':False,'fullDependencyTreeIntegrityVerified':False,
 'networkIsolation':'NOT_ENFORCED;FAKE_TRANSPORT_AND_JS_NETWORK_GUARDS','nextAction':'RETURN_RESULT_ONLY;PRESERVE_ALL_EVIDENCE;DO_NOT_REBUILD_OR_DEPLOY'}
 ns=None;job=None;before=None;phase='SAVED_CANDIDATE_PREFLIGHT'
 previous=signal.getsignal(signal.SIGALRM)
 def timeout(signum,frame):raise Stop('REVIEW_TIME_LIMIT')
 signal.signal(signal.SIGALRM,timeout);signal.alarm(180)
 os.umask(0o077)
 try:
  check(Path.cwd()==ROOT,'WRONG_WORKSPACE');ns,source=load_helper()
  ns['directory'](BASE,True);ns['directory'](CANDIDATE,True)
  check(not os.path.lexists(REVIEW),'EXISTING_EMAIL_REVIEW_PRESERVE_AND_REVIEW')
  initial={n:pinned(ns,CANDIDATE/n,h) for n,h in SAVED_PINS.items()}
  receipt=jload(initial['result.json']);manifest=jload(initial['server-package-manifest.private.json'])
  check(receipt.get('reason')=='UNREVIEWED_EXTERNAL_IMPORT_IN_SERVER_BUNDLE' and receipt.get('serverBuildExitCode')==0 and receipt.get('serverSyntaxExitCode')==0,'UNEXPECTED_SAVED_BUILD_RECEIPT')
  check(receipt.get('candidateSourceTreeSha256')==CANDIDATE_SOURCE and receipt.get('serverStarted') is False,'CANDIDATE_IDENTITY_CHANGED')
  entries=ns['validate_entries'](manifest['files'],953,PACKAGE_TREE,True)
  check(ns['tree'](PROJECT/'dist',True)==entries,'COMPILED_PACKAGE_CHANGED')
  source_entries=jload(ns['read'](CANDIDATE/'candidate-source-manifest.private.json',8*1024*1024))
  ns['validate_entries'](source_entries,2083,CANDIDATE_SOURCE)
  adapted=pinned(ns,PROJECT/'scripts/build-server.candidate.mjs',BUILDER_SHA)
  ns['candidate_inputs_unchanged'](PROJECT,source_entries,adapted)
  sdk=ns['INSTALL']/'project/node_modules/resend';sdk_entry=sdk/'dist/index.mjs'
  for name,h in EMAIL_PINS.items():
   data=ns['read'](PROJECT/name)
   if sha(data)!=h:
    r['changedReviewedCaller']={'path':name,'expectedSha256':h,'actualSha256':sha(data)}
    raise Stop('CANDIDATE_EMAIL_CALLER_REQUIRES_REVIEW')
  pinned(ns,sdk_entry,SDK_SHA)
  lock=jload(pinned(ns,ns['INSTALL']/'project/package-lock.json',LOCK_SHA,8*1024*1024))
  sdk_manifest=jload(ns['read'](sdk/'package.json',128*1024));sdk_metadata(lock,sdk_manifest)
  meta=jload(initial['project/server-metafile.private.json']);identity=jload(initial['node-identity.private.json'])
  r['emailImportContract']=metadata_contract(meta,identity,PROJECT,sdk_entry)
  check(next(iter(meta['outputs'].values())).get('bytes')==len(initial['project/dist/server.mjs']),'COMPILER_OUTPUT_SIZE_DIFFERS_FROM_SAVED_BUNDLE')
  # Bind the Node transition to the owner's passing record, without rerunning it.
  pinned(ns,BASE/'node-runtime-transition-v1/result.json','2f58578ddc55a5a6e999835a8095604c2355a6c7ece2cf531c35670b7308d79d')
  pinned(ns,NODE,NODE_SHA,256*1024*1024);pinned(ns,NODE_REAL,NODE_REAL_SHA,256*1024*1024)
  for p in (NODE,NODE_REAL):check(not p.stat().st_mode&0o022 and os.access(p,os.X_OK),'NODE_PERMISSIONS_CHANGED')
  check(ns['shutil'].disk_usage(BASE).free>=256*1024*1024,'INSUFFICIENT_EVIDENCE_SPACE')
  before={'evidence':{n:sha(v) for n,v in initial.items()},'sdkTree':ns['tree'](sdk,True),
          'controls':ns['controls'](),'candidateSourceManifest':sha(ns['read'](CANDIDATE/'candidate-source-manifest.private.json'))}
  phase='CREATE_SEPARATE_REVIEW';REVIEW.mkdir(mode=0o700);job=REVIEW
  r['evidenceDirectory']=str(job)
  ns['put'](job/'checked-inputs.private.json',canonical(before)+b'\n')
  for name in ('home','tmp'):(job/name).mkdir(mode=0o700)
  ns['put'](job/'probe.mjs',PROBE.encode())
  config={'sdkEntry':str(sdk_entry),'installModules':str(ns['INSTALL']/'project/node_modules'),
          'nodeVersion':VERSION,'nodeExecutable':str(NODE_REAL)}
  ns['put'](job/'probe-config.private.json',canonical(config)+b'\n')
  env={'PATH':str(NODE.parent)+':/usr/bin:/bin','HOME':str(job/'home'),'TMPDIR':str(job/'tmp'),
       'NODE_ENV':'production','CI':'true','LANG':'C.UTF-8','NODE_DISABLE_COMPILE_CACHE':'1','NO_COLOR':'1'}
  phase='OPTIONAL_EMAIL_SDK_TEST';r['sdkProbeRun']=True
  print('PROGRESS=EXACT_SAVED_EMAIL_INPUTS_VERIFIED;SECONDS=0',flush=True)
  code=ns['execute']([str(NODE),'--no-global-search-paths',str(job/'probe.mjs'),str(job/'probe-config.private.json')],job,env,job/'sdk-probe.private.log',60,phase)
  r['sdkProbeExitCode']=code
  check(code==0,'OPTIONAL_EMAIL_SDK_PROBE_FAILED')
  output=ns['read'](job/'sdk-probe.private.log',8*1024*1024).decode('utf-8')
  results=[jload(line[13:].encode()) for line in output.splitlines() if line.startswith('PROBE_RESULT=')]
  check(len(results)==1,'PROBE_RECEIPT_COUNT');probe=results[0];check_probe(probe)
  for item in probe['loadedFiles']:
   p=Path(item['path']);check(p.is_absolute() and p.resolve()==p and p.is_relative_to(ns['INSTALL']/'project/node_modules'),'SDK_LOADED_FILE_ESCAPES')
   pinned(ns,p,item['sha256'])
  ns['put'](job/'sdk-probe-result.private.json',canonical(probe)+b'\n')
  r['sdkProbe']={k:v for k,v in probe.items() if k!='loadedFiles'};r['sdkLoadedFileCount']=len(probe['loadedFiles'])
  phase='SAVED_COMPILER_METADATA_REVIEW'
  r['compilerInputDigestsObservedNowNotAtOriginalBuild']=True
  # The sole new exemption is permitted AFTER exact graph, source, lock and probe checks.
  original="allowed={'pg-native','pg-cloudflare','bufferutil','utf-8-validate','bcrypt'}"
  replacement="allowed={'pg-native','pg-cloudflare','bufferutil','utf-8-validate','bcrypt','@react-email/render'}"
  check(source.count(original)==1,'EXTERNAL_REVIEW_LOCATION_CHANGED')
  patched=source.replace(original,replacement,1);r['metadataReviewerPythonSha256']=sha(patched.encode())
  review_ns={'__name__':'mmhb_saved_metadata_reviewer'};exec(compile(patched,'<exact-optional-email-reviewer>','exec'),review_ns)
  review_ns['JOB']=job
  r['compilerInputs']=review_ns['analyze_meta'](PROJECT,set(identity['builtins']))
  observations=ns['read'](job/'compiler-input-observations.private.json',8*1024*1024)
  for item in jload(observations):
   p=(PROJECT/item['path']).resolve();pinned(ns,p,item['sha256'])
  phase='FINAL_SAVED_CANDIDATE_PRESERVATION'
  ns['candidate_inputs_unchanged'](PROJECT,source_entries,adapted)
  check(ns['tree'](PROJECT/'dist',True)==entries,'PACKAGE_CHANGED_DURING_REVIEW')
  check(ns['tree'](sdk,True)==before['sdkTree'],'SDK_CHANGED_DURING_REVIEW')
  check(ns['controls']()==before['controls'],'WATCHED_WORKSPACE_INPUT_CHANGED')
  for name,h in before['evidence'].items():pinned(ns,CANDIDATE/name,h)
  pinned(ns,NODE,NODE_SHA,256*1024*1024);pinned(ns,NODE_REAL,NODE_REAL_SHA,256*1024*1024)
  r.update(status='SAVED_PACKAGE_EXTERNAL_REVIEW_PASS_NOT_RELEASE',packageFileCount=953,packageTreeSha256=PACKAGE_TREE,
           candidateSourceFilesRechecked=len(source_entries),checkedInputsUnchanged=True,packageRehashed=True,
           rendererCapability='UNAVAILABLE;ONLY_REVIEWED_HTML_TEXT_USAGE_QUALIFIED',
           nextAction='REVIEW_RUNTIME_RESOURCES_AND_CONTROLLED_STARTUP;NO_PRODUCTION_START_OR_DEPLOY')
 except Exception as exc:
  r.update(failedGate=phase,errorType=type(exc).__name__,reason=str(exc) if isinstance(exc,Stop) else getattr(exc,'code','EMAIL_EXTERNAL_QUALIFICATION_FAILED'))
 finally:
  signal.alarm(0);signal.signal(signal.SIGALRM,previous)
  if before is not None and ns is not None:
   checks={}
   actions={
    'originalEvidenceUnchanged':lambda:all(sha(ns['read'](CANDIDATE/n))==h for n,h in before['evidence'].items()),
    'compiledPackageUnchanged':lambda:ns['tree'](PROJECT/'dist',True)==entries,
    'sdkPackageUnchanged':lambda:ns['tree'](sdk,True)==before['sdkTree'],
    'watchedWorkspaceInputsUnchanged':lambda:ns['controls']()==before['controls'],
    'candidateSourceManifestUnchanged':lambda:sha(ns['read'](CANDIDATE/'candidate-source-manifest.private.json'))==before['candidateSourceManifest'],
    'candidateSourceFilesUnchanged':lambda:ns['candidate_inputs_unchanged'](PROJECT,source_entries,adapted) is None}
   for name,action in actions.items():
    try:checks[name]=action()
    except Exception:checks[name]=False
   r['preservation']=checks
   if not all(checks.values()):r['status']='STOPPED';r['preservationFailure']=True;r['checkedInputsUnchanged']=False
  if job is not None and ns is not None:
   try:ns['put'](job/'result.json',json.dumps(r,indent=2).encode()+b'\n')
   except Exception:r['status']='STOPPED';r['receiptWriteFailed']=True
  print('RESULT='+json.dumps(r,separators=(',',':')))
 return 0 if r['status']=='SAVED_PACKAGE_EXTERNAL_REVIEW_PASS_NOT_RELEASE' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_EMAIL_EXTERNAL_PY
)
