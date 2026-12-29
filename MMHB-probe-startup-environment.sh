#!/usr/bin/env bash
# Environment capability and fresh disposable database probe. Never starts MMHB.
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_STARTUP_ENVIRONMENT_PY'
"""Qualify native namespace capability and, conditionally, a disposable PostgreSQL.
Never execute MMHB, modify its layout, query production DBs, or start Docker containers.
"""
import hashlib, http.client, json, os, re, resource, shutil, signal, socket, stat
import subprocess, sys, time
from pathlib import Path

ROOT=Path('/home/runner/workspace')
BASE_REL='.git/mmhb-review-evidence'
LAYOUT_REL=BASE_REL+'/runtime-resource-layout-v1'
JOB_NAME='startup-environment-probe-v1'
LAYOUT_TREE='2b5680fb6aefca60e5de8a12f7b5d236890df68e7d4e350626029cfc7e40e23d'
PINS={'result.json':'0fd991f1dd272db355d9981877276e1fc7b6b07aec6844c8458c20da4938b233',
      'layout-manifest.private.json':'da6ab1b43915f293dc7e3717cf4077cf48d6337f51918b421c3500da5459568d',
      'startup-contract.json':'8279be37974244537a3c2afea212e1ceef32bd3d9ad5e0a52a2068e51d8f8566'}
