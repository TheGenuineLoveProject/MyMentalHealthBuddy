#!/usr/bin/env bash
# Private prestart resource assembly. No installation, startup, or deployment.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_STAGE_LAYOUT_PY'
"""Stage a private, source-pinned runtime layout. No Node, app, database or network execution.
The saved 953-file package is preserved; only a new nonoverwritable directory is written.
File copies are independent files, not symlinks or hardlinks. Not a sandbox or release pass.
"""
import collections, hashlib, json, os, re, shutil, signal, stat, time
from pathlib import Path

ROOT=Path('/home/runner/workspace')
BASE_REL='.git/mmhb-review-evidence'
OLD_REL=BASE_REL+'/server-package-candidate-v1'
JOB_NAME='runtime-resource-layout-v1'
SOURCE_TREE='b4837215968c6e034e0c96dde1da476284bab95496b58b052feb4fd8a0fcc714'
PACKAGE_TREE='225a07d0022b348b94058c7c77e7d0efbd61884806b3e220b61f718a8e4304bd'
PACKAGE_COUNT=953
SOURCE_COUNT=2083
MAX_FILE=64*1024*1024
MAX_TOTAL=512*1024*1024
HEADROOM=256*1024*1024
EVIDENCE_PINS={
 OLD_REL+'/result.json':'01965c150644a650f5ab2f60be334abea721b79b15a66ea7ec27a2bdaeb30732',
 OLD_REL+'/server-package-manifest.private.json':'2eb7e349a648d691fbdbffa35790355737c8b0b8fee467c0325aa82aba14eee5',
 OLD_REL+'/project/server-metafile.private.json':'e7931acb28af9ad45b9e6e01b155e075c2228d2c4946d4f6465b31e19d1ebd8e',
 BASE_REL+'/server-email-external-review-v1/result.json':'9fbb61ae233241e5e9dfdfc27d75b4c73dca8cf3775de70cba10cae58c1641f6'
}
RESOURCE_PINS = {'ai/business/prompts/b01_offer_design.md': {'bytes': 949, 'sha256': 'ec5d4e3eb2a13bda0bc593ec7eeb0872c35cfef9f24ed514b7ba632b43de8043'}, 'ai/business/prompts/b02_funnel_map.md': {'bytes': 752, 'sha256': 'f9499b81f35d0a53c3442296f84fd6a70be7ca288a5a905a05f6340da05af1bf'}, 'ai/business/prompts/b03_content_factory.md': {'bytes': 781, 'sha256': 'd27b0be5cbf7509c13cb299e24d8cdc395bb2ead7bb4d4297baf3865152e8252'}, 'ai/business/prompts/b04_email_sequences.md': {'bytes': 970, 'sha256': '4723859fce5ae1d02fac1b27daa4b6fe47b57a8c3b1498e952419e43ab455907'}, 'ai/business/prompts/b05_seo_briefs.md': {'bytes': 941, 'sha256': '38cf749f52577272b841e0e4eb86bf53e9d8d27a71b4c4100dfc1db65746419f'}, 'ai/business/prompts/b06_competitive_scan.md': {'bytes': 805, 'sha256': 'd79db57c633b5e11141b1e5d13af0e13d478d4dab3307e82fdb5be7adc2ea709'}, 'ai/business/prompts/b07_pricing_packaging.md': {'bytes': 995, 'sha256': 'f9e1be975bcbb611cb03d133650619d9356e9515452ee79ea04b0d0c49f51e57'}, 'ai/business/prompts/b08_retention_loyalty.md': {'bytes': 820, 'sha256': 'ebafa326a0a5d552f9fc7316321b93119bc88df7e15b5aa87edff1f6a7feff7b'}, 'ai/business/prompts/b09_partnerships.md': {'bytes': 1075, 'sha256': '7b409622fdf473b8e2e01f5145503fe35578ba7ba0e7d1e05ca94d256a22433d'}, 'ai/business/prompts/b10_ops_sops.md': {'bytes': 1030, 'sha256': 'd03b38de531eb442d925c71a1f33b1ab82667887a4b9ab4d722ff4b6c2ffab8e'}, 'ai/business/registry.json': {'bytes': 848, 'sha256': 'd90a0981f3b9dab33c80da4923aa6abe4e6503762740193a78a8134081c5663b'}, 'ai/business/system.md': {'bytes': 1011, 'sha256': '3c98b23bfb28ae5d1aa41b6693aea2e3d2db184c51d4b428badac5d415c04baf'}, 'ai/healing/prompts/h01_intake.md': {'bytes': 966, 'sha256': '897ee547b4cb3e416dfa342fd4e0b0873f484b490f044f3e6b0c5953451dadec'}, 'ai/healing/prompts/h02_journal_reflect.md': {'bytes': 426, 'sha256': 'f5f4872d9447030b1b26d054894b3650e9bdb2c6c30ff83e0e41fa37a1778902'}, 'ai/healing/prompts/h03_cbt_reframe.md': {'bytes': 1033, 'sha256': '44062bd3e621d7abf7d32b77c01d2f70287a699bb1a913686b5d4c35e01b338d'}, 'ai/healing/prompts/h04_act_values.md': {'bytes': 1095, 'sha256': 'b5ad3efc7403874112502dde7f01b5eb8e9aaf21de93e499036ceafb77ba7f5b'}, 'ai/healing/prompts/h05_breathing_grounding.md': {'bytes': 1105, 'sha256': '0488004edba218e43fa5ecf6aea53df3d98a08838633bf579033f01b36ea4e56'}, 'ai/healing/prompts/h06_sleep_reset.md': {'bytes': 1068, 'sha256': '578769ff00486a72436d68789c403a8f2e31405bb9cc8242249992981104edd2'}, 'ai/healing/prompts/h07_conflict_script.md': {'bytes': 1267, 'sha256': '2aaaa5d222baeb746d452514af1ca17e0417fd013cb45dd1d90891e9f73e63f4'}, 'ai/healing/prompts/h08_safety_check.md': {'bytes': 1797, 'sha256': 'bbafc7827f4ebad1fe975c5c36039a2e1d3a3289fb3a4ead18bd05fa9e57603d'}, 'ai/healing/registry.json': {'bytes': 746, 'sha256': 'be846525e46ce27d2f79f7f3baaeca990f8de91433cff89368da71bcc07178ce'}, 'ai/healing/system.md': {'bytes': 1526, 'sha256': '185686a9a02290ada767a6ca970e336b74479ab109374faf6f852ee6b29f209f'}, 'content/blog/index.json': {'bytes': 2859, 'sha256': '8e70857b567fb367d124c97e5b1687d21acea2721cede66cb4f676a316409835'}, 'content/narrative/social_posts.json': {'bytes': 13882, 'sha256': '70b4386c6004983452bcbe5999bfc1c49438dc2442c817b47b524526225b71a6'}, 'content/publishing/calendar/editorial_calendar.json': {'bytes': 3129, 'sha256': '9a5d5b011a3b16168373f8b409ff735830c0037a576fb310145a50eef7d0334d'}, 'content/publishing/newsletter/drafts.json': {'bytes': 13376, 'sha256': '486d7a118462eb0f4391d7c7d470e3e26fdab1ba9abf85c4617511a94f98cc93'}, 'content/publishing/pillars.json': {'bytes': 3911, 'sha256': '1f9d1410646c18509e3c62ca19cb7a16393eae7639639e7c27e85dbf4205acaf'}, 'content/publishing/publishingRegistry.json': {'bytes': 21358, 'sha256': '8284f200ab71e80d403849ab6e53769dc1259d0e9b70bf668ddb1ecaf7222865'}, 'prompt-os-kernel/engines/business-command-engine.md': {'bytes': 1678, 'sha256': '33b1d426179ef1f4f35e9364272b345a07d8d261e26630d1114571e8f40980c5'}, 'prompt-os-kernel/governance/MASTER_STRATEGY.md': {'bytes': 1405, 'sha256': '1d17a28700a7c38e26696138dec488811297c7f1e0053f51260cb189d7638d87'}, 'prompt-os-kernel/governance/domain-router.md': {'bytes': 2585, 'sha256': '288c4e11cfd98a77b2120e36e9453172cde260ba9d81830d8638e1123b30a117'}, 'prompt-os-kernel/governance/execution-protocol.md': {'bytes': 2107, 'sha256': '053caba9bf2c205dca92bf55421329a4ed3abe4f4ad775d6062d4cb919495c02'}, 'prompt-os-kernel/governance/quality-gates.md': {'bytes': 1803, 'sha256': 'f43cf43bff0f744d5601510bf08827014425908270deed066ae7d269372f39f1'}, 'prompt-os-kernel/install.sh': {'bytes': 799, 'sha256': '607a3f0ef38be50008c314afdb61f102cf0c4a4e837f357667f584e15c21af5e'}, 'prompt-os-kernel/schemas/promptspec.schema.json': {'bytes': 3154, 'sha256': '23cfe8419ca3737a39d66ab3a7d04b0ac98198bf265f899e99846187fb9a7839'}, 'prompt-os-kernel/scripts/verify-platform-kernel.mjs': {'bytes': 3370, 'sha256': '7fab57c10f5d122d24b9b597212fe7f4719e1af0603853e82b4249a598839e86'}}
CONSUMER_PINS = {'server/app.mjs': '8c9eefefc1193d2b5a8654197c0c864893285e4cb2d9d98b523f334cc5f3bbfa', 'server/db/connection.mjs': '6baa2747e839ce79d623564b5ad64067e9a8ca90975dc262383185592e7500fc', 'server/db/ensureSchema.mjs': 'f8db060b03d1b85c632cc8a183d9843fe05701a73fdcd9e3a2c752fdafacf451', 'server/startupReadiness.mjs': '22747454dfdbd1e04e1f82c6e6ae046206d2ef16e0a40c8ea26fec33403e60f3', 'server/replit_integrations/auth/replitAuth.mjs': '3fab46700c444561f993b8f0b0a687ea9bf03cb1f19f6408b41c22b36c14ff49', 'server/lib/promptEngine.mjs': 'fbbd43eaab399b029b5d976508da8f1e055e25d69fd2ee65551e23d102363170', 'server/engine/prompt-os/kernel-bridge.mjs': '79bcf958b3d336839f8aac2f072e6566bfefd1276d5d9af22cb53389cfc811c8', 'server/lib/healScheduler.mjs': 'd68159a5ef62eac98f6d5325cfd1e5df2a4c7cce2cebdf1f4fa097efb081de0f', 'server/routes/narrative-drafts.mjs': '448a95313d6358c5687b2f9c32f1c957063909c9c8f7f24e2d8c9db7931aced3', 'server/routes/rss.mjs': '164d2d1e12c0e63b568fdcc077a12ce801f512a74385f63e8c45e999d81b6430', 'server/ai/memory.mjs': '88d24dab51ca97b6a11822b603f6b6b1bb861dc2f05598343d2baffa2299bdf8', 'server/ai/memorySummary.mjs': 'f2afd5c3364802c597c4a2cf5ee33d23ee64ee8639e6ab45ae7f5f69ce477141', 'server/ai/profileStore.mjs': 'd8332f00f34f8570b41cbedf15c21570149db5254f1c91504687a295fcadb7f7', 'server/utils/usageCounter.mjs': '208a2aaf39ea6e0691b5d9220be1803e80dbad7dd0f6e3e43894ed3f209e767b', 'server/ai/aiTelemetry.mjs': 'a4d5272af4ad363a61f4442816f70803d0522a71cc17d9c6f74716ed357f500a', 'server/logging/aiLogger.mjs': '0ee3949f2f53b701ac69cebb51906386e1b7ce6a7ace6cb7e387e5e115bb9e57', 'server/logging/safetyLogger.mjs': '4b7c7138a464b078556def1330b32c81e1f27a89f79311333e9c14662bf9b5b6', 'server/routes/admin-publishing.mjs': '7df2f1315dce88220b0942dd0020b8b1e62eb69a723a1b3e2d3431b5508322d1', 'server/lib/platformEvolution.mjs': 'f54e34b567b0dbd2ae491e59a2aa7300f0ec82e493268aa3f30c0f53f0f21669', 'server/db/sslConfig.mjs': '5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa', 'server/bootstrap.mjs': 'a081e09d3ad6cd726dca7cde16c8e8616ba4d956bc7ed36b38d6b7eb868ffc55'}
TOOLS=('node','bwrap','unshare','podman','docker','initdb','postgres','pg_ctl','psql','ip')

