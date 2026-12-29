#!/usr/bin/env bash
# Read-only saved-candidate resources/startup audit; no application execution.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_RUNTIME_RESOURCE_PY'
"""Read-only, saved-candidate runtime-resource review. Never start the application."""
import ast, collections, hashlib, json, os, re, signal, stat
from pathlib import Path

ROOT=Path('/home/runner/workspace')
BASE=ROOT/'.git/mmhb-review-evidence'
JOB=BASE/'server-package-candidate-v1'
PROJECT=JOB/'project'
EMAIL=BASE/'server-email-external-review-v1'
HELPER_SHA='f706fa48598093a2cd9ee4e76a4e24c44c2dfc1180373646ea9e1626312fec4e'
HELPER_SOURCE_SHA='ea3bb9ba21b35aa117785d48421b4a70e60f7a82f77f21eb66bdb86effa84ff8'
PACKAGE_TREE='225a07d0022b348b94058c7c77e7d0efbd61884806b3e220b61f718a8e4304bd'
SOURCE_TREE='b4837215968c6e034e0c96dde1da476284bab95496b58b052feb4fd8a0fcc714'
SAVED_PINS={
 'result.json':'01965c150644a650f5ab2f60be334abea721b79b15a66ea7ec27a2bdaeb30732',
 'server-package-manifest.private.json':'2eb7e349a648d691fbdbffa35790355737c8b0b8fee467c0325aa82aba14eee5',
 'project/server-metafile.private.json':'e7931acb28af9ad45b9e6e01b155e075c2228d2c4946d4f6465b31e19d1ebd8e',
 'project/dist/server.mjs':'17858e60832b37054eab93b0f751ad53828fa26a2d6d85ec2dd326e3e8ec781e',
}
REVIEWED_CONSUMERS = {'server/app.mjs': {'sha256': '8c9eefefc1193d2b5a8654197c0c864893285e4cb2d9d98b523f334cc5f3bbfa', 'sourceBehaviors': ['SCHEMA_BOOTSTRAP_AFTER_LISTEN', 'AWAITED_AUTH_SETUP', 'BINDS_ALL_INTERFACES', 'PORT_COLLISION_CAN_SIGNAL_OLDER_PROCESSES']}, 'server/db/connection.mjs': {'sha256': '6baa2747e839ce79d623564b5ad64067e9a8ca90975dc262383185592e7500fc', 'sourceBehaviors': ['DATABASE_URL_REQUIRED_AT_MODULE_LOAD', 'POSTGRES_POOL_CONFIGURATION']}, 'server/db/ensureSchema.mjs': {'sha256': 'f8db060b03d1b85c632cc8a183d9843fe05701a73fdcd9e3a2c752fdafacf451', 'sourceBehaviors': ['READS_CANONICAL_SQL_BESIDE_BUNDLE', 'CAN_EXECUTE_SCHEMA_STATEMENTS']}, 'server/startupReadiness.mjs': {'sha256': '22747454dfdbd1e04e1f82c6e6ae046206d2ef16e0a40c8ea26fec33403e60f3', 'sourceBehaviors': ['READINESS_DEPENDS_ON_SCHEMA_BOOTSTRAP_RESULT']}, 'server/replit_integrations/auth/replitAuth.mjs': {'sha256': '3fab46700c444561f993b8f0b0a687ea9bf03cb1f19f6408b41c22b36c14ff49', 'sourceBehaviors': ['AUTH_SETUP_PERFORMS_OIDC_DISCOVERY', 'SESSION_STORE_USES_DATABASE']}, 'server/lib/promptEngine.mjs': {'sha256': 'fbbd43eaab399b029b5d976508da8f1e055e25d69fd2ee65551e23d102363170', 'sourceBehaviors': ['LOADS_AI_REGISTRIES_AT_MODULE_LOAD', 'LOADS_PROMPT_MARKDOWN_ON_REQUEST', 'CAN_EDIT_PROMPT_MARKDOWN']}, 'server/engine/prompt-os/kernel-bridge.mjs': {'sha256': '79bcf958b3d336839f8aac2f072e6566bfefd1276d5d9af22cb53389cfc811c8', 'sourceBehaviors': ['CWD_KERNEL_FILES', 'EXISTENCE_HEALTH_IS_NOT_GATE_ENFORCEMENT']}, 'server/lib/healScheduler.mjs': {'sha256': 'd68159a5ef62eac98f6d5325cfd1e5df2a4c7cce2cebdf1f4fa097efb081de0f', 'sourceBehaviors': ['OPT_IN_SELF_REPAIR_CHILD_PROCESS', 'WRITES_SCHEDULER_STATUS']}, 'server/routes/narrative-drafts.mjs': {'sha256': '448a95313d6358c5687b2f9c32f1c957063909c9c8f7f24e2d8c9db7931aced3', 'sourceBehaviors': ['READS_NARRATIVE_CONTENT_ON_REQUEST']}, 'server/routes/rss.mjs': {'sha256': '164d2d1e12c0e63b568fdcc077a12ce801f512a74385f63e8c45e999d81b6430', 'sourceBehaviors': ['FILESYSTEM_FALLBACK_ON_DATABASE_ERROR']}, 'server/ai/memory.mjs': {'sha256': '88d24dab51ca97b6a11822b603f6b6b1bb861dc2f05598343d2baffa2299bdf8', 'sourceBehaviors': ['FILE_BACKED_USER_MEMORY']}, 'server/ai/memorySummary.mjs': {'sha256': 'f2afd5c3364802c597c4a2cf5ee33d23ee64ee8639e6ab45ae7f5f69ce477141', 'sourceBehaviors': ['FILE_BACKED_USER_SUMMARIES']}, 'server/ai/profileStore.mjs': {'sha256': 'd8332f00f34f8570b41cbedf15c21570149db5254f1c91504687a295fcadb7f7', 'sourceBehaviors': ['FILE_BACKED_USER_PROFILES']}, 'server/utils/usageCounter.mjs': {'sha256': '208a2aaf39ea6e0691b5d9220be1803e80dbad7dd0f6e3e43894ed3f209e767b', 'sourceBehaviors': ['FILE_BACKED_USAGE_COUNTERS']}, 'server/ai/aiTelemetry.mjs': {'sha256': 'a4d5272af4ad363a61f4442816f70803d0522a71cc17d9c6f74716ed357f500a', 'sourceBehaviors': ['WRITABLE_TELEMETRY_LOGS']}, 'server/logging/aiLogger.mjs': {'sha256': '0ee3949f2f53b701ac69cebb51906386e1b7ce6a7ace6cb7e387e5e115bb9e57', 'sourceBehaviors': ['CREATES_LOG_DIRECTORY_AT_MODULE_LOAD']}, 'server/logging/safetyLogger.mjs': {'sha256': '4b7c7138a464b078556def1330b32c81e1f27a89f79311333e9c14662bf9b5b6', 'sourceBehaviors': ['CREATES_LOG_DIRECTORY_AT_MODULE_LOAD']}, 'server/routes/admin-publishing.mjs': {'sha256': '7df2f1315dce88220b0942dd0020b8b1e62eb69a723a1b3e2d3431b5508322d1', 'sourceBehaviors': ['FILE_BACKED_PUBLISHING_STATE_AND_CONTENT']}, 'server/lib/platformEvolution.mjs': {'sha256': 'f54e34b567b0dbd2ae491e59a2aa7300f0ec82e493268aa3f30c0f53f0f21669', 'sourceBehaviors': ['SOURCE_TREE_DIAGNOSTICS', 'WRITABLE_AUDIT_HISTORY']}, 'server/db/sslConfig.mjs': {'sha256': '5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa', 'sourceBehaviors': ['MAY_READ_CONFIGURED_POSTGRES_CA_FILE']}, 'server/bootstrap.mjs': {'sha256': 'a081e09d3ad6cd726dca7cde16c8e8616ba4d956bc7ed36b38d6b7eb868ffc55', 'sourceBehaviors': ['CAN_SPAWN_NPM_INSTALL']}}
KERNEL_FILES=(
 'governance/MASTER_STRATEGY.md','governance/domain-router.md',
 'governance/execution-protocol.md','governance/quality-gates.md',
 'engines/business-command-engine.md','schemas/promptspec.schema.json',
 'scripts/verify-platform-kernel.mjs','install.sh')