MAX_FILE=64*1024*1024
MAX_TOTAL=512*1024*1024
NS_NAMES=('user','mnt','pid','net','ipc','uts')
# WORKER_SOURCE is inserted from the separately syntax-checked worker by the release builder.
WORKER_SOURCE = '"""Harmless namespace/PostgreSQL probe. Never imports or starts MMHB."""\nimport hashlib, json, os, re, signal, socket, stat, subprocess, sys, tempfile, time\nfrom pathlib import Path\n\nclass Stop(Exception): pass\n\ndef need(ok, code):\n    if not ok: raise Stop(code)\n\ndef write_new(path, data):\n    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)\n    with os.fdopen(fd,\'wb\') as f:\n        f.write(data);f.flush();os.fsync(f.fileno())\n\ndef ns_ids():\n    return {k:os.readlink(\'/proc/self/ns/\'+k) for k in (\'user\',\'mnt\',\'pid\',\'net\',\'ipc\',\'uts\')}\n\ndef capture(args, env, log, seconds):\n    fd=os.open(log,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)\n    with os.fdopen(fd,\'wb\') as out:\n        p=subprocess.run(args,env=env,cwd=env[\'HOME\'],stdin=subprocess.DEVNULL,\n                         stdout=out,stderr=subprocess.STDOUT,timeout=seconds)\n    raw=Path(log).read_bytes()\n    need(len(raw)<=1024*1024,\'PROBE_LOG_SIZE_LIMIT\')\n    return p.returncode,raw\n\ndef main():\n    os.umask(0o077)\n    r={\'status\':\'STOPPED\',\'namespaceChecksPassed\':False,\'postgresInitialized\':False,\n       \'postgresStarted\':False,\'postgresStopped\':False,\'queryPassed\':False,\n       \'transactionRolledBack\':False,\'applicationStarted\':False,\'applicationSchemaExecuted\':False,\n       \'tcpListeningRequested\':False,\'productionCredentialsUsed\':False,\n       \'filesystemConfinementVerified\':False,\'phase\':\'VERIFY_NAMESPACE_IDENTITIES\'}\n    pg=None;pglog=None\n    try:\n        cfg=json.loads(Path(sys.argv[1]).read_bytes())\n        r[\'namespaceDifferences\']={k:v!=cfg[\'parentNamespaces\'][k] for k,v in ns_ids().items()}\n        need(all(r[\'namespaceDifferences\'].values()),\'NAMESPACE_IDENTITY_NOT_DISTINCT\')\n        need(os.getpid()==1 and os.readlink(\'/proc/1/ns/pid\')==os.readlink(\'/proc/self/ns/pid\'),\n             \'PRIVATE_PID_NAMESPACE_NOT_VERIFIED\')\n        need(os.geteuid()==cfg[\'uid\'] and os.getegid()==cfg[\'gid\'] and os.geteuid()!=0,\n             \'NONROOT_IDENTITY_MAPPING_REQUIRED\')\n        visible={n for n in os.listdir(\'/proc\') if n.isdecimal()}\n        need(visible=={\'1\'},\'PRIVATE_PROC_VIEW_NOT_EMPTY\')\n        interfaces=sorted(name for _,name in socket.if_nameindex())\n        need(interfaces==[\'lo\'],\'UNEXPECTED_NETWORK_INTERFACE\')\n        routes=Path(\'/proc/net/route\').read_text().splitlines()\n        need(not any(line.strip() for line in routes[1:]),\'UNEXPECTED_IPV4_ROUTE\')\n        r.update(namespaceChecksPassed=True,privateProcVerified=True,onlyLoopbackInterface=True,\n                 ipv4RoutesAbsent=True,networkProbeSends=0)\n        if not cfg[\'databaseAllowed\']:\n            r[\'reason\']=\'POSTGRES_TOOLS_NOT_QUALIFIED\'\n            return r\n        r[\'phase\']=\'CREATE_FRESH_DISPOSABLE_CLUSTER\'\n        # This private tree is new. Never reuse a data directory or any connection URL.\n        temp=Path(tempfile.mkdtemp(prefix=\'mmhb-db-probe-\',dir=\'/tmp\'))\n        os.chmod(temp,0o700);(temp/\'socket\').mkdir(mode=0o700);(temp/\'home\').mkdir(mode=0o700)\n        r[\'temporaryDatabaseDirectory\']=str(temp)\n        data=temp/\'data\';sock=temp/\'socket\';port=\'55439\'\n        password=os.urandom(32).hex()\n        write_new(temp/\'bootstrap-password\',password.encode()+b\'\\n\')\n        write_new(temp/\'pgpass\',(\'*:\'+port+\':postgres:mmhb_probe:\'+password+\'\\n\').encode())\n        password=None\n        env={\'PATH\':cfg[\'systemPath\'],\'HOME\':str(temp/\'home\'),\'TMPDIR\':str(temp),\n             \'LANG\':\'C\',\'LC_ALL\':\'C\',\'TZ\':\'UTC\',\'PGCONNECT_TIMEOUT\':\'2\',\n             \'PGPASSFILE\':str(temp/\'pgpass\')}\n        code,_=capture([cfg[\'tools\'][\'initdb\'],\'-D\',str(data),\'--no-locale\',\'--encoding=UTF8\',\n                        \'--username=mmhb_probe\',\'--auth-local=scram-sha-256\',\'--auth-host=reject\',\n                        \'--pwfile=\'+str(temp/\'bootstrap-password\'),\'--no-instructions\',\'--no-clean\'],\n                       env,temp/\'initdb.private.log\',60)\n        r[\'initdbExitCode\']=code;need(code==0,\'DISPOSABLE_INITDB_FAILED\')\n        r[\'postgresInitialized\']=True;r[\'phase\']=\'START_SOCKET_ONLY_DISPOSABLE_POSTGRES\'\n        args=[cfg[\'tools\'][\'postgres\'],\'-D\',str(data),\'-p\',port,\n              \'-c\',\'listen_addresses=\',\'-c\',\'unix_socket_directories=\'+str(sock),\n              \'-c\',\'unix_socket_permissions=0700\',\'-c\',\'ssl=off\',\'-c\',\'max_connections=10\',\n              \'-c\',\'shared_buffers=16MB\',\'-c\',\'dynamic_shared_memory_type=mmap\',\n              \'-c\',\'logging_collector=off\',\'-c\',\'shared_preload_libraries=\',\n              \'-c\',\'session_preload_libraries=\',\'-c\',\'local_preload_libraries=\']\n        fd=os.open(temp/\'postgres.private.log\',os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)\n        pglog=os.fdopen(fd,\'wb\')\n        pg=subprocess.Popen(args,cwd=temp,env=env,stdin=subprocess.DEVNULL,\n                            stdout=pglog,stderr=subprocess.STDOUT)\n        r[\'postgresStarted\']=True\n        base=[cfg[\'tools\'][\'psql\'],\'-X\',\'-qAt\',\'-w\',\'-h\',str(sock),\'-p\',port,\n              \'-U\',\'mmhb_probe\',\'-d\',\'postgres\',\'-v\',\'ON_ERROR_STOP=1\']\n        query="""SELECT json_build_object(\'data\',current_setting(\'data_directory\'),\n            \'socket\',current_setting(\'unix_socket_directories\'),\n            \'listen\',current_setting(\'listen_addresses\'),\'user\',current_user,\n            \'database\',current_database(),\'version\',current_setting(\'server_version\'),\n            \'unix\',inet_server_addr() IS NULL,\'hba\',current_setting(\'hba_file\'));"""\n        identity=None;deadline=time.monotonic()+25;attempt=0\n        r[\'phase\']=\'VERIFY_DISPOSABLE_DATABASE_IDENTITY\'\n        while time.monotonic()<deadline:\n            need(pg.poll() is None,\'DISPOSABLE_POSTGRES_EXITED\')\n            attempt+=1\n            code,raw=capture(base+[\'-c\',query],env,temp/(\'connection-%02d.private.log\'%attempt),4)\n            if code==0:\n                identity=json.loads(raw);break\n            time.sleep(0.25)\n        need(identity is not None,\'DISPOSABLE_DATABASE_NOT_READY\')\n        need(identity[\'data\']==str(data) and identity[\'socket\']==str(sock) and\n             identity[\'listen\']==\'\' and identity[\'user\']==\'mmhb_probe\' and identity[\'database\']==\'postgres\'\n             and identity[\'unix\'] is True and identity[\'version\'].split()[0]==cfg[\'postgresVersion\'] and\n             identity[\'hba\']==str(data/\'pg_hba.conf\'),\'DISPOSABLE_DATABASE_IDENTITY_MISMATCH\')\n        r.update(queryPassed=True,postgresVersion=identity[\'version\'].split()[0],\n                 unixSocketOnlyVerified=True,freshClusterIdentityVerified=True)\n        r[\'phase\']=\'SYNTHETIC_TRANSACTION\'\n        sql="BEGIN; CREATE TEMP TABLE mmhb_environment_probe (v integer); INSERT INTO mmhb_environment_probe VALUES (20),(22); SELECT \'MMHB_DB_OK:\' || SUM(v)::text FROM mmhb_environment_probe; ROLLBACK;"\n        code,raw=capture(base+[\'-c\',sql],env,temp/\'transaction.private.log\',8)\n        need(code==0 and raw.strip()==b\'MMHB_DB_OK:42\',\'SYNTHETIC_TRANSACTION_FAILED\')\n        r[\'transactionRolledBack\']=True\n        r[\'phase\']=\'COMPLETE\'\n        r[\'status\']=\'NAMESPACE_AND_DISPOSABLE_DB_PROBE_PASS\'\n    except Exception as exc:\n        r[\'reason\']=str(exc) if isinstance(exc,Stop) else \'NAMESPACE_DB_PROBE_FAILED\'\n        r[\'errorType\']=type(exc).__name__\n    finally:\n        if pg is not None:\n            try:\n                if pg.poll() is None:pg.send_signal(signal.SIGINT)\n                code=pg.wait(timeout=12)\n                r.update(postgresStopped=True,postgresStopExitCode=code)\n                if code!=0:\n                    r.update(status=\'STOPPED\',reason=\'DISPOSABLE_DATABASE_STOP_NOT_CLEAN\')\n            except Exception:\n                if pg.poll() is None:pg.kill()\n                try:pg.wait(timeout=5);r[\'postgresStopped\']=True\n                except Exception:r[\'postgresStopped\']=False\n                r.update(status=\'STOPPED\',reason=\'DISPOSABLE_DATABASE_REQUIRED_FORCED_CLEANUP\')\n        if pglog is not None:pglog.close()\n    return r\n\nif __name__==\'__main__\':\n    result=main();print(\'PROBE_RESULT=\'+json.dumps(result,separators=(\',\',\':\')),flush=True)\n    raise SystemExit(0 if result[\'status\']==\'NAMESPACE_AND_DISPOSABLE_DB_PROBE_PASS\' else 2)\n'