class Stop(Exception):
    def __init__(self,code,path=None):
        self.code=code;self.path=str(path) if path is not None else None
        super().__init__(code)

def check(ok,code,path=None):
    if not ok:raise Stop(code,path)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def canonical(obj):return json.dumps(obj,sort_keys=True,separators=(',',':')).encode()
def stamp(s):return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def relative(p):
    check(isinstance(p,str) and p and not p.startswith('/') and '\\' not in p and
          all(c not in ('','.','..') for c in p.split('/')) and
          not any(ord(c)<32 or ord(c)==127 for c in p),'UNSAFE_RELATIVE_PATH')
    return p

def open_directory(path):
    path=Path(path);check(path.is_absolute(),'ABSOLUTE_PATH_REQUIRED')
    fd=os.open(path.anchor,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            check(part not in ('.','..'),'UNSAFE_DIRECTORY_PATH')
            child=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd);fd=child
        return fd
    except BaseException:
        os.close(fd);raise

def read(path,limit=MAX_FILE):
    path=Path(path);fd=None;parent=open_directory(path.parent)
    try:
        fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent)
        before=os.fstat(fd)
        check(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE',path)
        pieces=[];n=0
        while True:
            b=os.read(fd,min(65536,limit+1-n))
            if not b:break
            n+=len(b);check(n<=limit,'FILE_SIZE_LIMIT',path);pieces.append(b)
        check(stamp(before)==stamp(os.fstat(fd))==stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),
              'FILE_CHANGED_DURING_READ',path)
        return b''.join(pieces),stat.S_IMODE(before.st_mode)
    except OSError as e:
        e.checked_path=str(path);raise
    finally:
        if fd is not None:os.close(fd)
        os.close(parent)

