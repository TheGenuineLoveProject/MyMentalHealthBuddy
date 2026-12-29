#!/usr/bin/env python3
"""Current-source combined qualification. No active app writes or downloads."""
from pathlib import Path
import argparse, contextlib, hashlib, importlib.util, io, json, os, shutil, signal, stat, subprocess, sys, tempfile, time

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('packaged', HERE/'qualify-packaged.py')
packaged = importlib.util.module_from_spec(spec); spec.loader.exec_module(packaged)
depspec = importlib.util.spec_from_file_location('dependencies', HERE/'reconcile-dependencies.py')
dependencies = importlib.util.module_from_spec(depspec); depspec.loader.exec_module(dependencies)
PREFIXES = ['client','server','shared','scripts','tests','database','vendor','migrations','public','registry','governance','config','app','api','ai','auth','components','db','docs','helpers','lib','nix','pages','src','styles','tools','package.json','package-lock.json','.replit','replit.nix','tsconfig.json','vite.config.js','vite.config.mjs','vite.config.ts','postcss.config.js','tailwind.config.js']
RUNTIME = 'bd8599afd95fc9fa60efd150515aec5f040c1db69f6c408ea03b9a707991c186'
HELPER_SHA = '3afb9e5acfe942092f5046ec0b37f9faea6b9fd66b76e1c454f420f7190dab28'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def need(test, code):
    if not test: raise RuntimeError(code)

def source_check(base, build, root):
    git = lambda *args: subprocess.check_output(['git','--no-optional-locks','--no-lazy-fetch','--no-replace-objects',*args],cwd=root)
    need(git('rev-parse','HEAD').decode().strip()==base['head'],'OWNER_HEAD_DRIFT')
    need(hashlib.sha256(git('diff','--binary','HEAD')).hexdigest()==base['trackedDiffSha256'],'OWNER_DIFF_DRIFT')
    paths = set(git('ls-files','-z','--',*PREFIXES).decode().strip('\0').split('\0'))
    need(paths==set(base['source']),'OWNER_TRACKED_INPUT_SET_DRIFT')
    need(not git('ls-files','--others','--exclude-standard','-z','--',*PREFIXES),'OWNER_UNTRACKED_INPUTS')
    source_inventory(base,build)
    changes={'package-lock.json':base['candidateLockSha256'],'server/app.mjs':RUNTIME}
    for name,entry in base['source'].items():
        for where, changed in ((root,False),(build,True)):
            p=where/name
            if 'link' in entry:
                need(p.is_symlink() and os.readlink(p)==entry['link'],'SOURCE_LINK_DRIFT:'+name)
            else:
                need(p.is_file() and not p.is_symlink() and p.resolve()==p,'SOURCE_FILE_MISSING_OR_EXTERNAL:'+name)
                need(p.stat().st_nlink==1,'SOURCE_HARDLINK:'+name)
                need(stat.S_IMODE(p.stat().st_mode)==entry['mode'],'SOURCE_MODE_DRIFT:'+name)
                need(sha(p)==(changes.get(name,entry['sha256']) if changed else entry['sha256']),'SOURCE_CONTENT_DRIFT:'+name)
    return {'sourceCount':len(paths),'activeSourceUnchanged':True,'head':base['head']}

def source_inventory(base,build):
    found=set()
    for prefix in PREFIXES:
        top=build/prefix
        if not os.path.lexists(top):continue
        need(not top.is_symlink() and top.resolve()==top,'SOURCE_PREFIX_LINK:'+prefix)
        if top.is_file():found.add(prefix);continue
        for current,dirs,files in os.walk(top,followlinks=False):
            for name in dirs+files:
                p=Path(current)/name;rel=p.relative_to(build).as_posix();info=p.lstat()
                need(not p.is_symlink() and p.resolve()==p,'SOURCE_NESTED_LINK:'+rel)
                need(stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode),'SOURCE_SPECIAL_FILE:'+rel)
                need(name!='node_modules','NESTED_SOURCE_MODULES:'+rel)
                if p.is_file():need(info.st_nlink==1,'SOURCE_HARDLINK:'+rel)
            # Generated output is validated separately as a mandatory artifact.
            dirs[:]=[name for name in dirs if (Path(current)/name).relative_to(build).as_posix()!='client/dist']
            found.update((Path(current)/name).relative_to(build).as_posix() for name in files)
    need(found==set(base['source']),'CANDIDATE_INPUT_SET_DRIFT:'+repr(sorted(found.symmetric_difference(base['source']))[:20]))
    return found