CONTENT_FILES=(
 'content/narrative/social_posts.json','content/blog/index.json',
 'content/publishing/publishingRegistry.json','content/publishing/calendar/editorial_calendar.json',
 'content/publishing/pillars.json','content/publishing/newsletter/drafts.json')
MUTABLE_ROOTS=('data/memory','data/memory-summary','data/memory-profile','data/usage',
              'logs','docs','data/publishing_featured.json','data/publishing_status.json',
              'ai/healing/_audit.log.jsonl','ai/business/_audit.log.jsonl')
MAX_RESOURCE=1024*1024
MAX_RESOURCES=512
MAX_SCAN_LINES=2000
SIGNALS={
 'FILESYSTEM_READ':r'\b(?:readFileSync|readFile|createReadStream|readdirSync|readdir|existsSync)\s*\(',
 'FILESYSTEM_WRITE':r'\b(?:writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|mkdir|renameSync|rename)\s*\(',
 'CHILD_PROCESS':r'\b(?:spawn|spawnSync|execFile|execFileSync|execSync)\s*\(',
 'PROCESS_SIGNAL':r'\bprocess\.kill\s*\(',
 'CWD_BASED_PATH':r'\bprocess\.cwd\s*\(',
 'MODULE_RELATIVE_PATH':r'\bimport\.meta\.url\b|\b__dirname\b',
 'DYNAMIC_REQUIRE':r'\bcreateRequire\s*\(',
 'LISTENER':r'\.listen\s*\(',
}