def jload(raw):
    def unique(pairs):
        d={}
        for k,v in pairs:check(k not in d,'DUPLICATE_JSON_KEY');d[k]=v
        return d
    def nonfinite(v):raise Stop('NONFINITE_JSON_VALUE')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=nonfinite)

def safe_label(value,root):
    try:value=Path(value).relative_to(root).as_posix()
    except ValueError:value=str(value)
    if (len(value)>200 or not re.fullmatch(r'[A-Za-z0-9_./() -]+',value) or
        re.search(r'(?i)(secret|credential|password|token|patient|\.env)',value)):
        return 'REDACTED_PATH_SHA256_'+sha(value.encode('utf8','surrogatepass'))
    return value

def validate_entries(entries,count,digest,modes=False):
    keys={'path','bytes','sha256'}|({'mode'} if modes else set())
    check(isinstance(entries,list) and len(entries)==count,'MANIFEST_COUNT')
    for e in entries:
        check(isinstance(e,dict) and set(e)==keys,'MANIFEST_SHAPE')
        relative(e['path'])
        check(type(e['bytes']) is int and 0<=e['bytes']<=MAX_FILE and isinstance(e['sha256'],str)
              and re.fullmatch('[a-f0-9]{64}',e['sha256']),'MANIFEST_ENTRY')
        if modes:check(type(e['mode']) is int and 0<=e['mode']<=0o777,'MANIFEST_MODE')
    check(entries==sorted(entries,key=lambda e:e['path']) and len({e['path'] for e in entries})==count,
          'MANIFEST_ORDER_OR_DUPLICATE')
    check(sum(e['bytes'] for e in entries)<=MAX_TOTAL,'MANIFEST_TOTAL_LIMIT')
    check(sha(canonical(entries))==digest,'MANIFEST_TREE_MISMATCH')
    return entries

