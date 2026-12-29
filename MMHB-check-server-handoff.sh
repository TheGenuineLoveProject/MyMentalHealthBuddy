#!/usr/bin/env bash
# Inspect retained build evidence and server build inputs; no installation or execution of project code.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_SERVER_HANDOFF_PY'
"""Read-only retained frontend verification and server packaging handoff. No project code runs."""
import hashlib, json, os, re, signal, stat, time, tomllib
from pathlib import Path, PurePosixPath

ROOT = Path('/home/runner/workspace')
JOB = '.git/mmhb-review-evidence/recovery-20261019-v1'
FRONT = JOB + '/frontend-evidence'
# BASELINE is filled from the returned receipt and the previously uploaded source archive.
BASELINE = {'head': '1bb84758325c07db62df23712482bbb83262c62c', 'branch': 'mmhb/deploy-ed35be885b6d', 'savedHashes': {'receipt.json': 'd4e5151f7000946453a865e916c65fb5e2e0da8afaf52f70f40c377e1cd8d64d', 'source-manifest.private.json': 'ab0e564cab3f616c8951a623d173eea6a3134b5a3273989260e08289b85b6120', 'artifact-manifest.private.json': 'f8a638f644fdb8f0f3ac841939e8552dfd045076aaa1b05e2c08610286c6155f', 'node-version.private.log': '3ebea09fcbed81499165f8bb4d650d8307e4a759136e5411b9a726504b8fc2ac', 'dependency-contract.private.log': '345e4f058cc9e398693695dd7433fcc1240c63eab6672bffdfd40373c194e5b2', 'braces-regression.private.tap': '293d22375d450477792f2824b2982209a9abdffa6fcb5fc2eb879e07feec31f3', 'frontend-build.private.log': '66f939567e9ed8d79606d36018012d31be87a3a04411f16b1b2e9b6786682c05'}, 'archiveSha': '57732a54a1251da68ef158a06c690adc4fe0235b211d523acd9304ce047ec3c5', 'treeSha': '730ea0d05599611dabddbadaa2dbb4e3c65f016212426f74b01f343936f36909', 'artifactCount': 566, 'sourceCount': 1691, 'installReceiptSha': '56fea404c37ca7ef5f4a2da89762a7a93f1d7169db3836d6f9ec3eafb45d007d', 'dependencyName': 'mmhb-npm-vendor-20261016-g3mv9c5u', 'serverPins': {'scripts/build-server.mjs': '9e046524ba1e77b5202c0bbe895b8a6a430e38b5188b1a2f2613525a183c4816', 'server/app.mjs': '62bb32c90a848cd3d26cb08c8794b11a3544781a23ff5eed030a38b08d84eb6a', 'server/startupReadiness.mjs': '22747454dfdbd1e04e1f82c6e6ae046206d2ef16e0a40c8ea26fec33403e60f3', 'server/db/ensureSchema.mjs': 'f8db060b03d1b85c632cc8a183d9843fe05701a73fdcd9e3a2c752fdafacf451', 'server/db/schema.canonical.sql': None, 'shared/schema.mjs': 'bcd740ef7e5ffcb76d41c375ad8018a1d620c9854a995e86cd3ee2236607efa9'}, 'replitSections': {'run': '222885ed3f62af8a31866a63fba0dc49a7edb6fba48869605308ec57e23b13a6', 'modules': '32ccf9f0555ed37d651c8b90e659304ddfa47a8f5b847cb7a1e7b9788b5332bb', 'nix': '46330128ec73aa5372befc6a0a5885c233abfb84d32114140fb1abe9bc2195d1', 'deployment': '8253196e683618f9a842c3c77561bc8b449143fbdc5c89d22ad6f6ffee18531d', 'ports': 'b7fb96cbcd1075e78cdfe9d302aa5853792c548cffc6dde45ac594757e6bf735', 'agent': 'e82eb01f469743f5995f56578b11dbd10a1dd13ae5145acbde265d7bc520a2dc', 'workflows': '35d82c4670e75c0f68efed5cd7ae1e052b37b140fabbbecaeee2caea6e390b86', 'postMerge': 'ef3bc8852334a872ff1d54a7ce5e9af74949422c868c955caa01e1ee5386ceb3'}, 'buildHash': '08ef2df93fae2c38ef881af1177ba42fce2ceccf2046301ec30ecfac1e0d4712', 'runHash': '6dbcb6dcb7766bcb0c358fd5a66c461d4b063bd5acea204b7a37cc959789afec'}