class Stop(Exception):
 def __init__(self,code,path=None):
  self.code=code;self.path=str(path) if path is not None else None
  super().__init__(code)

def check(ok,code,path=None):
 if not ok:raise Stop(code,path)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':')).encode()
def stamp(s):return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))
def safe_relative(name):
 check(isinstance(name,str) and name and not name.startswith('/') and '\\' not in name and
       all(p not in ('','.','..') for p in name.split('/')) and
       not any(ord(c)<32 or ord(c)==127 for c in name),'UNSAFE_RELATIVE_PATH')
 return name

def read(path,limit=8*1024*1024):
 """Open only ordinary files, with no-follow directory descriptors on every component."""
 path=Path(path);check(path.is_absolute(),'ABSOLUTE_PATH_REQUIRED');safe_relative(path.as_posix()[1:])
 opened=[]
 try:
  fd=os.open(path.anchor,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW);opened.append(fd)
  for part in path.parts[1:-1]:
   fd=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);opened.append(fd)
  parent=fd;fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent);opened.append(fd)
  first=os.fstat(fd);check(stat.S_ISREG(first.st_mode) and first.st_size<=limit,'FILE_TYPE_OR_SIZE',path)
  blocks=[];total=0
  while True:
   block=os.read(fd,min(65536,limit+1-total))
   if not block:break
   total+=len(block);check(total<=limit,'READ_SIZE_LIMIT');blocks.append(block)
  check(stamp(first)==stamp(os.fstat(fd))==stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),
        'FILE_CHANGED_DURING_READ',path)
  return b''.join(blocks)
 except OSError as exc:
  exc.mm_resource_path=str(path)
  raise
 finally:
  for fd in reversed(opened):os.close(fd)

def jload(raw):
 def unique(pairs):
  out={}
  for k,v in pairs:check(k not in out,'DUPLICATE_JSON_KEY');out[k]=v
  return out
 def invalid(value):raise Stop('NONFINITE_JSON_VALUE')
 return json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)