def verify_selected(root,entries,modes=False):
    for e in entries:
        data,mode=read(root/e['path'])
        check(len(data)==e['bytes'] and sha(data)==e['sha256'],'RECORDED_FILE_CHANGED',root/e['path'])
        if modes:check(mode==e['mode'],'RECORDED_FILE_MODE_CHANGED',root/e['path'])

def tree(root):
    """Enumerate only the selected package/new layout, never live data or logs."""
    out=[];nodes=0;total=0
    def visit(fd,prefix,depth=0):
        nonlocal nodes,total
        check(depth<=40,'TREE_DEPTH_LIMIT')
        before=stamp(os.fstat(fd))
        names=sorted(os.listdir(fd))
        for name in names:
            nodes+=1;check(nodes<=30000,'TREE_ENTRY_LIMIT')
            rel=relative(prefix+name);info=os.stat(name,dir_fd=fd,follow_symlinks=False)
            check(not stat.S_ISLNK(info.st_mode),'TREE_SYMLINK',root/rel)
            if stat.S_ISDIR(info.st_mode):
                child=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                try:
                    check(stamp(info)==stamp(os.fstat(child)),'DIRECTORY_CHANGED',root/rel)
                    visit(child,rel+'/',depth+1)
                finally:os.close(child)
            else:
                check(stat.S_ISREG(info.st_mode),'TREE_SPECIAL_FILE',root/rel)
                data,mode=read(root/rel);total+=len(data)
                check(total<=MAX_TOTAL,'TREE_BYTE_LIMIT')
                out.append({'path':rel,'bytes':len(data),'sha256':sha(data),'mode':mode})
        check(stamp(os.fstat(fd))==before,'TREE_CHANGED_DURING_SCAN',root/prefix)
    fd=open_directory(root)
    try:visit(fd,'')
    finally:os.close(fd)
    return sorted(out,key=lambda e:e['path'])