class Stop(Exception):
    def __init__(self,code,path=None):
        super().__init__(code);self.code=code;self.path=path

def need(ok, code, path=None):
    if not ok: raise Stop(code,path)

def sha(raw):return hashlib.sha256(raw).hexdigest()
def canonical(obj):return json.dumps(obj,sort_keys=True,separators=(',',':')).encode()
def stamp(s):return tuple(getattr(s,k) for k in ('st_dev','st_ino','st_size','st_mode','st_mtime_ns','st_ctime_ns'))

def directory(path):
    path=Path(path);need(path.is_absolute(),'ABSOLUTE_PATH_REQUIRED')
    fd=os.open(path.anchor,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            need(part not in ('.','..'),'UNSAFE_PATH')
            child=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd);fd=child
        return fd
    except BaseException:
        os.close(fd);raise

def read(path,limit=MAX_FILE):
    path=Path(path);parent=directory(path.parent);fd=None
    try:
        fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent)
        before=os.fstat(fd)
        need(stat.S_ISREG(before.st_mode) and before.st_size<=limit,'FILE_TYPE_OR_SIZE',str(path))
        data=[];n=0
        while True:
            block=os.read(fd,min(65536,limit+1-n))
            if not block:break
            n+=len(block);need(n<=limit,'FILE_SIZE_LIMIT',str(path));data.append(block)
        need(stamp(before)==stamp(os.fstat(fd))==stamp(os.stat(path.name,dir_fd=parent,follow_symlinks=False)),
             'FILE_CHANGED_DURING_READ',str(path))
        return b''.join(data),before
    finally:
        if fd is not None:os.close(fd)
        os.close(parent)