def label(value):
 if (not re.fullmatch(r'[A-Za-z0-9_./() -]{1,180}',value) or
     re.search(r'(?i)(secret|credential|password|token|patient|\.env|[a-z0-9]{32})',value)):
  return 'REDACTED_PATH_SHA256_'+sha(value.encode('utf-8','surrogatepass'))
 return value

def load_reader():
 raw=read(ROOT/'MMHB-package-server.sh',128*1024)
 check(sha(raw)==HELPER_SHA,'PACKAGER_CHECKSUM_MISMATCH')
 text=raw.decode();start="<<'MMHB_SERVER_PACKAGE_PY'\n";end='\nMMHB_SERVER_PACKAGE_PY\n'
 check(text.count(start)==text.count(end)==1,'HELPER_BOUNDARY_CHANGED')
 source=text.split(start,1)[1].split(end,1)[0]
 check(sha(source.encode())==HELPER_SOURCE_SHA,'HELPER_SOURCE_MISMATCH')
 # Load the checked filesystem/manifest definitions; main(), execute() and builds are never called.
 ns={'__name__':'mmhb_readonly_resource_audit'}
 exec(compile(source,'<checksum-bound-filesystem-reader>','exec'),ns)
 return ns

def validate_email_receipt(r):
 check(isinstance(r,dict) and r.get('commandId')=='MMHB_SAVED_EMAIL_EXTERNAL_QUALIFICATION' and
       r.get('status')=='SAVED_PACKAGE_EXTERNAL_REVIEW_PASS_NOT_RELEASE' and r.get('releaseDecision')=='NO_GO',
       'EMAIL_QUALIFICATION_RECEIPT_NOT_PASS')
 for key in ('sourceWrites',):check(type(r.get(key)) is int and r[key]==0,'EMAIL_RECEIPT_SCOPE')
 for key in ('serverStarted','databaseAccessRequested','deployed','realEmailSent','emailDeliveryTested',
             'applicationAcceptanceTestsRun','originalReceiptRewritten','compiledPackageModified'):
  check(r.get(key) is False,'EMAIL_RECEIPT_SCOPE')
 check(r.get('packageFileCount')==953 and r.get('packageTreeSha256')==PACKAGE_TREE and
       r.get('candidateSourceFilesRechecked')==2083 and r.get('packageRehashed') is True and
       r.get('checkedInputsUnchanged') is True,'EMAIL_RECEIPT_CANDIDATE_MISMATCH')
 probe=r.get('sdkProbe',{})
 expected=['import_and_constructor_without_renderer','html_without_renderer','text_without_renderer',
  'html_text_without_renderer','null_react_without_renderer','request_options_preserved',
  'sdk_provider_error_preserved','react_requires_renderer','html_does_not_mask_react','no_observed_network_calls']
 check(r.get('sdkProbeExitCode')==0 and probe.get('status')=='OPTIONAL_EMAIL_SDK_PROBE_PASS' and
       probe.get('checks')==expected and probe.get('passed')==10 and probe.get('networkAttempts')==0 and
       probe.get('realEmailSent') is False,'EMAIL_PROBE_EVIDENCE_DIFFERS')
 checks=r.get('preservation',{})
 needed={'originalEvidenceUnchanged','compiledPackageUnchanged','sdkPackageUnchanged',
         'watchedWorkspaceInputsUnchanged','candidateSourceManifestUnchanged','candidateSourceFilesUnchanged'}
 check(set(checks)==needed and all(checks[k] is True for k in needed),'EMAIL_PRESERVATION_NOT_PASS')
 check(r.get('emailImportContract',{}).get('policy')=='EXACT_HTML_TEXT_CALLERS_ONLY;REACT_RENDERING_NOT_SUPPORTED',
       'EMAIL_POLICY_CHANGED')