def validate_registry_references(blobs):
    result={}
    for engine,prefix,count in (('healing','h',8),('business','b',10)):
        obj=jload(blobs['ai/'+engine+'/registry.json'])
        check(isinstance(obj,dict) and isinstance(obj.get('prompts'),list),'REGISTRY_SHAPE')
        check(len(obj['prompts'])==count,'REGISTRY_COUNT_CHANGED')
        ids=[]
        for p in obj['prompts']:
            check(isinstance(p,dict) and isinstance(p.get('id'),str) and
                  re.fullmatch(prefix+r'\d{2}_[a-z0-9_]{1,100}',p['id']),'REGISTRY_ID')
            ids.append(p['id'])
        check(len(set(ids))==count,'DUPLICATE_REGISTRY_ID')
        actual={'ai/'+engine+'/prompts/'+i+'.md' for i in ids}
        expected={p for p in blobs if p.startswith('ai/'+engine+'/prompts/')}
        check(actual==expected and all(blobs[p] for p in expected),'REGISTRY_FILE_SET_MISMATCH')
        check(bool(blobs['ai/'+engine+'/system.md']),'SYSTEM_PROMPT_EMPTY')
        result[engine]={'promptCount':count,'exactReferencedFileSetPresent':True}
    # Parse known JSON assets for basic syntax only; do not interpret or publish them.
    for path,data in blobs.items():
        if path.endswith('.json'):jload(data)
    return {'engines':result,'jsonSyntaxChecked':True,'registrySemanticsValidated':False,
            'contentSafetyValidated':False,'clinicalEffectivenessValidated':False}

def input_snapshot(root,report):
    old=root/OLD_REL;proj=old/'project';dist=proj/'dist';evidence={}
    for path,pin in EVIDENCE_PINS.items():
        data,_=read(root/path,8*1024*1024)
        check(sha(data)==pin,'PINNED_EVIDENCE_CHANGED',root/path);evidence[path]=data
    pkg=jload(evidence[OLD_REL+'/server-package-manifest.private.json'])
    package=validate_entries(pkg['files'],PACKAGE_COUNT,PACKAGE_TREE,True)
    check(pkg.get('treeSha256')==PACKAGE_TREE,'PACKAGE_TREE_FIELD_CHANGED')
    check(tree(dist)==package,'ORIGINAL_PACKAGE_CHANGED')
    receipt=jload(evidence[BASE_REL+'/server-email-external-review-v1/result.json'])
    check(receipt.get('status')=='SAVED_PACKAGE_EXTERNAL_REVIEW_PASS_NOT_RELEASE' and
          receipt.get('packageTreeSha256')==PACKAGE_TREE and receipt.get('packageFileCount')==PACKAGE_COUNT,
          'EMAIL_RECEIPT_NOT_ACCEPTED_PACKAGE')
    source_bytes,_=read(old/'candidate-source-manifest.private.json',8*1024*1024)
    source=validate_entries(jload(source_bytes),SOURCE_COUNT,SOURCE_TREE)
    source_map={e['path']:e['sha256'] for e in source}
    check(all(source_map.get(p)==h for p,h in CONSUMER_PINS.items()),'REVIEWED_CONSUMER_CHANGED')
    verify_selected(proj,source)
    evidence[OLD_REL+'/candidate-source-manifest.private.json']=source_bytes
    blobs={};mismatches=[]
    for path,pin in RESOURCE_PINS.items():
        try:
            data,_=read(root/path,1024*1024)
            if sha(data)!=pin['sha256'] or len(data)!=pin['bytes']:
                mismatches.append({'path':path,'state':'CHANGED','expectedSha256':pin['sha256'],
                                   'actualSha256':sha(data),'bytes':len(data)})
            else:blobs[path]=data
        except FileNotFoundError:mismatches.append({'path':path,'state':'MISSING'})
        except PermissionError:mismatches.append({'path':path,'state':'PERMISSION_DENIED'})
    report['resourceMismatches']=mismatches
    check(not mismatches,'RESOURCE_INPUTS_CHANGED')
    report['registryChecks']=validate_registry_references(blobs)
    return evidence,package,source,blobs

