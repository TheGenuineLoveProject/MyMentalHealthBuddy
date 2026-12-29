#!/usr/bin/env bash
# Preserve two reviewed client configurations and the three exact dependency-directory exclusions.
(
  set -euo pipefail
  cd /home/runner/workspace
  env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_REVIEWED_CONTROLS_PY'
import hashlib, json, os, re, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
DELIVERY_SHA = '1a399ac9ab518712231c987fce27d6cd32d407f57fa573e51f3010bf3ab988a9'
ORIGINAL_FRONTEND_SHA = '2bfe5fccdbd8c4f8b8ab17f48c63448e7b2ef79b67611465ed1a744e4ab7cc2b'
ADAPTED_FRONTEND_SHA = '53b78c92888a549f63c82cf61261511662a9e1677c4ad522c7761b2cbfede22e'
EXCLUSIONS = ('client/src/calm-checkin/node_modules', 'client/src/checkin-flow/node_modules', 'client/src/companion-voice/node_modules')
PATCHES = (
    ('    inventory=[];total=0;skipped=0;directories=0;absent=[]',
     '    inventory=[];total=0;skipped=0;directories=0;absent=[];excluded=[]'),
    ("""            lower=name.lower()
            if lower in PRIVATE_NAMES or lower.startswith('.env') or Path(lower).suffix in PRIVATE_SUFFIX:""",
     """            lower=name.lower()
            child=relative+'/'+name
            if child in SCOPE_EXCLUSIONS:
                if e.is_symlink() or not e.is_dir(follow_symlinks=False):
                    raise Stop('SCOPED_DEPENDENCY_PATH_NOT_REAL_DIRECTORY')
                if (root/child).resolve(strict=True)!=root/child:
                    raise Stop('SCOPED_DEPENDENCY_PATH_NOT_REAL_DIRECTORY')
                for control in ('package.json','package-lock.json','npm-shrinkwrap.json',
                                'pnpm-lock.yaml','pnpm-workspace.yaml','yarn.lock'):
                    if os.path.lexists(root/relative/control):
                        raise Stop('SCOPED_NESTED_PACKAGE_CONTROL_REQUIRES_REVIEW')
                excluded.append(child)
                continue
            if lower in PRIVATE_NAMES or lower.startswith('.env') or Path(lower).suffix in PRIVATE_SUFFIX:"""),
    ("            'absentOptionalInputs':sorted(absent),'excludedGeneratedEntries':skipped}",
     """            'absentOptionalInputs':sorted(absent),'excludedGeneratedEntries':skipped,
            'excludedInstalledDependencyDirectories':sorted(excluded),
            'dependencyModel':'ROOT_LOCKED_CANDIDATE_NOT_LIVE_INSTALL_EQUIVALENCE',
            'excludedDependencyContentsVerified':False}"""),
)

def sha(raw): return hashlib.sha256(raw).hexdigest()

def load_launcher():
    path=ROOT/'MMHB-run.sh'
    if path.resolve(strict=True)!=path: raise ValueError('DELIVERY_PATH_REQUIRES_REVIEW')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
            raise ValueError('DELIVERY_NOT_REGULAR_FILE')
        raw=stream.read(128*1024+1)
    if sha(raw)!=DELIVERY_SHA: raise ValueError('DELIVERY_CHECKSUM_MISMATCH')
    text=raw.decode('utf-8'); start="<<'MMHB_ONEFILE_PY'\n"; end='\nMMHB_ONEFILE_PY\n'
    if text.count(start)!=1 or text.count(end)!=1:
        raise ValueError('DELIVERY_BOUNDARY_CHANGED')
    ns={'__name__':'scoped_recovery_launcher'}
    exec(compile(text.split(start,1)[1].split(end,1)[0],'<verified-delivery>','exec'),ns)
    return ns

def adapt_source(source):
    if sha(source.encode())!=ORIGINAL_FRONTEND_SHA:
        raise ValueError('ORIGINAL_FRONTEND_HASH_MISMATCH')
    for old,new in PATCHES:
        if source.count(old)!=1: raise ValueError('SCOPE_ADAPTER_LOCATION_CHANGED')
        source=source.replace(old,new,1)
    source='SCOPE_EXCLUSIONS = '+repr(EXCLUSIONS)+'\n'+source
    if sha(source.encode())!=ADAPTED_FRONTEND_SHA:
        raise ValueError('ADAPTED_FRONTEND_HASH_MISMATCH')
    return source

CLIENT_CONTROL_PINS = {
 'client/tsconfig.json':'572f19c483057a7ac7bace550896eea0a6c81e58c2025d348d0ac9ff5e945a9e',
 'client/vite.config.js':'ca5e85e3219dd2879ff431a9ed4a619424922345689b4e487fcf1891fb0dcac2',
}
CLIENT_CONTROL_NAMES = ('package.json','tsconfig.json','vite.config.js','vite.config.ts',
                       'postcss.config.mjs','postcss.config.cjs','.postcssrc','.postcssrc.json','.postcssrc.js')
FINAL_FRONTEND_SHA = 'ab8d7e447dd1236f0df14a73dd8f124a5c7de0b28b96215564fc67b52b7ba709'
FINAL_CONTROLLER_SHA = '5391fab03f5edfe3fdfb95d67e5b57476c9c400a441598a425635f434fbf18d6'

BUILDER_GUARD = """        for name in ('package.json','tsconfig.json','vite.config.js','vite.config.ts',
                     'postcss.config.mjs','postcss.config.cjs','.postcssrc','.postcssrc.json','.postcssrc.js'):
            if os.path.lexists(ROOT/'client'/name): raise Stop('ADDITIONAL_CLIENT_BUILD_CONTROL_REQUIRES_REVIEW')"""
CONTROLLER_GUARD = """    for name in ('package.json','tsconfig.json','vite.config.js','vite.config.ts',
                 'postcss.config.mjs','postcss.config.cjs','.postcssrc','.postcssrc.json','.postcssrc.js'):
        if os.path.lexists(root/'client'/name):
            raise RecoveryStop('ADDITIONAL_CLIENT_BUILD_CONTROL_REQUIRES_REVIEW')"""
CONTROL_CHECK = '''
def verify_client_controls(root):
    for name in CLIENT_CONTROL_NAMES:
        relative = 'client/' + name
        if relative in CLIENT_CONTROL_PINS:
            if sha(strict_read(root, relative)) != CLIENT_CONTROL_PINS[relative]:
                raise Stop('REVIEWED_CLIENT_BUILD_CONTROL_CHANGED')
        elif os.path.lexists(root / relative):
            raise Stop('ADDITIONAL_CLIENT_BUILD_CONTROL_REQUIRES_REVIEW')

'''

def once(text, old, new):
    if text.count(old)!=1: raise ValueError('REVIEWED_CONTROL_ADAPTER_LOCATION_CHANGED')
    return text.replace(old,new,1)

def reviewed_frontend(source):
    source=adapt_source(source)  # Keep the existing exact three-path exclusion.
    additions='\nCLIENT_CONTROL_PINS = '+repr(CLIENT_CONTROL_PINS)+'\n'
    additions+='CLIENT_CONTROL_NAMES = '+repr(CLIENT_CONTROL_NAMES)+'\nPINS.update(CLIENT_CONTROL_PINS)\n'
    source=once(source,'\nFOCUSED = {',additions+'\nFOCUSED = {')
    source=once(source,'\ndef source_inventory(root, target=None):',CONTROL_CHECK+'\ndef source_inventory(root, target=None):')
    source=once(source,BUILDER_GUARD,'        verify_client_controls(ROOT)')
    if sha(source.encode())!=FINAL_FRONTEND_SHA: raise ValueError('REVIEWED_FRONTEND_HASH_MISMATCH')
    return source

def reviewed_controller(source):
    source=once(source,CONTROLLER_GUARD,"    build['verify_client_controls'](root)")
    source=once(source,"        record['source']=before['git']", """        record['source']=before['git']
        record['reviewedClientControlSha256']=dict(build['CLIENT_CONTROL_PINS'])
        record['candidateBuildConfig']='ROOT_VITE_EXPLICIT;CLIENT_VITE_PRESERVED_NOT_SELECTED'""")
    if sha(source.encode())!=FINAL_CONTROLLER_SHA: raise ValueError('REVIEWED_CONTROLLER_HASH_MISMATCH')
    return source

def configure(launcher):
    def load_controller():
        raw=launcher['recovery_bytes']()  # Original controller checksum remains enforced.
        text=raw.decode('utf-8'); start="<<'MMHB_RECOVER_PY'\n"; end='\nMMHB_RECOVER_PY\n'
        if text.count(start)!=1 or text.count(end)!=1: raise ValueError('CONTROLLER_BOUNDARY_CHANGED')
        source=reviewed_controller(text.split(start,1)[1].split(end,1)[0])
        controller={'__name__':'mmhb_reviewed_client_controller'}
        exec(compile(source,'<reviewed-client-controller>','exec'),controller)
        original_helpers=controller['load_helpers']
        def load_helpers():
            ins,_,installer_source,frontend_source=original_helpers()
            updated=reviewed_frontend(frontend_source)
            build={'__name__':'mmhb_reviewed_client_frontend'}
            exec(compile(updated,'<reviewed-client-frontend>','exec'),build)
            return ins,build,installer_source,updated
        controller['load_helpers']=load_helpers
        load_helpers()  # Validate every adaptation before any installation.
        return controller
    launcher['load_controller']=load_controller
    load_controller()
    return launcher

def main():
    try:
        if Path.cwd()!=ROOT: raise ValueError('WRONG_WORKSPACE')
        launcher=configure(load_launcher())
    except Exception as exc:
        message=str(exc)
        reason=message if re.fullmatch(r'[A-Z_]{1,100}',message) else 'ADAPTER_PREPARATION_FAILED'
        if isinstance(exc,FileNotFoundError): reason='MMHB_RUN_FILE_OR_PARENT_MISSING'
        print('RESULT='+json.dumps({'commandId':'MMHB_REVIEWED_CLIENT_CONTROL_ADAPTER',
            'status':'STOPPED','releaseDecision':'NO_GO','failedGate':'ADAPTER_PREPARATION',
            'reason':reason,'errorType':type(exc).__name__,'installRun':False,
            'buildRun':False,'deployed':False,'sourceWrites':0},separators=(',',':')))
        return 2
    print('PROGRESS=REVIEWED_CLIENT_CONTROLS_READY;SECONDS=0',flush=True)
    return launcher['main']()

if __name__=='__main__': raise SystemExit(main())
MMHB_REVIEWED_CONTROLS_PY
)