def file_state(path):
 """Return metadata/hash only. Caller supplies reviewed static-asset paths; no mutable-user-data paths."""
 path=Path(path);parts=path.parts;current=Path(path.anchor)
 try:
  for part in parts[1:]:
   current/=part;s=os.lstat(current)
   if stat.S_ISLNK(s.st_mode):return {'state':'SYMLINK_NOT_FOLLOWED'},None
   if current!=path and not stat.S_ISDIR(s.st_mode):return {'state':'PARENT_NOT_DIRECTORY'},None
  if not stat.S_ISREG(s.st_mode):return {'state':'NOT_REGULAR_FILE'},None
  if s.st_size>MAX_RESOURCE:return {'state':'SIZE_LIMIT','bytes':s.st_size},None
  raw=read(path,MAX_RESOURCE)
  return {'state':'FILE','bytes':len(raw),'sha256':sha(raw)},raw
 except FileNotFoundError:return {'state':'ABSENT'},None
 except PermissionError:return {'state':'PERMISSION_DENIED'},None


def registry_shape(raw):
 if raw is None:return {'state':'NOT_READABLE'},[]
 try:
  obj=jload(raw)
  check(isinstance(obj,dict) and isinstance(obj.get('prompts'),list) and len(obj['prompts'])<=200,'REGISTRY_SHAPE')
  ids=[]
  for p in obj['prompts']:
   check(isinstance(p,dict) and isinstance(p.get('id'),str) and
         re.fullmatch(r'[a-z]\d{2}_[a-z0-9_]{1,100}',p['id']) is not None,'REGISTRY_ID')
   check(p['id'] not in ids,'DUPLICATE_PROMPT_ID');ids.append(p['id'])
  return {'state':'PARSED_BOUNDED_IDS_ONLY','promptCount':len(ids),
          'registrySemanticsOrContentSafetyValidated':False},ids
 except (Stop,ValueError,UnicodeError,RecursionError):
  return {'state':'INVALID_OR_UNSUPPORTED_REGISTRY','registrySemanticsOrContentSafetyValidated':False},[]


def resource_snapshot():
 locations={'workspace':ROOT,'candidateProject':PROJECT,'distAsWorkingDirectory':PROJECT/'dist'}
 paths=set('prompt-os-kernel/'+p for p in KERNEL_FILES)|set(CONTENT_FILES)
 # These two scripts are only metadata/hash checks, never run or copied.
 paths.update(('scripts/heal-self.mjs','scripts/heal-360.mjs'))
 registries={};observed={}
 for loc,root in locations.items():
  registries[loc]={}
  for engine in ('healing','business'):
   rel='ai/'+engine+'/registry.json';info,raw=file_state(root/rel)
   observed[(loc,rel)]=info;shape,ids=registry_shape(raw);registries[loc][engine]=shape
   paths.add(rel);paths.add('ai/'+engine+'/system.md')
   paths.update('ai/'+engine+'/prompts/'+name+'.md' for name in ids)
 check(len(paths)<=MAX_RESOURCES,'RESOURCE_PATH_LIMIT')
 rows=[]
 for rel in sorted(paths):
  safe_relative(rel);states={}
  for loc,root in locations.items():
   if (loc,rel) not in observed:observed[(loc,rel)]=file_state(root/rel)[0]
   states[loc]=observed[(loc,rel)]
  rows.append({'path':rel,**states})
 counts={loc:dict(collections.Counter(r[loc]['state'] for r in rows)) for loc in locations}
 return {'pathsChecked':len(rows),'locationsCompared':'PRESENCE_COMPARISON_NOT_SELECTED_STARTUP_CWD',
         'registrySummaries':registries,'countsByLocation':counts,'resources':rows,
         'resourceContentsPrinted':False,'resourcesCopiedOrApproved':False}