def verify_originals(root,snapshot):
    evidence,package,source,blobs=snapshot
    for path,data in evidence.items():check(read(root/path,8*1024*1024)[0]==data,'EVIDENCE_CHANGED',root/path)
    check(tree(root/OLD_REL/'project/dist')==package,'ORIGINAL_PACKAGE_CHANGED')
    verify_selected(root/OLD_REL/'project',source)
    for path,data in blobs.items():check(read(root/path,1024*1024)[0]==data,'RESOURCE_CHANGED_DURING_OPERATION',root/path)
    return {'originalEvidenceUnchanged':True,'originalPackageBytesAndModesUnchanged':True,
            'recordedCandidateSourcesUnchanged':True,'selectedWorkspaceResourcesUnchanged':True}

def tool_discovery():
    """Metadata only. Executable presence is not permission, version or isolation verification."""
    out={}
    for name in TOOLS:
        found=shutil.which(name);row={'foundOnPath':found is not None,'executed':False}
        if found:
            try:
                resolved=Path(found).resolve(strict=True)
                allowed=any(resolved.is_relative_to(p) for p in (Path('/nix/store'),Path('/usr'),Path('/bin'),Path('/opt')))
                row.update(systemLocation=allowed,
                           resolvedPath=str(resolved) if allowed else 'UNREVIEWED_LOCATION_REDACTED',
                           isRegularFile=resolved.is_file())
            except (OSError,RuntimeError):row['resolution']='UNAVAILABLE'
        out[name]=row
    return {'tools':out,'executablesRun':False,'notFoundMeaning':'NOT_ON_CURRENT_PATH;NOT_PROOF_ABSENT',
            'databaseAvailabilityTested':False,'namespaceIsolationTested':False}

class PrivateWriter:
    """Only create a new direct child of the existing evidence directory; never overwrite."""
    def __init__(self,root):
        self.base=root/BASE_REL;self.path=self.base/JOB_NAME;self.fd=None;self.created=False
    def create(self):
        basefd=open_directory(self.base)
        try:
            s=os.fstat(basefd)
            check(s.st_uid==os.geteuid() and not stat.S_IMODE(s.st_mode)&0o022,'EVIDENCE_PARENT_UNSAFE')
            try:os.mkdir(JOB_NAME,0o700,dir_fd=basefd)
            except FileExistsError:raise Stop('EXISTING_LAYOUT_REVIEW_FIRST',self.path)
            self.created=True
            self.fd=os.open(JOB_NAME,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=basefd)
            os.fchmod(self.fd,0o700)
        finally:os.close(basefd)
    def verify_identity(self):
        check(self.fd is not None,'WRITER_NOT_CREATED')
        fd=open_directory(self.path)
        try:
            a=os.fstat(fd);b=os.fstat(self.fd)
            check((a.st_dev,a.st_ino)==(b.st_dev,b.st_ino) and a.st_uid==os.geteuid() and
                  stat.S_IMODE(a.st_mode)==0o700,'OUTPUT_DIRECTORY_CHANGED')
        finally:os.close(fd)
    def put(self,name,data,mode=0o600):
        self.verify_identity();parts=relative(name).split('/');fd=os.dup(self.fd);filefd=None
        try:
            for part in parts[:-1]:
                try:os.mkdir(part,0o700,dir_fd=fd)
                except FileExistsError:pass
                child=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                os.close(fd);fd=child
                s=os.fstat(fd);check(s.st_uid==os.geteuid() and stat.S_IMODE(s.st_mode)==0o700,
                                    'OUTPUT_PARENT_NOT_PRIVATE')
            check(type(mode) is int and 0<=mode<=0o777,'UNSAFE_OUTPUT_MODE')
            filefd=os.open(parts[-1],os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd)
            view=memoryview(data)
            while view:
                n=os.write(filefd,view);check(n>0,'SHORT_WRITE');view=view[n:]
            os.fchmod(filefd,mode);os.fsync(filefd)
            check(os.fstat(filefd).st_nlink==1,'OUTPUT_NOT_INDEPENDENT')
        finally:
            if filefd is not None:os.close(filefd)
            os.close(fd)
        self.verify_identity()
    def close(self):
        if self.fd is not None:os.close(self.fd);self.fd=None

