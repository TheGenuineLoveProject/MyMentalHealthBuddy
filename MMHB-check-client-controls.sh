#!/usr/bin/env bash
(
  set -euo pipefail
  cd /home/runner/workspace
  python3 -I -S -B - <<'MMHB_CLIENT_CONTROLS_PY'
import hashlib, json, os, signal, stat
from pathlib import Path

ROOT = Path('/home/runner/workspace')
NAMES = ('package.json', 'tsconfig.json', 'vite.config.js', 'vite.config.ts',
         'postcss.config.mjs', 'postcss.config.cjs', '.postcssrc', '.postcssrc.json', '.postcssrc.js')
LIMIT = 128 * 1024
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

class Stop(Exception): pass

def sha(data): return hashlib.sha256(data).hexdigest()
def signature(info):
    return tuple(getattr(info, key) for key in ('st_dev','st_ino','st_size','st_mtime_ns','st_ctime_ns'))

def read_entry(directory, name):
    try: info = os.stat(name, dir_fd=directory, follow_symlinks=False)
    except FileNotFoundError: return {'state':'ABSENT'}, None
    if stat.S_ISLNK(info.st_mode): return {'state':'SYMLINK_NOT_FOLLOWED'}, None
    if not stat.S_ISREG(info.st_mode): return {'state':'NOT_REGULAR_FILE'}, None
    if info.st_size > LIMIT: return {'state':'OVER_SIZE_LIMIT','bytes':info.st_size}, None
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    with os.fdopen(fd, 'rb') as stream:
        opened = os.fstat(stream.fileno())
        if not stat.S_ISREG(opened.st_mode) or signature(opened) != signature(info):
            raise Stop('FILE_CHANGED_BEFORE_READ')
        data = stream.read(LIMIT + 1)
        if len(data) > LIMIT or signature(os.fstat(stream.fileno())) != signature(opened):
            raise Stop('FILE_CHANGED_OR_SIZE_LIMIT')
    return {'state':'REGULAR_FILE','bytes':len(data),'sha256':sha(data)}, data

def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result: raise ValueError('DUPLICATE_JSON_KEY')
        result[key] = value
    return result

def json_summary(name, data):
    if name not in ('package.json','tsconfig.json','.postcssrc','.postcssrc.json'):
        return {'interpretation':'NOT_LOADED_OR_EXECUTED'}
    try:
        obj = json.loads(data.decode('utf-8-sig'), object_pairs_hook=unique_object,
                         parse_constant=lambda value: (_ for _ in ()).throw(ValueError()))
        if not isinstance(obj, dict): raise ValueError()
    except (ValueError, UnicodeError, RecursionError):
        return {'interpretation':'NOT_STRICT_JSON_OBJECT;NOT_A_CONFIG_VALIDITY_VERDICT'}
    known = ('name','version','type','private','scripts','dependencies','devDependencies',
             'optionalDependencies','peerDependencies','workspaces','imports','exports','postcss',
             'browserslist','engines','packageManager','extends','compilerOptions','files',
             'include','exclude','references','plugins')
    result = {'interpretation':'STRICT_JSON_OBJECT_SUMMARY_ONLY',
              'knownFieldsPresent':[key for key in known if key in obj],
              'otherTopLevelFieldCount':len(set(obj)-set(known))}
    if name == 'package.json':
        result['moduleType'] = obj.get('type') if obj.get('type') in ('module','commonjs') else 'ABSENT_OR_OTHER'
        for key in ('dependencies','devDependencies','optionalDependencies','peerDependencies','scripts'):
            if key in obj: result[key+'Count'] = len(obj[key]) if isinstance(obj[key],dict) else 'NON_OBJECT'
        scripts = obj.get('scripts',{})
        result['lifecycleKeysPresent'] = [key for key in ('preinstall','install','postinstall','prepare','prepublish','prepack','postpack')
                                          if isinstance(scripts,dict) and key in scripts]
    if name == 'tsconfig.json':
        result['extendsRootTsconfig'] = obj.get('extends') in ('../tsconfig.json','../tsconfig')
        options = obj.get('compilerOptions',{})
        if isinstance(options,dict):
            allowed = ('allowJs','checkJs','noEmit','strict','skipLibCheck','isolatedModules',
                       'esModuleInterop','resolveJsonModule','allowImportingTsExtensions','verbatimModuleSyntax')
            result['booleanCompilerOptions'] = {key:options[key] for key in allowed if type(options.get(key)) is bool}
            result['otherCompilerOptionCount'] = len(options)-len(result['booleanCompilerOptions'])
    return result

def inspect(root, report=None):
    if report is None: report = {}
    report['lastCheckedPath'] = 'WORKSPACE_ROOT'
    rootfd = os.open(root, DIR_FLAGS)
    clientfd = None
    try:
        report['lastCheckedPath'] = 'client'
        clientfd = os.open('client', DIR_FLAGS, dir_fd=rootfd)
        def snapshot():
            values = {}
            for prefix, fd in (('',rootfd),('client/',clientfd)):
                for name in NAMES:
                    report['lastCheckedPath'] = prefix+name
                    values[prefix+name] = read_entry(fd,name)
            return values
        before = snapshot()
        found, absent = [], []
        for name in NAMES:
            meta,data = before['client/'+name]
            if meta['state'] == 'ABSENT': absent.append('client/'+name); continue
            rootmeta,_ = before[name]
            entry = {'path':'client/'+name, **meta, 'rootCounterpart':rootmeta,
                     'sameBytesAsRoot':data == before[name][1] if data is not None and before[name][1] is not None else None}
            if data is not None: entry['jsonSummary'] = json_summary(name,data)
            found.append(entry)
        after = snapshot()
        if before != after: raise Stop('CHECKED_FILES_CHANGED_DURING_INSPECTION')
        info = os.stat('client',dir_fd=rootfd,follow_symlinks=False)
        if not stat.S_ISDIR(info.st_mode) or (info.st_dev,info.st_ino)!=(os.fstat(clientfd).st_dev,os.fstat(clientfd).st_ino):
            raise Stop('CLIENT_DIRECTORY_CHANGED')
        unsupported = [path for path,(meta,_) in before.items() if meta['state'] not in ('ABSENT','REGULAR_FILE')]
        report.pop('lastCheckedPath', None)
        return {'checkedClientNames':len(NAMES),'presentClientControls':found,'absentClientControls':absent,
                'additionalControlCount':len(found),'requiresFileTypeOrSizeReview':unsupported,
                'checkedBytesAndPresenceStable':True,'allPresentControlsHashed':not unsupported}
    finally:
        if clientfd is not None: os.close(clientfd)
        os.close(rootfd)

def main():
    result = {'commandId':'MMHB_CLIENT_BUILD_CONTROL_INVENTORY','status':'STOPPED','releaseDecision':'NO_GO',
              'sourceWrites':0,'installRun':False,'testsRun':False,'buildRun':False,'deployed':False,
              'rawContentsPrinted':False,'configCodeExecuted':False,'fullWorkspaceIntegrityVerified':False,
              'nextAction':'RETURN_RESULT_ONLY;KEEP_RECOVERY_PAUSED'}
    def timeout(signum, frame): raise Stop('TIME_LIMIT')
    signal.signal(signal.SIGALRM,timeout); signal.alarm(20)
    try:
        if Path.cwd() != ROOT: raise Stop('WRONG_WORKSPACE')
        result.update(inspect(ROOT,result))
        result['status'] = ('READ_ONLY_CLIENT_CONTROLS_CAPTURED' if result['allPresentControlsHashed']
                            else 'READ_ONLY_CLIENT_CONTROLS_REQUIRE_PATH_REVIEW')
    except Exception as exc:
        result['reason'] = str(exc) if isinstance(exc,Stop) else 'CONTROL_INSPECTION_FAILED'
        result['errorType'] = type(exc).__name__
    finally: signal.alarm(0)
    print('RESULT='+json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='READ_ONLY_CLIENT_CONTROLS_CAPTURED' else 2

if __name__=='__main__': raise SystemExit(main())
MMHB_CLIENT_CONTROLS_PY
)