def consumer_review(source_entries,meta):
 source_by={e['path']:e for e in source_entries};inputs=meta.get('inputs',{})
 check(isinstance(inputs,dict) and isinstance(meta.get('outputs'),dict),'METAFILE_SHAPE')
 rows=[];texts={}
 for name,reference in REVIEWED_CONSUMERS.items():
  item=source_by.get(name);match=False
  if item:
   raw=read(PROJECT/name);check(sha(raw)==item['sha256'],'SELECTED_CONSUMER_CHANGED',PROJECT/name)
   texts[name]=raw;match=sha(raw)==reference['sha256']
  contribution=0
  for output in meta['outputs'].values():
   n=output.get('inputs',{}).get(name,{}).get('bytesInOutput',0)
   check(type(n) is int and n>=0,'METAFILE_CONTRIBUTION_INVALID');contribution+=n
  rows.append({'file':label(name),'capturedInSourceManifest':bool(item),
               'includedInCompilerInputs':name in inputs,'bytesRecordedInBundle':contribution,
               'matchesReviewedSource':match,
               'sourceBehaviors':reference['sourceBehaviors'] if match else ['SOURCE_INTERPRETATION_NOT_TRANSFERRED']})
 return rows


def lexical_signal_review(source_entries,meta):
 source_by={e['path']:e for e in source_entries};rows=[];total=0;scanned=0
 for name in sorted(meta['inputs']):
  if name not in source_by or not name.startswith(('server/','shared/')) or Path(name).suffix not in ('.mjs','.js','.cjs','.ts'):
   continue
  raw=read(PROJECT/name);check(sha(raw)==source_by[name]['sha256'],'SCANNED_SOURCE_CHANGED',PROJECT/name)
  scanned+=1;hits={}
  for n,line in enumerate(raw.decode('utf-8').splitlines(),1):
   for category,pattern in SIGNALS.items():
    if re.search(pattern,line):hits.setdefault(category,[]).append(n);total+=1
   check(total<=MAX_SCAN_LINES,'LEXICAL_SIGNAL_LIMIT')
  if hits:rows.append({'file':label(name),'signalsAtSourceLines':hits})
 return {'scannedCompilerSourceFiles':scanned,'matchingFiles':len(rows),'signals':rows,
         'method':'LEXICAL_REVIEW_QUEUE;COMMENTS_AND_INACTIVE_CODE_CAN_MATCH;ALIASES_CAN_BE_MISSED',
         'exhaustiveRuntimeClosureVerified':False}


def omission_names(ns):
 """Metadata-only mapping to the saved digest list. Never read excluded contents."""
 saved=jload(read(JOB/'server-omitted-path-digests.json'))
 check(isinstance(saved,list) and len(saved)<=1000,'OMISSION_MANIFEST_SHAPE')
 for e in saved:
  check(isinstance(e,dict) and set(e)=={'pathSha256','reason'} and
        re.fullmatch('[a-f0-9]{64}',e['pathSha256']) is not None,'OMISSION_ENTRY_SHAPE')
 observed=[];visits=0
 def walk(folder,depth=0):
  nonlocal visits
  check(depth<=24,'OMISSION_DEPTH_LIMIT')
  s=os.lstat(folder);check(stat.S_ISDIR(s.st_mode),'OMISSION_DIRECTORY_NOT_ORDINARY')
  with os.scandir(folder) as it:names=sorted(e.name for e in it)
  for name in names:
   visits+=1;check(visits<=20000,'OMISSION_ENTRY_LIMIT')
   p=folder/name;rel=p.relative_to(ROOT).as_posix();info=os.lstat(p);low=name.lower();reason=None
   if low in ns['PRUNE'] or low.startswith('.env') or low in ('.npmrc','.netrc','.yarnrc'):
    reason='EXCLUDED_DIRECTORY_OR_PRIVATE_NAME'
   elif stat.S_ISLNK(info.st_mode):reason='CURRENT_SYMLINK_NOT_FOLLOWED'
   elif stat.S_ISDIR(info.st_mode):walk(p,depth+1);continue
   elif not stat.S_ISREG(info.st_mode):reason='CURRENT_SPECIAL_FILE_NOT_OPENED'
   elif Path(low).suffix not in ns['SOURCE_SUFFIX']:reason='UNSELECTED_NONCODE_RESOURCE'
   if reason:
    observed.append({'path':('REDACTED_PATH_SHA256_'+sha(rel.encode()) if reason=='EXCLUDED_DIRECTORY_OR_PRIVATE_NAME' else label(rel)),
                     'pathSha256':sha(rel.encode()),'reason':reason})
  check(stamp(os.lstat(folder))==stamp(s),'OMISSION_DIRECTORY_CHANGED')
 walk(ROOT/'server');by_hash={e['pathSha256']:e for e in observed}
 matches=[]
 for e in saved:
  matches.append({**e,'currentPath':by_hash.get(e['pathSha256'],{}).get('path','NOT_LOCATED_IN_CURRENT_SCOPE'),
                  'reasonMatches':by_hash.get(e['pathSha256'],{}).get('reason')==e['reason']})
 return {'savedCount':len(saved),'currentOmissionCount':len(observed),
         'sameDigestSetAndReasons':sorted(saved,key=lambda e:e['pathSha256'])==
            sorted(({k:e[k] for k in ('pathSha256','reason')} for e in observed),key=lambda e:e['pathSha256']),
         'savedOmissions':matches,'currentAdditionalOmissions':[e for e in observed if e['pathSha256'] not in {x['pathSha256'] for x in saved}],
         'excludedFileContentsRead':False}