def stage(root,snapshot,writer,report):
    evidence,package,source,blobs=snapshot
    amount=sum(e['bytes'] for e in package)+sum(len(v) for v in blobs.values())
    check(shutil.disk_usage(root/BASE_REL).free>=amount+HEADROOM,'INSUFFICIENT_FREE_SPACE')
    writer.create();report['evidenceDirectory']=str(writer.path)
    report['operationPhase']='COPY_UNCHANGED_PACKAGE_AND_PINNED_RESOURCES'
    expected=[]
    for e in package:
        p=root/OLD_REL/'project/dist'/e['path'];data,mode=read(p)
        check(len(data)==e['bytes'] and sha(data)==e['sha256'] and mode==e['mode'],'PACKAGE_COPY_SOURCE_CHANGED',p)
        dest='dist/'+e['path'];writer.put('run-root/'+dest,data,mode)
        expected.append(dict(e,path=dest));report['filesCopied']+=1
    for path,data in sorted(blobs.items()):
        writer.put('run-root/'+path,data,0o600)
        expected.append({'path':path,'bytes':len(data),'sha256':sha(data),'mode':0o600});report['filesCopied']+=1
    expected.sort(key=lambda e:e['path'])
    run_root=writer.path/'run-root'
    writer.verify_identity()
    check(tree(run_root)==expected,'STAGED_LAYOUT_MISMATCH')
    check(tree(run_root/'dist')==package,'STAGED_PACKAGE_MISMATCH')
    print('PROGRESS=PRIVATE_LAYOUT_COPY_VERIFIED',flush=True)
    report['registryChecks']=validate_registry_references({p:read(run_root/p,1024*1024)[0] for p in blobs})
    for p in ('data','logs','docs','.env','node_modules','scripts'):
        check(not os.path.lexists(run_root/p),'UNEXPECTED_RUNTIME_ROOT',run_root/p)
    check(read(run_root/'prompt-os-kernel/install.sh',1024*1024)[1]==0o600,'INSTALLER_MODE_CHANGED')
    report['operationPhase']='VERIFY_PRESERVATION'
    report['preservation']=verify_originals(root,snapshot)
    writer.verify_identity();check(tree(run_root)==expected,'STAGED_LAYOUT_CHANGED_DURING_VERIFICATION')
    report['preparationTools']=tool_discovery()
    report.update(layout={'directory':str(run_root),'proposedWorkingDirectory':str(run_root),
                         'entrypointRelativePath':'dist/server.mjs','fileCount':len(expected),
                         'treeSha256':sha(canonical(expected)),'packageFiles':len(package),
                         'resourceFiles':len(blobs),'resourceBytes':sum(len(b) for b in blobs.values()),
                         'copiedPackageTreeSha256':PACKAGE_TREE,'directoriesPrivate':True,
                         'resourcesMode':'0600;KERNEL_SCRIPTS_NOT_EXECUTED'},
                  originalPackageRehashed=True,candidateSourceFilesRechecked=len(source),
                  filesCopied=len(expected),registryReferenceSetsPresent=True,
                  resourceScope='EXACT_36_INVENTORIED_FILES;NOT_EXHAUSTIVE_RUNTIME_CLOSURE')
    manifest={'schema':'MMHB_PRIVATE_RUNTIME_LAYOUT_V1','files':expected,'treeSha256':sha(canonical(expected)),
              'originalPackageTreeSha256':PACKAGE_TREE,'resourcePins':RESOURCE_PINS}
    contract={'schema':'MMHB_PRESTART_LAYOUT_CONTRACT_V1','startupAuthorized':False,'deployed':False,
              'releaseDecision':'NO_GO','scope':'PRIVATE_PRESTART_COPY_NOT_RELEASE_ARTIFACT',
              'proposedWorkingDirectory':str(run_root),'entrypointRelativePath':'dist/server.mjs',
              'copiedResourcesAreContentApproved':False,'clinicalContentApproved':False,
              'liveDataAndSecretsCopied':False,'selfHealScriptsIncluded':False,
              'kernelScriptsExecuted':False,'kernelFilePresenceProvesGovernance':False,
              'requiredBeforeApplicationExecution':[
                  'OS_PROCESS_NETWORK_AND_FILESYSTEM_ISOLATION_OR_EQUIVALENT_VERIFIED_BOUNDARY',
                  'DISPOSABLE_POSTGRES_DATABASE_NO_PRODUCTION_URL',
                  'CONTROLLED_OIDC_DISCOVERY_AND_OUTBOUND_NETWORK_POLICY',
                  'ISOLATED_FRESH_LOGS_AND_USER_STATE',
                  'BLOCK_PORT_RECLAIM_SIGNALS_TO_UNRELATED_PROCESSES',
                  'KEEP_MAINTENANCE_DISABLED_AND_RESTRICT_ADMIN_CHILD_PROCESS_ROUTES',
                  'REVIEW_OPTIONAL_EXTERNALS_AND_OTHER_DYNAMIC_RESOURCE_READS',
                  'VERIFY_LISTENING_AND_DATABASE_READINESS_SEPARATELY'],
              'knownMissingMaintenancePaths':['scripts/heal-self.mjs','scripts/heal-360.mjs'],
              'omittedResourcesAndOtherSourceDiagnostics':'NOT_AUTOMATICALLY_ADDED_OR_APPROVED'}
    writer.put('layout-manifest.private.json',json.dumps(manifest,indent=2).encode()+b'\n')
    writer.put('startup-contract.json',json.dumps(contract,indent=2).encode()+b'\n')
    report['status']='PRIVATE_RUNTIME_LAYOUT_STAGED_NOT_STARTUP_APPROVAL'
    report['operationPhase']='COMPLETE'