class Stop(Exception): pass

def sha(raw): return hashlib.sha256(raw).hexdigest()
def canonical(value): return json.dumps(value,sort_keys=True,separators=(',',':')).encode()
def require(test, code):
    if not test: raise Stop(code)
def signature(info):
    return tuple(getattr(info,k) for k in ('st_dev','st_ino','st_size','st_mtime_ns','st_ctime_ns'))
def parts(relative):
    p=PurePosixPath(relative)
    require(isinstance(relative,str) and relative and not p.is_absolute() and '\\' not in relative
            and all(x not in ('','.','..') for x in relative.split('/')),'UNSAFE_RELATIVE_PATH')
    return relative.split('/')

class Reader:
    """Open descendants using directory descriptors; never follow a path-component symlink."""
    def __init__(self,root):
        self.fd=os.open(root,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        self.bytes_read=0
    def close(self): os.close(self.fd)
    def directory(self,relative):
        fd=os.dup(self.fd)
        try:
            for name in parts(relative):
                new=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                os.close(fd);fd=new
            return fd
        except BaseException:
            os.close(fd);raise
    def get(self,relative,contents=False,optional=False):
        names=parts(relative);fd=os.dup(self.fd)
        try:
            for name in names[:-1]:
                new=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                os.close(fd);fd=new
            item=os.open(names[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
            with os.fdopen(item,'rb') as stream:
                before=os.fstat(stream.fileno())
                limit=8*1024*1024 if contents else 1024*1024*1024
                require(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE_REQUIRES_REVIEW')
                digest=hashlib.sha256();chunks=[];size=0
                while True:
                    block=stream.read(1024*1024)
                    if not block:break
                    size+=len(block);self.bytes_read+=len(block)
                    require(size<=limit and self.bytes_read<=8*1024**3,'READ_LIMIT')
                    digest.update(block)
                    if contents:chunks.append(block)
                require(signature(before)==signature(os.fstat(stream.fileno())) and size==before.st_size,'FILE_CHANGED_DURING_READ')
                meta={'state':'REGULAR_FILE','bytes':size,'sha256':digest.hexdigest()}
                return meta,b''.join(chunks) if contents else None
        except FileNotFoundError:
            if optional:return {'state':'ABSENT'},None
            raise
        finally:os.close(fd)
    def names(self,relative):
        found=[];directories=0;entries=0
        def walk(fd,prefix,depth):
            nonlocal directories,entries
            directories+=1
            require(depth<=32 and directories<=5000,'ARTIFACT_DIRECTORY_LIMIT')
            before=signature(os.fstat(fd));names=[]
            with os.scandir(fd) as it:
                for e in it:
                    entries+=1;require(entries<=30000,'ARTIFACT_ENTRY_LIMIT');names.append(e.name)
            for name in sorted(names):
                child=prefix+'/'+name if prefix else name;parts(child)
                info=os.stat(name,dir_fd=fd,follow_symlinks=False)
                require(not stat.S_ISLNK(info.st_mode),'ARTIFACT_SYMLINK_REQUIRES_REVIEW')
                if stat.S_ISDIR(info.st_mode):
                    sub=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                    try:
                        require(signature(info)==signature(os.fstat(sub)),'ARTIFACT_DIRECTORY_CHANGED')
                        walk(sub,child,depth+1)
                    finally:os.close(sub)
                else:
                    require(stat.S_ISREG(info.st_mode),'ARTIFACT_SPECIAL_FILE_REQUIRES_REVIEW');found.append(child)
            require(before==signature(os.fstat(fd)),'ARTIFACT_DIRECTORY_CHANGED')
        fd=self.directory(relative)
        try:walk(fd,'',0)
        finally:os.close(fd)
        return sorted(found)

def inspect(root,baseline):
    result={'commandId':'MMHB_FRONTEND_TO_SERVER_HANDOFF','status':'STOPPED','releaseDecision':'NO_GO',
            'sourceWrites':0,'installRun':False,'testsRun':False,'buildRun':False,'serverStarted':False,
            'databaseAccessRequested':False,'deployed':False,'rawContentsPrinted':False,
            'fullWorkspaceIntegrityVerified':False,'fullDependencyTreeIntegrityVerified':False,
            'nextAction':'REVIEW_SERVER_PACKAGING_INPUTS;DO_NOT_REINSTALL_REBUILD_FRONTEND_OR_DEPLOY'}
    reader=None;phase='RETAINED_RECEIPTS';watched={}
    def get(path,contents=False,optional=False):
        result['checkedPath']=path
        meta,data=reader.get(path,contents,optional)
        watched[path]=meta
        return meta,data
    def pinned(path,expected,contents=False):
        meta,data=get(path,contents)
        require(meta['sha256']==expected,'RETAINED_FILE_HASH_MISMATCH')
        return data
    try:
        reader=Reader(root)
        _,raw=get(JOB+'/result.json',True);receipt=json.loads(raw)
        require(receipt.get('status')=='RECOVERY_AND_FRONTEND_BUILD_PASS_NOT_RELEASE'
                and receipt.get('source',{}).get('head')==baseline['head']
                and receipt.get('source',{}).get('branch')==baseline['branch']
                and receipt.get('installExitCode')==0 and receipt.get('buildExitCode')==0
                and receipt.get('dependencyPatchContractExitCode')==0
                and receipt.get('patchTestSummary')=={'tests':6,'pass':6,'fail':0,'cancelled':0,'skipped':0,'todo':0},'SAVED_RECOVERY_RECEIPT_NOT_EXPECTED_PASS')
        for name,digest in baseline['savedHashes'].items():pinned(FRONT+'/'+name,digest)
        frontend=json.loads(pinned(FRONT+'/receipt.json',baseline['savedHashes']['receipt.json'],True))
        require(frontend.get('status')=='ISOLATED_FRONTEND_BUILD_PASS_NOT_RELEASE','FRONTEND_RECEIPT_NOT_PASS')
        install=JOB+'/'+baseline['dependencyName']
        installed=json.loads(pinned(install+'/receipt.json',baseline['installReceiptSha'],True))
        require(installed.get('status')=='ISOLATED_ORIGINAL_LOCK_WITH_VENDOR_PASS' and installed.get('installExitCode')==0,'INSTALL_RECEIPT_NOT_PASS')
        pinned(FRONT+'/selected-source.private.zip',baseline['archiveSha'])
        source=json.loads(pinned(FRONT+'/source-manifest.private.json',baseline['savedHashes']['source-manifest.private.json'],True))
        require(len(source.get('files',[]))==baseline['sourceCount'],'SOURCE_COUNT_MISMATCH')
        phase='RETAINED_ARTIFACT_BYTES'
        manifest=json.loads(pinned(FRONT+'/artifact-manifest.private.json',baseline['savedHashes']['artifact-manifest.private.json'],True))
        expected=manifest.get('files');require(isinstance(expected,list) and len(expected)==baseline['artifactCount'],'ARTIFACT_MANIFEST_COUNT')
        names=[]
        for entry in expected:
            parts(entry['path']);require(type(entry.get('bytes')) is int and entry['bytes']>=0 and re.fullmatch(r'[0-9a-f]{64}',entry.get('sha256','')),'ARTIFACT_MANIFEST_ENTRY')
            names.append(entry['path'])
        require(len(set(names))==len(names) and expected==sorted(expected,key=lambda e:e['path']),'ARTIFACT_MANIFEST_ORDER_OR_DUPLICATE')
        require(sha(canonical(expected))==baseline['treeSha'] and manifest.get('treeSha256')==baseline['treeSha'],'ARTIFACT_TREE_IDENTITY')
        output=FRONT+'/artifact-project/client/dist'
        require(reader.names(output)==sorted(names),'ARTIFACT_PATH_SET_CHANGED')
        for entry in expected:
            meta,_=get(output+'/'+entry['path'])
            require(meta['sha256']==entry['sha256'] and meta['bytes']==entry['bytes'],'RETAINED_ARTIFACT_BYTES_CHANGED')
        result['retainedFrontend']={'verified':False,'initialChecksPassed':True,'artifactFileCount':len(expected),'artifactTreeSha256':baseline['treeSha'],
            'sourceArchiveHashMatches':True,'sourceManifestFileCount':baseline['sourceCount']}
        phase='SERVER_BUILD_INPUTS'
        controls={}
        for name,expected_sha in baseline['serverPins'].items():
            meta,_=get(name,optional=True)
            controls[name]={**meta,'matchesArchivedReference':(meta.get('sha256')==expected_sha if expected_sha else None)}
        result['serverInputs']=controls
        result['serverInputsOrigin']='CURRENT_WORKING_FILES_BY_HASH;LIVE_GIT_NOT_QUERIED'
        _,raw=get(install+'/project/package-lock.json',True);lock=json.loads(raw)
        require(sha(raw)=='8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254','PASSED_INSTALL_LOCK_CHANGED')
        packages={}
        for name in ('bcrypt','node-gyp-build','speakeasy','base32.js','qrcode'):
            rel='node_modules/'+name;meta,raw=get(install+'/project/'+rel+'/package.json',True,True)
            version=None;matches=False
            if raw is not None:
                pkg=json.loads(raw);v=pkg.get('version');version=v if isinstance(v,str) and re.fullmatch(r'[0-9A-Za-z.+-]{1,80}',v) else 'NOT_PRINTED'
                matches=pkg.get('name')==name and v==lock.get('packages',{}).get(rel,{}).get('version')
            packages[name]={'state':meta['state'],'version':version,'nameAndVersionMatchLock':matches}
        result['runtimePackageMetadata']=packages
        result['runtimePackageClosureAndNativeLoadingVerified']=False
        phase='DEPLOYMENT_CONFIG_CAPTURE'
        meta,raw=get('.replit',True);cfg=tomllib.loads(raw.decode());deploy=cfg.get('deployment',{})
        require(isinstance(deploy,dict),'DEPLOYMENT_CONFIG_SHAPE')
        ports=cfg.get('ports',[]);require(isinstance(ports,list),'PORT_CONFIG_SHAPE')
        safe_ports=[]
        for p in ports:
            require(isinstance(p,dict),'PORT_CONFIG_SHAPE')
            safe_ports.append({k:v for k,v in p.items() if (k in ('localPort','externalPort') and type(v) is int)
                               or (k=='exposeLocalhost' and type(v) is bool)})
        result['deploymentConfiguration']={'sha256':meta['sha256'],
            'buildCommandMatchesArchived':sha(canonical(deploy.get('build')))==baseline['buildHash'],
            'runCommandMatchesArchived':sha(canonical(deploy.get('run')))==baseline['runHash'],
            'knownSectionsChanged':[k for k,v in baseline['replitSections'].items() if k not in cfg or sha(canonical(cfg[k]))!=v],
            'unreviewedAdditionalSectionCount':len(set(cfg)-set(baseline['replitSections'])),'ports':safe_ports,
            'commandsExecuted':False,'settingsApproved':False}
        phase='STABILITY_RECHECK'
        for path,meta in watched.items():
            result['checkedPath']=path
            require(reader.get(path,optional=meta['state']=='ABSENT')[0]==meta,'CHECKED_INPUT_CHANGED')
        require(reader.names(output)==sorted(names),'ARTIFACT_PATH_SET_CHANGED')
        result['checkedFilesStable']=True
        result['retainedFrontend']['verified']=True
        result['status']='RETAINED_FRONTEND_VERIFIED_SERVER_INPUTS_CAPTURED'
        result.pop('checkedPath',None)
    except Exception as exc:
        result['failedGate']=phase
        result['reason']=str(exc) if isinstance(exc,Stop) else 'INSPECTION_FAILED'
        result['errorType']=type(exc).__name__
        if 'checkedPath' in result and ('/artifact-project/' in result['checkedPath']):
            result['checkedPath']='ARTIFACT_PATH_SHA256_'+sha(result['checkedPath'].encode())[:16]
    finally:
        if reader is not None:reader.close()
    return result

def main():
    def timeout(signum,frame):raise Stop('READ_ONLY_HANDOFF_TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout);signal.alarm(120)
    try:
        if Path.cwd()!=ROOT:raise Stop('WRONG_WORKSPACE')
        result=inspect(ROOT,BASELINE)
    except Exception as exc:
        result={'commandId':'MMHB_FRONTEND_TO_SERVER_HANDOFF','status':'STOPPED','releaseDecision':'NO_GO',
                'reason':str(exc) if isinstance(exc,Stop) else 'INSPECTION_FAILED','errorType':type(exc).__name__}
    finally:signal.alarm(0)
    print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='RETAINED_FRONTEND_VERIFIED_SERVER_INPUTS_CAPTURED' else 2

if __name__=='__main__':raise SystemExit(main())
MMHB_SERVER_HANDOFF_PY
)