def inspect(report):
 report['inspectionPhase']='VERIFY_SAVED_PACKAGE_AND_EMAIL_RECEIPT'
 ns=load_reader();evidence={n:read(JOB/n,64*1024*1024) for n in SAVED_PINS}
 for n,h in SAVED_PINS.items():check(sha(evidence[n])==h,'SAVED_PACKAGE_EVIDENCE_CHANGED',JOB/n)
 email_raw=read(EMAIL/'result.json',256*1024);email=jload(email_raw);validate_email_receipt(email)
 check(email.get('evidenceDirectory')==str(EMAIL),'EMAIL_RECEIPT_LOCATION')
 pkg=jload(evidence['server-package-manifest.private.json'])
 package_entries=ns['validate_entries'](pkg['files'],953,PACKAGE_TREE,True)
 check(ns['tree'](PROJECT/'dist',True)==package_entries,'SAVED_PACKAGE_BYTES_CHANGED')
 source_raw=read(JOB/'candidate-source-manifest.private.json')
 source_entries=ns['validate_entries'](jload(source_raw),2083,SOURCE_TREE)
 def verify_sources():
  for e in source_entries:
   b=read(PROJECT/e['path'],64*1024*1024)
   check(sha(b)==e['sha256'] and len(b)==e['bytes'],'SAVED_CANDIDATE_SOURCE_CHANGED',PROJECT/e['path'])
 verify_sources()
 meta=jload(evidence['project/server-metafile.private.json'])
 report['inspectionPhase']='REVIEW_SELECTED_CONSUMERS_AND_RESOURCES'
 report['reviewedConsumers']=consumer_review(source_entries,meta)
 report['staticSourceReview']=lexical_signal_review(source_entries,meta)
 resources=resource_snapshot();omissions=omission_names(ns)
 report['resourceInventory']=resources;report['omittedServerResources']=omissions
 report['mutablePaths']={'reviewedPathNames':list(MUTABLE_ROOTS),'filesOpened':False,'contentsListed':False,
                         'policy':'DO_NOT_COPY_LIVE_USER_DATA_OR_LOGS_INTO_TEST_CANDIDATE'}
 report['proposedStartupPlanRequirements']=[
  'CHOOSE_RESOURCE_LAYOUT_AND_WORKING_DIRECTORY',
  'REVIEW_OTHER_ALLOWED_EXTERNALS_AND_DYNAMIC_LOOKUPS',
  'USE_DISPOSABLE_DATABASE_FOR_SCHEMA_BOOTSTRAP',
  'CONTROL_OIDC_DISCOVERY_AND_ALL_OUTBOUND_TRAFFIC',
  'ISOLATE_WRITABLE_LOGS_AND_USER_STATE',
  'PREVENT_PORT_COLLISION_RECLAIM_FROM_TARGETING_EXISTING_SERVERS',
  'VERIFY_HEALTH_AND_READINESS_SEPARATELY']
 report['inspectionPhase']='FINAL_READ_ONLY_PRESERVATION_CHECK'
 check(resource_snapshot()==resources,'RESOURCE_STATE_CHANGED_DURING_REVIEW')
 check(omission_names(ns)==omissions,'OMISSION_STATE_CHANGED_DURING_REVIEW')
 verify_sources();check(ns['tree'](PROJECT/'dist',True)==package_entries,'PACKAGE_CHANGED_DURING_REVIEW')
 for n,b in evidence.items():check(read(JOB/n,64*1024*1024)==b,'EVIDENCE_CHANGED_DURING_REVIEW')
 check(read(EMAIL/'result.json',256*1024)==email_raw and
       read(JOB/'candidate-source-manifest.private.json')==source_raw,'RECEIPT_OR_MANIFEST_CHANGED')
 check(sha(read(ROOT/'MMHB-package-server.sh',128*1024))==HELPER_SHA,'READER_HELPER_CHANGED')
 report.update(status='RUNTIME_RESOURCE_REVIEW_CAPTURED_NOT_STARTUP_APPROVAL',
  originalPackageTreeSha256=PACKAGE_TREE,packageFilesRehashed=953,candidateSourceFilesRechecked=len(source_entries),
  emailReceiptSha256ObservedThisStep=sha(email_raw),emailReceiptRawHashPreviouslyPinned=False,
  evidenceHashes={n:sha(b) for n,b in evidence.items()},checkedEvidenceAndResourceStateStable=True,
  packageUnchanged=True,resourcesNotRegularAtCandidateProjectCount=sum(1 for r in resources['resources']
          if r['candidateProject']['state']!='FILE'))