def new_report():
    return {'commandId':'MMHB_STAGE_RUNTIME_LAYOUT','status':'STOPPED','releaseDecision':'NO_GO',
            'applicationSourceWritesRequested':0,'originalPackageWritesRequested':0,'filesCopied':0,
            'nodeExecuted':False,'applicationCodeExecuted':False,'testsRun':False,
            'installRun':False,'buildRun':False,'serverStarted':False,'databaseAccessRequested':False,
            'deployed':False,'liveUserStateDirectoriesOpenedOrCopied':False,'logsOpenedOrCopied':False,
            'environmentSecretValuesRead':False,'rawContentsPrinted':False,'startupAuthorized':False,
            'runtimeResourceClosureVerified':False,'fullWorkspaceIntegrityVerified':False,
            'operationPhase':'VERIFY_PINNED_INPUTS','preservation':{},
            'nextAction':'RETURN_RESULT_ONLY;PRESERVE_LAYOUT;DO_NOT_START_REBUILD_OR_DEPLOY'}

def execute(root=ROOT):
    report=new_report();writer=PrivateWriter(root);snapshot=None
    try:
        # Existing output stops immediately without deletion or an expensive repeated copy.
        check(not os.path.lexists(writer.path),'EXISTING_LAYOUT_REVIEW_FIRST',writer.path)
        snapshot=input_snapshot(root,report)
        print('PROGRESS=PINNED_RUNTIME_INPUTS_VERIFIED',flush=True)
        stage(root,snapshot,writer,report)
    except Exception as exc:
        report.update(status='STOPPED',reason=exc.code if isinstance(exc,Stop) else 'RUNTIME_LAYOUT_OPERATION_FAILED',
                      errorType=type(exc).__name__,failedGate=report['operationPhase'],partialLayoutPreserved=writer.created)
        path=getattr(exc,'path',None) or getattr(exc,'checked_path',None)
        if path is not None:report['checkedPath']=safe_label(path,root)
        if snapshot is not None:
            try:report['preservation']=verify_originals(root,snapshot)
            except Exception as secondary:
                report['preservation']['verificationCompleted']=False
                report['preservation']['errorType']=type(secondary).__name__
        if writer.created:report['evidenceDirectory']=str(writer.path)
    finally:
        if writer.created and writer.fd is not None:
            try:writer.put('result.json',json.dumps(report,indent=2).encode()+b'\n')
            except Exception as exc:
                report.update(status='STOPPED',reason='RESULT_SAVE_FAILED',resultSaveErrorType=type(exc).__name__)
        writer.close()
    return report

def main():
    os.umask(0o077)
    previous=signal.getsignal(signal.SIGALRM)
    def expired(sig,frame):raise Stop('OPERATION_TIME_LIMIT')
    signal.signal(signal.SIGALRM,expired);signal.alarm(240)
    try:
        check(Path.cwd()==ROOT,'WRONG_WORKSPACE');r=execute()
    except Exception as exc:
        r=new_report();r.update(reason=exc.code if isinstance(exc,Stop) else 'PREPARATION_FAILED',errorType=type(exc).__name__)
    finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('RESULT='+json.dumps(r,separators=(',',':')))
    return 0 if r['status']=='PRIVATE_RUNTIME_LAYOUT_STAGED_NOT_STARTUP_APPROVAL' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_STAGE_LAYOUT_PY
)