def jload(raw):
    def unique(pairs):
        d={}
        for k,v in pairs:
            need(k not in d,'DUPLICATE_JSON_KEY');d[k]=v
        return d
    def invalid(_):raise Stop('NONFINITE_JSON_VALUE')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)

def relative(p):
    need(isinstance(p,str) and p and not p.startswith('/') and '\\' not in p and
         all(s not in ('','.','..') for s in p.split('/')) and
         not any(ord(c)<32 or ord(c)==127 for c in p),'UNSAFE_MANIFEST_PATH')
    return p

def layout_snapshot(root):
    """Only enter directories named by the hash-pinned layout; never enter an unexpected tree."""
    job=root/LAYOUT_REL;raw={}
    fd=directory(job)
    try:
        info=os.fstat(fd)
        need(info.st_uid==os.geteuid() and stat.S_IMODE(info.st_mode)==0o700,'LAYOUT_JOB_NOT_PRIVATE')
    finally:os.close(fd)
    for name,pin in PINS.items():
        data,info=read(job/name,2*1024*1024)
        need(info.st_uid==os.geteuid() and info.st_nlink==1 and stat.S_IMODE(info.st_mode)==0o600,
             'SAVED_LAYOUT_CONTROL_PERMISSIONS',name)
        need(sha(data)==pin,'SAVED_LAYOUT_EVIDENCE_CHANGED',name);raw[name]=data
    receipt=jload(raw['result.json']);lm=jload(raw['layout-manifest.private.json']);contract=jload(raw['startup-contract.json'])
    need(receipt.get('status')=='PRIVATE_RUNTIME_LAYOUT_STAGED_NOT_STARTUP_APPROVAL' and
         receipt.get('startupAuthorized') is False and receipt.get('releaseDecision')=='NO_GO',
         'SAVED_LAYOUT_RECEIPT_NOT_EXPECTED')
    need(contract.get('startupAuthorized') is False and contract.get('releaseDecision')=='NO_GO',
         'STARTUP_CONTRACT_CHANGED')
    entries=lm.get('files')
    need(isinstance(entries,list) and len(entries)==989 and lm.get('treeSha256')==LAYOUT_TREE and
         sha(canonical(entries))==LAYOUT_TREE,'LAYOUT_MANIFEST_CHANGED')
    expected={};dirs={''};total=0
    for e in entries:
        need(isinstance(e,dict) and set(e)=={'path','bytes','mode','sha256'},'LAYOUT_MANIFEST_SHAPE')
        name=relative(e['path']);need(name not in expected,'DUPLICATE_LAYOUT_ENTRY');expected[name]=e
        need(type(e['bytes']) is int and 0<=e['bytes']<=MAX_FILE and type(e['mode']) is int and
             0<=e['mode']<=0o777 and re.fullmatch('[a-f0-9]{64}',e['sha256']) is not None,'BAD_LAYOUT_ENTRY')
        total+=e['bytes'];need(total<=MAX_TOTAL,'LAYOUT_BYTE_LIMIT')
        parts=name.split('/');dirs.update('/'.join(parts[:i]) for i in range(1,len(parts)))
    seen=set();metadata={};count=0;run=job/'run-root'
    def visit(fd,prefix):
        nonlocal count
        original=os.fstat(fd)
        need(original.st_uid==os.geteuid() and stat.S_IMODE(original.st_mode)==0o700,'LAYOUT_DIRECTORY_PERMISSIONS')
        metadata[prefix]=stamp(original)+(original.st_uid,original.st_nlink)
        for name in sorted(os.listdir(fd)):
            count+=1;need(count<=30000,'LAYOUT_ENTRY_LIMIT')
            p=(prefix+'/' if prefix else '')+name
            need(p in expected or p in dirs,'UNEXPECTED_LAYOUT_ENTRY_NOT_OPENED',p)
            info=os.stat(name,dir_fd=fd,follow_symlinks=False)
            metadata[p]=stamp(info)+(info.st_uid,info.st_nlink)
            if p in dirs:
                need(stat.S_ISDIR(info.st_mode),'EXPECTED_REAL_LAYOUT_DIRECTORY',p)
                child=os.open(name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
                try:
                    need(stamp(info)==stamp(os.fstat(child)),'LAYOUT_DIRECTORY_CHANGED');visit(child,p)
                finally:os.close(child)
            else:
                e=expected[p]
                need(stat.S_ISREG(info.st_mode) and info.st_nlink==1 and info.st_uid==os.geteuid(),
                     'LAYOUT_FILE_TYPE_OR_OWNER',p)
                data,s=read(run/p,e['bytes'])
                need(stamp(s)==stamp(info) and sha(data)==e['sha256'] and len(data)==e['bytes'] and
                     stat.S_IMODE(s.st_mode)==e['mode'],'LAYOUT_FILE_CHANGED',p)
                seen.add(p)
        need(stamp(original)==stamp(os.fstat(fd)),'LAYOUT_DIRECTORY_CHANGED')
    fd=directory(run)
    try:visit(fd,'')
    finally:os.close(fd)
    need(seen==set(expected),'LAYOUT_FILES_MISSING')
    return {'controls':{k:sha(v) for k,v in raw.items()},'treeSha256':LAYOUT_TREE,'fileCount':989,
            'metadata':metadata}

def write_new(path, data):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as f:
        f.write(data);f.flush();os.fsync(f.fileno())

def create_job(root):
    base=root/BASE_REL;fd=directory(base)
    try:
        s=os.fstat(fd);need(s.st_uid==os.geteuid() and not stat.S_IMODE(s.st_mode)&0o022,'EVIDENCE_PARENT_UNSAFE')
        try:os.mkdir(JOB_NAME,0o700,dir_fd=fd)
        except FileExistsError:raise Stop('EXISTING_ENVIRONMENT_PROBE_REVIEW_FIRST')
    finally:os.close(fd)
    return base/JOB_NAME

def tool_identity(name):
    value=sys.executable if name=='python3' else shutil.which(name)
    if not value:return {'found':False,'state':'NOT_ON_PATH'}
    try:
        path=Path(value).resolve(strict=True)
        need(any(path.is_relative_to(p) for p in (Path('/nix/store'),Path('/usr'),Path('/opt'))),
             'TOOL_LOCATION_REQUIRES_REVIEW')
        raw,s=read(path,256*1024*1024)
        need(s.st_uid in (0,os.geteuid()) and not s.st_mode&0o6022 and s.st_mode&0o111,
             'TOOL_PERMISSIONS_REQUIRE_REVIEW')
        return {'found':True,'state':'SYSTEM_EXECUTABLE_RECORDED','path':str(path),'bytes':len(raw),'sha256':sha(raw)}
    except Exception as exc:
        return {'found':True,'state':exc.code if isinstance(exc,Stop) else 'TOOL_INSPECTION_FAILED',
                'errorType':type(exc).__name__}

def namespaces():
    return {k:os.readlink('/proc/self/ns/'+k) for k in NS_NAMES}

def controlled_env(job,tools):
    bins=sorted({str(Path(t['path']).parent) for t in tools.values() if 'path' in t})
    return {'PATH':':'.join(bins+['/usr/bin','/bin']), 'HOME':str(job/'home'),
            'TMPDIR':str(job/'tmp'),'LC_ALL':'C','LANG':'C','TZ':'UTC'}

def child_limits():
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    resource.setrlimit(resource.RLIMIT_FSIZE,(128*1024*1024,128*1024*1024))

def capture(args,env,cwd,log,seconds):
    """Only kill a process group created by this call; never signal an existing application."""
    fd=os.open(log,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as out:
        p=subprocess.Popen(args,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=out,
                           stderr=subprocess.STDOUT,start_new_session=True,preexec_fn=child_limits)
        timed_out=False
        try:
            p.wait(timeout=seconds)
        except subprocess.TimeoutExpired:
            timed_out=True
            try:os.killpg(p.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            p.wait(timeout=5)
        except BaseException:
            try:os.killpg(p.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            p.wait(timeout=5);raise
    raw,_=read(log,2*1024*1024)
    return {'exitCode':p.returncode,'timedOut':timed_out,'logSha256':sha(raw),'logBytes':len(raw)},raw

def postgres_version(raw):
    match=re.fullmatch(rb'(?:initdb|postgres|psql) \(PostgreSQL\) ([0-9]+\.[0-9]+)(?:[^\r\n]*)\r?\n?',raw)
    return match[1].decode() if match else None

def read_local_docker(socket_paths=None):
    """GET only, local Unix sockets only. No CLI contexts, credentials, images or containers."""
    candidates=socket_paths or [Path('/run/docker.sock'),Path('/var/run/docker.sock'),
                               Path('/run/user')/str(os.geteuid())/'docker.sock']
    out=[];seen=set()
    for candidate in candidates:
        row={'socket':str(candidate),'daemonContacted':False,'containersCreated':False}
        try:
            path=candidate.resolve(strict=True)
            if path in seen:continue
            seen.add(path)
            need(stat.S_ISSOCK(os.stat(path).st_mode),'NOT_A_UNIX_SOCKET')
            def get(resource_path):
                with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as s:
                    s.settimeout(2);s.connect(str(path));row['daemonContacted']=True
                    s.sendall(('GET '+resource_path+' HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n').encode())
                    resp=http.client.HTTPResponse(s);resp.begin()
                    body=resp.read(65537);need(len(body)<=65536,'LOCAL_DAEMON_RESPONSE_LIMIT')
                    return resp.status,body
            code,body=get('/_ping');row['httpStatus']=code
            need(code==200 and body.strip()==b'OK','LOCAL_DAEMON_PING_NOT_OK')
            code,body=get('/version');need(code==200,'LOCAL_DAEMON_VERSION_NOT_OK')
            obj=jload(body);row.update(state='LOCAL_DOCKER_API_REACHABLE',engineVersion=None,apiVersion=None)
            for key,name in (('Version','engineVersion'),('ApiVersion','apiVersion')):
                val=obj.get(key)
                if isinstance(val,str) and re.fullmatch(r'[0-9][0-9A-Za-z.+_-]{0,60}',val):row[name]=val
        except FileNotFoundError:row['state']='SOCKET_NOT_PRESENT'
        except PermissionError:row['state']='SOCKET_PERMISSION_DENIED'
        except (socket.timeout,TimeoutError):row['state']='LOCAL_DAEMON_TIMEOUT'
        except ConnectionRefusedError:row['state']='LOCAL_DAEMON_NOT_LISTENING'
        except Exception as exc:row['state']=exc.code if isinstance(exc,Stop) else 'LOCAL_DAEMON_QUERY_FAILED'
        out.append(row)
    return {'probes':out,'localApiReachable':any(x.get('state')=='LOCAL_DOCKER_API_REACHABLE' for x in out),
            'containerExecutionTested':False,'remoteDockerHostsUsed':False,'imagesPulled':False,
            'containersCreated':False,'servicesRestarted':False}

def parse_worker(raw):
    lines=[line[len(b'PROBE_RESULT='):] for line in raw.splitlines() if line.startswith(b'PROBE_RESULT=')]
    need(len(lines)==1,'NAMESPACE_WORKER_RESULT_MISSING_OR_AMBIGUOUS')
    obj=jload(lines[0]);need(isinstance(obj,dict),'NAMESPACE_WORKER_RESULT_SHAPE')
    return obj

def execute(root=ROOT):
    r={'commandId':'MMHB_STARTUP_ENVIRONMENT_PROBE','status':'STOPPED','releaseDecision':'NO_GO',
       'operationPhase':'VERIFY_ACCEPTED_LAYOUT','startupAuthorized':False,
       'applicationStarted':False,'nodeExecuted':False,'buildRun':False,'installRun':False,
       'restagingRun':False,'deployed':False,'applicationSchemaExecuted':False,
       'productionDatabaseAccessRequested':False,'inheritedApplicationSecretsPassed':False,
       'rawLogsPrinted':False,'filesystemConfinementVerified':False,
       'fullApplicationIsolationVerified':False,'disposableDatabaseState':'NOT_ATTEMPTED',
       'layoutFilesCopiedOrModified':0,'preservation':{},
       'nextAction':'RETURN_RESULT_ONLY;KEEP_LAYOUT_AND_EVIDENCE;DO_NOT_START_APP_OR_DEPLOY'}
    before=None;job=None;tools={};parent_ns=None
    try:
        before=layout_snapshot(root)
        r.update(layoutVerified=True,layoutFileCount=989,layoutTreeSha256=LAYOUT_TREE)
        job=create_job(root);r['evidenceDirectory']=str(job)
        (job/'home').mkdir(mode=0o700);(job/'tmp').mkdir(mode=0o700)
        r['operationPhase']='RECORD_SYSTEM_TOOL_IDENTITIES'
        for name in ('python3','unshare','initdb','postgres','psql'):tools[name]=tool_identity(name)
        r['tools']=tools;env=controlled_env(job,tools);versions={}
        r['operationPhase']='CHECK_POSTGRES_TOOL_VERSIONS'
        for name in ('initdb','postgres','psql'):
            if 'path' not in tools[name]:continue
            summary,raw=capture([tools[name]['path'],'--version'],env,job,job/(name+'-version.private.log'),10)
            summary['version']=postgres_version(raw) if summary['exitCode']==0 and not summary['timedOut'] else None
            versions[name]=summary
        r['postgresTools']=versions
        vals=[versions.get(n,{}).get('version') for n in ('initdb','postgres','psql')]
        qualified=(len(set(vals))==1 and vals[0] is not None and vals[0].startswith('16.') and
                   len({str(Path(tools[n]['path']).parent) for n in ('initdb','postgres','psql') if 'path' in tools[n]})==1)
        r['postgresToolVersionsAgree']=qualified
        r['operationPhase']='PROBE_PRIVATE_NAMESPACES'
        parent_ns=namespaces()
        if 'path' not in tools['unshare'] or 'path' not in tools['python3']:
            r['nativeProbe']={'status':'NOT_ATTEMPTED','reason':'SYSTEM_NAMESPACE_TOOL_UNAVAILABLE'}
        elif os.geteuid()==0:
            r['nativeProbe']={'status':'NOT_ATTEMPTED','reason':'NONROOT_SESSION_REQUIRED'}
        elif shutil.disk_usage('/tmp').free<512*1024*1024:
            r['nativeProbe']={'status':'NOT_ATTEMPTED','reason':'TEMP_FREE_SPACE_REQUIRED'}
        else:
            cfg={'parentNamespaces':parent_ns,'uid':os.geteuid(),'gid':os.getegid(),
                 'databaseAllowed':qualified,'postgresVersion':vals[0] if qualified else None,
                 'tools':{k:v['path'] for k,v in tools.items() if 'path' in v},'systemPath':env['PATH']}
            write_new(job/'namespace-worker.py',WORKER_SOURCE.encode())
            write_new(job/'namespace-input.json',json.dumps(cfg).encode()+b'\n')
            args=[tools['unshare']['path'],'--user','--map-current-user','--mount','--net',
                  '--pid','--ipc','--uts','--fork','--kill-child=KILL','--mount-proc',
                  '--propagation=private','--',tools['python3']['path'],'-I','-S','-B',
                  str(job/'namespace-worker.py'),str(job/'namespace-input.json')]
            print('PROGRESS=STARTUP_ENVIRONMENT_PROBES_RUNNING',flush=True)
            summary,raw=capture(args,env,job,job/'namespace.private.log',150)
            r['nativeProcess']=summary
            try:r['nativeProbe']=parse_worker(raw)
            except Stop:
                lower=raw.lower()
                r['nativeProbe']={'status':'NO_WORKER_RESULT','permissionDeniedSignal':
                                  b'operation not permitted' in lower or b'permission denied' in lower,
                                  'unsupportedOptionSignal':b'unrecognized option' in lower or b'unknown option' in lower,
                                  'namespaceChecksPassed':False,'databaseAttemptState':'NOT_ESTABLISHED'}
            np=r['nativeProbe']
            if np.get('postgresStarted') is True:
                r['disposableDatabaseState']='STOPPED_AFTER_PROBE' if np.get('postgresStopped') else 'STOP_NOT_CONFIRMED'
            elif np.get('namespaceChecksPassed') is True:r['disposableDatabaseState']='NOT_STARTED'
            else:r['disposableDatabaseState']='NOT_CONFIRMED_FROM_WORKER'
        np=r['nativeProbe']
        success=(r.get('nativeProcess',{}).get('exitCode')==0 and
                 np.get('status')=='NAMESPACE_AND_DISPOSABLE_DB_PROBE_PASS' and
                 all(np.get(k) is True for k in ('namespaceChecksPassed','postgresInitialized','postgresStarted',
                                               'postgresStopped','queryPassed','transactionRolledBack',
                                               'unixSocketOnlyVerified','freshClusterIdentityVerified')))
        r['operationPhase']='RECORD_LOCAL_FALLBACK_AVAILABILITY'
        if not success:r['localDocker']=read_local_docker()
        r['status']='NAMESPACE_AND_DISPOSABLE_DB_PROBE_PASS_NOT_APP_STARTUP' if success else 'STARTUP_ENVIRONMENT_BLOCKED'
        r['routeDecision']='NATIVE_PROBE_PASSED;FULL_APP_SANDBOX_STILL_REQUIRED' if success else (
            'LOCAL_DOCKER_API_REACHABLE;CONTAINER_EXECUTION_UNTESTED' if r['localDocker']['localApiReachable'] else
            'NO_QUALIFIED_STARTUP_ROUTE_FROM_THIS_PROBE')
    except Exception as exc:
        r.update(status='STOPPED',reason=exc.code if isinstance(exc,Stop) else 'ENVIRONMENT_PROBE_FAILED',
                 errorType=type(exc).__name__,failedGate=r['operationPhase'])
        if isinstance(exc,Stop) and exc.path:
            p=str(exc.path);r['checkedPath']=p if re.fullmatch(r'[A-Za-z0-9_./()-]{1,240}',p) else 'REDACTED'
    finally:
        if before is not None:
            try:
                r['preservation']['verifiedLayoutAndSavedControlsUnchanged']=layout_snapshot(root)==before
                if parent_ns is not None:r['preservation']['parentNamespacesUnchanged']=namespaces()==parent_ns
                expected_tools={k:v for k,v in tools.items() if v.get('state')=='SYSTEM_EXECUTABLE_RECORDED'}
                r['preservation']['recordedToolExecutablesUnchanged']=all(tool_identity(k)==v for k,v in expected_tools.items())
                if not all(r['preservation'].values()):raise Stop('PRESERVATION_MISMATCH')
                r['operationPhase']='COMPLETE'
            except Exception as exc:
                r.update(status='STOPPED',reason='PRESERVATION_NOT_VERIFIED',preservationErrorType=type(exc).__name__)
        if job is not None:
            try:write_new(job/'result.json',json.dumps(r,indent=2).encode()+b'\n')
            except Exception as exc:r.update(status='STOPPED',reason='RESULT_SAVE_FAILED',resultSaveErrorType=type(exc).__name__)
    return r

def main():
    os.umask(0o077)
    def timeout(sig,frame):raise Stop('ENVIRONMENT_PROBE_TIME_LIMIT')
    previous=signal.getsignal(signal.SIGALRM);signal.signal(signal.SIGALRM,timeout);signal.alarm(300)
    try:
        need(Path.cwd()==ROOT,'WRONG_WORKSPACE');r=execute()
    except Exception as exc:
        r={'commandId':'MMHB_STARTUP_ENVIRONMENT_PROBE','status':'STOPPED','releaseDecision':'NO_GO',
           'reason':exc.code if isinstance(exc,Stop) else 'PREPARATION_FAILED','errorType':type(exc).__name__,
           'startupAuthorized':False,'applicationStarted':False}
    finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
    print('RESULT='+json.dumps(r,separators=(',',':')))
    return 0 if r['status']=='NAMESPACE_AND_DISPOSABLE_DB_PROBE_PASS_NOT_APP_STARTUP' else 2

if __name__=='__main__':raise SystemExit(main())

MMHB_STARTUP_ENVIRONMENT_PY
)