def main():
 r={'commandId':'MMHB_RUNTIME_RESOURCE_REVIEW','status':'STOPPED','releaseDecision':'NO_GO',
    'sourceWrites':0,'nodeExecuted':False,'applicationCodeExecuted':False,'testsRerun':False,
    'installRun':False,'buildRun':False,'serverStarted':False,'databaseAccessRequested':False,
    'deployed':False,'rawContentsPrinted':False,'environmentValuesRead':False,'startupAuthorized':False,
    'runtimeResourceClosureVerified':False,'fullWorkspaceIntegrityVerified':False,
    'inspectionPhase':'PREPARATION',
    'nextAction':'RETURN_RESULT_ONLY;REVIEW_RESOURCE_GAPS_AND_STARTUP_ISOLATION;DO_NOT_START_OR_REBUILD'}
 def timeout(signum,frame):raise Stop('REVIEW_TIME_LIMIT')
 previous=signal.getsignal(signal.SIGALRM);signal.signal(signal.SIGALRM,timeout);signal.alarm(180)
 try:
  check(Path.cwd()==ROOT,'WRONG_WORKSPACE');inspect(r)
 except Exception as exc:
  r.update(reason=str(exc) if isinstance(exc,Stop) else getattr(exc,'code','RESOURCE_REVIEW_FAILED'),
           errorType=type(exc).__name__,failedGate=r.get('inspectionPhase','UNKNOWN'))
  p=getattr(exc,'path',None) or getattr(exc,'mm_resource_path',None)
  if p is not None:
   try:p=Path(p).relative_to(ROOT).as_posix()
   except ValueError:p=str(p)
   r['checkedPath']=label(p)
 finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
 print('RESULT='+json.dumps(r,separators=(',',':')))
 return 0 if r['status']=='RUNTIME_RESOURCE_REVIEW_CAPTURED_NOT_STARTUP_APPROVAL' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_RUNTIME_RESOURCE_PY
)
