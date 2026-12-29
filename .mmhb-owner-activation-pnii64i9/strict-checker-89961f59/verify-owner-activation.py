#!/usr/bin/env python3
"""Read-only acceptance of the guarded owner preview update. No credentials."""
from pathlib import Path
import argparse, hashlib, http.client, importlib.util, json, os, time

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('activation',HERE/'prepare-owner-activation.py')
activation=importlib.util.module_from_spec(spec);spec.loader.exec_module(activation)

def need(value,code):
    if not value:raise RuntimeError(code)

def find_owner_process(root,guard,proc_root=Path('/proc')):
    processes=[]
    for process in proc_root.iterdir():
        if not process.name.isdigit():continue
        pid=int(process.name)
        # An explicit owner entrypoint is recognizable without resolving cwd.
        # Remember it so unreadable cwd cannot conceal a second owner server.
        try:
            early_command=(process/'cmdline').read_bytes()
            early_executable=(process/'exe').resolve(strict=True).name
            explicit_owner=early_executable in ('node','nodejs') and guard.absolute_root_entrypoint(early_command,root)
        except (OSError,RuntimeError,ValueError):explicit_owner=False
        try:identity,command,exe=guard.process_identity(pid,proc_root)
        except (OSError,RuntimeError,ValueError):
            try:owner_uid=process.stat().st_uid
            except (FileNotFoundError,ProcessLookupError):continue
            except OSError:raise RuntimeError('OWNER_PROCESS_UID_UNVERIFIABLE:'+str(pid))
            need(not explicit_owner,'OWNER_SERVER_IDENTITY_UNVERIFIABLE:'+str(pid))
            need(owner_uid!=os.getuid(),'SAME_OWNER_PROCESS_IDENTITY_UNVERIFIABLE:'+str(pid))
            continue  # inaccessible other-UID process, not a known owner server
        if exe in ('node','nodejs') and guard.root_application_entrypoint(identity,command,root):
            processes.append((identity,command))
    need(len(processes)==1,'EXACTLY_ONE_OWNER_SERVER_REQUIRED')
    return processes[0]

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--stage',required=True,type=Path);parser.add_argument('--manifest-sha256',required=True);parser.add_argument('--previous-pid',required=True,type=int);args=parser.parse_args()
    helpers=activation.load_helpers();deps=helpers['deps'];guard=helpers['guard'];root=activation.OWNER
    manifest,evidence,state=activation.load_stage(args.stage,args.manifest_sha256,helpers)
    need(state['status']=='APPLIED_PREVIEW_RESTART_REQUIRED','ACTIVATION_NOT_APPLIED')
    base=evidence['baseline.json'];dep=evidence['reconciliation-receipt.json']
    activation.owner_source(root,base,helpers,'after')
    identity,command=find_owner_process(root,guard);need(identity['pid']!=args.previous_pid,'PREVIEW_PROCESS_NOT_RESTARTED')
    need(identity['cwd']==str(root),'OWNER_SERVER_CWD_MISMATCH')
    def binding():
        now,cmd,_=guard.process_identity(identity['pid'],Path('/proc'))
        need(now==identity and cmd==command,'OWNER_PROCESS_CHANGED')
        inodes=set()
        for f in (Path('/proc')/str(identity['pid'])/'fd').iterdir():
            try:target=os.readlink(f)
            except FileNotFoundError:continue
            if target.startswith('socket:['):inodes.add(target[8:-1])
        listeners=[]
        for line in Path('/proc/net/tcp').read_text().splitlines()[1:]:
            row=line.split()
            if len(row)>9 and row[3]=='0A' and int(row[1].split(':')[1],16)==5000:listeners.append(row)
        need(len(listeners)==1 and listeners[0][9] in inodes,'OWNER_PORT_NOT_OWNED_BY_RESTARTED_PROCESS')
        need(listeners[0][1].split(':')[0] in ('00000000','0100007F'),'UNEXPECTED_OWNER_BIND_ADDRESS')
        return {'pid':identity['pid'],'startTicks':identity['startTicks'],'port':5000,'inode':listeners[0][9]}
    bound=binding();results=[]
    for path,expected in (('/readyz',200),('/ready',200),('/api/health',200),('/',200),('/account',200),('/api/account/export',401),('/api/account/sessions',401)):
        need(binding()==bound,'OWNER_LISTENER_CHANGED')
        c=http.client.HTTPConnection('127.0.0.1',5000,timeout=5)
        try:
            c.request('GET',path,headers={'Connection':'close','Cache-Control':'no-cache'});r=c.getresponse();data=r.read(2*1024*1024+1)
            need(r.status==expected,'OWNER_HTTP_STATUS_'+path);need(len(data)<=2*1024*1024,'OWNER_HTTP_TOO_LARGE')
            if path=='/readyz':need(json.loads(data).get('status')=='ready','OWNER_NOT_READY')
            if path in ('/','/account'):need(hashlib.sha256(data).hexdigest()==hashlib.sha256((root/'client/dist/index.html').read_bytes()).hexdigest(),'OWNER_FRONTEND_NOT_QUALIFIED_ARTIFACT')
            results.append({'route':path,'status':r.status,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
        finally:c.close()
        need(binding()==bound,'OWNER_LISTENER_CHANGED')
    current=deps.validation_fingerprint(root,json.loads((root/'package-lock.json').read_text()))
    for field in ('nodeModulesTreeSha256','moduleLinksSha256','lockInventorySha256'):need(current[field]==dep[field],'OWNER_DEPENDENCY_DRIFT:'+field)
    for entry in manifest['entries']:need(activation.fingerprint(root/entry['path'],deps)==entry['after'],'OWNER_INSTALLED_TARGET_DRIFT:'+entry['path'])
    activation.owner_source(root,base,helpers,'after');need(binding()==bound,'OWNER_LISTENER_CHANGED')
    receipt={'status':'OWNER_PREVIEW_ACTIVATION_ACCEPTANCE_PASS','stage':str(args.stage),'manifestSha256':args.manifest_sha256,'head':base['head'],'sourceCount':base['sourceCount'],'binding':bound,'previousPid':args.previous_pid,'http':results,'packageSha256':deps.PACKAGE,'lockSha256':deps.LOCK,'runtimeSourceSha256':activation.RUNTIME,'moduleTreeSha256':current['nodeModulesTreeSha256'],'checkedPackages':len(current['inventory']['checked']),'accountOverlayPreserved':True,'databaseMigrationPerformed':False,'deploymentPerformed':False,'checkedAt':time.time()}
    activation.save_json(args.stage/'preview-acceptance.json',receipt)
    print(json.dumps({'status':receipt['status'],'pid':identity['pid'],'receipt':str(args.stage/'preview-acceptance.json'),'checks':len(results),'deploymentPerformed':False}),flush=True)

if __name__=='__main__':main()