class Tee(io.StringIO):
    def write(self, value):
        sys.__stdout__.write(value); sys.__stdout__.flush()
        return super().write(value)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('run');parser.add_argument('--resume-from');args=parser.parse_args()
    run=Path(args.run).resolve();base=json.loads((run/'baseline.json').read_text())
    root=Path('/home/runner/workspace');build=Path(base['build'])
    need(build.resolve()==build and build!=root and root not in build.parents,'ISOLATED_BUILD_REQUIRED')
    packaged.no_configs(build)
    need(sha(HERE/'qualify-packaged.py')==HELPER_SHA,'QUALIFIER_FREEZE_MISMATCH')
    need(sha(HERE/'packaged-network-barrier.mjs')=='59590e746c50f832a5e66126831704f938ee19e00e4a738f9614a7f4c549b7ee','BARRIER_FREEZE_MISMATCH')
    source_check(base,build,root)
    dep=json.loads((run/'reconciliation-receipt.json').read_text())
    dependencies.validate_current(build,dep)
    previous=None;previous_path=None;previous_sha=None
    if args.resume_from:
        previous_path=Path(args.resume_from).absolute()
        need(previous_path.parent==run and previous_path.resolve()==previous_path and not previous_path.is_symlink(),'RESUME_PATH_OUTSIDE_RUN')
        need(previous_path!=run/'combined-receipt.json','RESUME_INPUT_IS_OUTPUT')
        previous_bytes=previous_path.read_bytes();previous_sha=hashlib.sha256(previous_bytes).hexdigest()
        previous=json.loads(previous_bytes)
        need(previous['run']==str(run) and previous['status']=='COMBINED_QUALIFICATION_FAIL' and previous.get('error')=='ACTUAL_PACKAGED_RUNTIME_FAILED','INVALID_RESUME_STATUS')
        need(previous['cleanup']['status']=='PASS' and not previous['cleanup']['remainingLifecycleClusters'],'RESUME_CLEANUP_INCOMPLETE')
        expected=['dependency-patches','native-dependencies','runtime-regression','frontend-build','server-package','postgres-lifecycle']
        need([x['name'] for x in previous['stages']]==expected and all(x['status']=='PASS' for x in previous['stages']),'RESUME_STAGES_INCOMPLETE')
        need(previous['source']==source_check(base,build,root),'RESUME_SOURCE_CONTEXT_CHANGED')
        prior_package=previous['packaged']
        need(prior_package['cleanup']['status']=='PASS' and prior_package['cleanup']['postgresCleanShutdown'],'RESUME_PACKAGED_CLEANUP_INCOMPLETE')
        need(packaged.digest(packaged.canonical_json(packaged.inventory(build/'dist')))==prior_package['packageTreeSha256'],'RESUME_PACKAGED_ARTIFACT_DRIFT')
        for relative,expected_hash in prior_package['artifacts'].items():
            need(sha(build/'dist'/relative)==expected_hash,'RESUME_ARTIFACT_HASH_CHANGED')
        life=previous['lifecycle']
        need(life['status']=='ACCOUNT_LIFECYCLE_POSTGRES_PASS' and life['clusterStopped'] and len(life['checks'])>=36,'RESUME_LIFECYCLE_INCOMPLETE')
    # PostgreSQL's Unix socket pathname is limited to 107 bytes on Linux.
    # A short, fresh private root also contains the nested lifecycle fixture.
    work=Path(tempfile.mkdtemp(prefix='mmhb-q-',dir='/tmp'));work.chmod(0o700)
    node=Path(shutil.which('node')).resolve();npm=Path(shutil.which('npm')).resolve()
    clean=packaged.private_environment(work,node,os.environ.get('PATH','/usr/bin:/bin'))
    runner=packaged.Runner(work,packaged.Proc())
    receipt={'status':'RUNNING','run':str(run),'work':str(work),'stages':[], 'activeApplicationModified':False,'deploymentPerformed':False,'source':source_check(base,build,root),'startedAt':time.time()}
    def save():
        temp=run/'combined-receipt.json.tmp';temp.write_text(json.dumps(receipt,indent=2)+'\n');os.replace(temp,run/'combined-receipt.json')
    def stage(name, command, timeout):
        started=time.monotonic();save()
        runner.run(name,command,build,clean,timeout)
        receipt['stages'].append({'name':name,'status':'PASS','seconds':round(time.monotonic()-started,2),'log':str(work/(name+'.log'))});save()
    def interrupted(signum,frame): raise RuntimeError('INTERRUPTED_'+str(signum))
    for sig in (signal.SIGTERM,signal.SIGINT): signal.signal(sig,interrupted)
    save();print(json.dumps({'status':'COMBINED_STARTED','work':str(work)}),flush=True)
    try:
        if previous is None:
            stage('dependency-patches',[node,npm,'run','verify:dependency-patches'],180)
            stage('native-dependencies',[node,HERE/'verify-native-dependencies.mjs',build],60)
            stage('runtime-regression',[node,'--test',run/'runtime/startup-regression.test.mjs'],60)
            stage('frontend-build',[node,npm,'run','build'],360)
            stage('server-package',[node,'scripts/build-server.mjs'],240)
            # Fresh private TMPDIR confines all lifecycle fixture clusters.
            old=build/'MMHB-Account-Lifecycle-Test-Receipt.json'
            if old.exists(): shutil.copy2(old,work/'historical-lifecycle-receipt.json');old.unlink()
            stage('postgres-lifecycle',[node,npm,'run','verify:account-lifecycle:postgres'],360)
            lifecycle=json.loads(old.read_text());need(lifecycle['status']=='ACCOUNT_LIFECYCLE_POSTGRES_PASS' and lifecycle['clusterStopped'] and len(lifecycle['checks'])>=36,'LIFECYCLE_RECEIPT_INCOMPLETE')
            need(not list((work/'tmp').glob('mmhb-lifecycle-*/db/postmaster.pid')),'LIFECYCLE_POSTGRES_REMAINS')
            receipt['lifecycle']=lifecycle
        else:
            receipt['stages']=previous['stages'];receipt['lifecycle']=previous['lifecycle']
            need(sha(previous_path)==previous_sha,'RESUME_RECEIPT_CHANGED')
            receipt['reusedCompletedStages']={'receipt':str(previous_path),'sha256':previous_sha,'sourceAndDependencyTreeReverified':True,'entirePackagedTreeReverified':True}
        save()
        output=Tee()
        with contextlib.redirect_stdout(output):
            code=packaged.qualify(argparse.Namespace(build=str(build),node=str(node),npm_cli=str(npm),test_timeout=600))
        lines=[json.loads(line) for line in output.getvalue().splitlines() if line.startswith('{')]
        final=next(item for item in reversed(lines) if 'receipt' in item)
        receipt['packagedReceiptPath']=final['receipt'];receipt['packaged']=json.loads(Path(final['receipt']).read_text());save()
        need(code==0 and receipt['packaged']['status']=='PACKAGED_RUNTIME_QUALIFICATION_PASS','ACTUAL_PACKAGED_RUNTIME_FAILED')
        receipt['source']=source_check(base,build,root)
        dependencies.validate_current(build,dep)
        receipt['dependencyReceiptSha256']=sha(run/'reconciliation-receipt.json')
        receipt['dependencyFingerprint']=dep['nodeModulesTreeSha256']
        receipt['status']='COMBINED_QUALIFICATION_PASS'
    except BaseException as error:
        receipt['status']='COMBINED_QUALIFICATION_FAIL';receipt['error']=str(error)
    finally:
        for sig in (signal.SIGTERM,signal.SIGINT): signal.signal(sig,signal.SIG_IGN)
        receipt['cleanup']=runner.cleanup()
        # A timed-out detached pg_ctl fixture is never counted as cleaned up.
        # Identify only clusters inside this run's freshly-created private tmp.
        remaining=[]
        for pidfile in (work/'tmp').glob('mmhb-lifecycle-*/db/postmaster.pid'):
            try:
                datadir=pidfile.parent;lines=pidfile.read_text().splitlines()
                pid=int(lines[0]);identity=packaged.Proc().identity(pid)
                command=(Path('/proc')/str(pid)/'cmdline').read_bytes().split(b'\0')
                need(datadir.resolve()==datadir and lines[1]==str(datadir),'FIXTURE_CLUSTER_PATH_MISMATCH')
                need(b'-D' in command and command[command.index(b'-D')+1]==os.fsencode(datadir),'FIXTURE_CLUSTER_PROCESS_MISMATCH')
                subprocess.run([shutil.which('pg_ctl'),'-D',str(datadir),'-m','fast','-w','-t','15','stop'],env=clean,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=20,check=True)
            except FileNotFoundError:
                if pidfile.exists():remaining.append(str(pidfile))
            except BaseException: remaining.append(str(pidfile))
            if pidfile.exists() and str(pidfile) not in remaining: remaining.append(str(pidfile))
        receipt['cleanup']['remainingLifecycleClusters']=remaining
        if remaining or receipt['cleanup']['status']!='PASS': receipt['status']='COMBINED_CLEANUP_INCOMPLETE'
        receipt['finishedAt']=time.time();save()
        print(json.dumps({'status':receipt['status'],'receipt':str(run/'combined-receipt.json'),'work':str(work),'error':receipt.get('error')}),flush=True)
    return 0 if receipt['status']=='COMBINED_QUALIFICATION_PASS' else 1

if __name__=='__main__':sys.exit(main())
