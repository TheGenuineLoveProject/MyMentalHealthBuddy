"""Guarded offline XML integration for the reviewed owner/account source.

Only package-lock.json and four installed package directories may change.
Run combined application qualification separately before release.
"""
import argparse, base64, fcntl, hashlib, json, os, pathlib, re, shutil, stat, subprocess, sys, tempfile
from urllib.parse import urlsplit

PACKAGE_SHA = "a2f189e3abc52533e9e02ebbf32788f713074bd8dc581d642a5a393466949e12"
BEFORE = "fb7c2647c102f326739c170475eb32469b984648cda7114a2050c87639023345"
AFTER = "2a9881c946c5621554ff5244621f13df820379a0dd07b3b2f8423ec4cdfdf0f4"
REVIEWED_HEAD = "b665534d63b331be84321520a20e3842cc67cf70"
CHANGES = {"@nodable/entities": ("3.0.0", "3.1.0"), "fast-xml-parser": ("5.11.0", "5.12.0"),
           "is-unsafe": ("2.0.2", "2.0.3"), "strnum": ("2.4.2", "2.5.1")}
EXPECTED = {"@nodable/entities":"3.1.0", "anynum":"1.0.1", "fast-xml-builder":"1.3.1",
            "fast-xml-parser":"5.12.0", "is-unsafe":"2.0.3", "path-expression-matcher":"1.6.2",
            "strnum":"2.5.1", "xml-naming":"0.3.0"}
ACCOUNT_SOURCE = {'client/src/pages/account/Sessions.jsx': 'ee009be01280f00c7d5b6e5babf745dd071a94ad736e1c07f2ccd4c24929d676', 'server/routes/account.mjs': 'c47829aa319c58aa9ad74d336e958db958a0a364feabc83e3e7a7a92de0589f3', 'scripts/security/verify-auth-session-contracts.mjs': '7616c2705e1c4bec44d187fc3a533ea6f3d33b92c6ac8f5cab5cd27ee004bb8d', 'tests/security/account-lifecycle-postgres.mjs': '9ea37e3ebb8ceb17c5202f10b1b610fd6d0e1070fbf0f54618ee9268dd83d284', 'client/src/pages/Settings.jsx': 'aae1d5001b4b7c4ebba96249051bb26a4a83417ddcc554b78d393ad519a4d668', 'client/src/lumi-memory/components/MemorySettingsPanel.tsx': '5db318d3364324472d921fdbd788edc6e84b6c9fd4ee19d26f26adf89b7f3979', 'client/src/lumi-memory/components/MemoryTransparencyView.tsx': '79400488bac3780aca85ee01924e9d459b6ac0bd1a6a8ac2457a8dbbd7a0dc10', 'client/src/pages/account/DeleteAccount.jsx': 'd19ff3bddd850df8a3f1dee369291238b96094523d2e3cb947bff849bd5a3cb9', 'client/src/components/ReturnLoop.jsx': 'ed823d6f843932fde22dc617e25d57842ceaee0090067e16dd08dd033040c2b5'}
PROTECTED = list(dict.fromkeys(["package.json", *ACCOUNT_SOURCE, "server/middleware/requestId.mjs",
    "server/routes/contact.mjs", "server/routes/newsletter.mjs", "server/routes/leads.mjs", "vendor/braces/package.json"]))
JS = '\nconst assert = require(\'node:assert/strict\');\nconst fs = require(\'node:fs\');\nconst path = require(\'node:path\');\nconst { createRequire } = require(\'node:module\');\nconst { spawnSync } = require(\'node:child_process\');\nconst root = process.argv[1], expected = JSON.parse(process.argv[2]);\nconst req = createRequire(path.join(root, \'package.json\'));\nfor (const [name, version] of Object.entries(expected)) {\n  const dir = path.join(root, \'node_modules\', name);\n  const pkg = JSON.parse(fs.readFileSync(path.join(dir, \'package.json\'), \'utf8\'));\n  assert.equal(pkg.version, version, name);\n  const owner = createRequire(path.join(dir, \'package.json\'));\n  for (const dependency of Object.keys(pkg.dependencies || {})) {\n    assert.ok(Object.hasOwn(expected, dependency), \'Unexpected dependency: \' + dependency);\n    const found = owner.resolve.paths(dependency).map(p => path.join(p, dependency))\n      .find(p => fs.existsSync(path.join(p, \'package.json\')));\n    assert.ok(found, \'Missing dependency: \' + dependency);\n    assert.equal(fs.realpathSync(found), fs.realpathSync(path.join(root, \'node_modules\', dependency)));\n  }\n}\nif (process.argv[3] === \'application\') {\n  const storage = path.join(root, \'node_modules/@google-cloud/storage/package.json\');\n  assert.ok(fs.existsSync(storage), \'Storage owner missing\');\n  assert.equal(createRequire(storage).resolve(\'fast-xml-parser\'), req.resolve(\'fast-xml-parser\'));\n}\nconst { XMLParser, XMLBuilder, XMLValidator } = req(\'fast-xml-parser\');\nassert.deepEqual(new XMLParser().parse(\'<ListBucketResult><Contents><Key>a&amp;b.txt</Key><Size>12</Size></Contents><Contents><Key>z.txt</Key><Size>0</Size></Contents><IsTruncated>false</IsTruncated></ListBucketResult>\'),\n  {ListBucketResult:{Contents:[{Key:\'a&b.txt\',Size:12},{Key:\'z.txt\',Size:0}],IsTruncated:false}});\nassert.deepEqual(new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false}).parse(\'<s:Item xmlns:s="urn:test" id="001"><s:Value>0004</s:Value></s:Item>\'),\n  {Item:{Value:\'0004\',\'@_id\':\'001\'}});\nassert.deepEqual(new XMLParser({htmlEntities:true}).parse(\'<root><text><![CDATA[a < b]]></text><emoji>&#x1F49C;</emoji></root>\'),\n  {root:{text:\'a < b\',emoji:\'\\u{1F49C}\'}});\nassert.deepEqual(new XMLParser({stopNodes:[\'root.raw\']}).parse(\'<root><raw><raw>inner</raw><b>x</b></raw></root>\'),\n  {root:{raw:\'<raw>inner</raw><b>x</b>\'}});\nconst data = {root:{value:\'a & b\',count:42}}, xml = new XMLBuilder().build(data);\nassert.equal(XMLValidator.validate(xml), true);\nassert.deepEqual(new XMLParser().parse(xml), data);\nconst probe = `const {createRequire}=require(\'node:module\');\nconst req=createRequire(${JSON.stringify(path.join(root,\'package.json\'))});\ntry {new (req(\'fast-xml-parser\').XMLParser)({stopNodes:[\'stop\']}).parse(\'<stop>\'+\'<a \'.repeat(100000)); process.exitCode=2;}\ncatch(e) {if(!/Unexpected end/.test(e.message)) throw e; console.log(\'REJECTED\');}`;\nconst result = spawnSync(process.execPath, [\'-e\', probe], {\n  cwd:root, env:process.env, encoding:\'utf8\', timeout:5000, killSignal:\'SIGKILL\'\n});\nassert.equal(result.error, undefined);\nassert.equal(result.status, 0);\nassert.equal(result.stdout.trim(), \'REJECTED\');\nconsole.log(\'XML_TESTS=PASS; versions, resolution, storage XML, attributes, entities, stopNodes, roundtrip, bounded malformed input\');\n'

def need(ok, message):
    if not ok: raise RuntimeError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def read(path):
    need(stat.S_ISREG(path.lstat().st_mode), 'Not a regular file: ' + str(path))
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), 'rb') as f:
        first = os.fstat(f.fileno())
        need(stat.S_ISREG(first.st_mode), 'Not a regular file: ' + str(path))
        data = f.read(16 * 1024 * 1024 + 1)
        last = os.fstat(f.fileno())
    signature = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
    need(len(data) == first.st_size <= 16 * 1024 * 1024 and
         signature(first) == signature(last) == signature(path.lstat()), 'File changed: ' + str(path))
    return data

def directory(path):
    need(path.is_dir() and not path.is_symlink(), 'Ordinary directory required: ' + str(path))

def tree(path):
    directory(path)
    entries = {}
    for p in sorted(path.rglob('*')):
        key = str(p.relative_to(path))
        if p.is_symlink(): entries[key] = ['link', os.readlink(p)]
        elif p.is_file(): entries[key] = ['file', sha(read(p)), stat.S_IMODE(p.stat().st_mode)]
        else: need(p.is_dir(), 'Unexpected package file: ' + str(p))
    return sha(json.dumps(entries, sort_keys=True).encode())

def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)

def write(path, data, mode=0o600):
    with path.open('xb') as f:
        f.write(data); f.flush(); os.fchmod(f.fileno(), mode); os.fsync(f.fileno())

def atomic(path, data, mode):
    fd, name = tempfile.mkstemp(prefix='.mmhb-xml-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data); f.flush(); os.fchmod(f.fileno(), mode); os.fsync(f.fileno())
        os.replace(name, path); sync_dir(path.parent)
    finally:
        if os.path.exists(name): os.unlink(name)

def exemption_manifest(value, root):
    if value is None: return None
    if isinstance(value, pathlib.Path): value = json.loads(read(value))
    need(isinstance(value, dict) and set(value) == {'schema','root','processes'}, 'Invalid process exemption manifest')
    need(value['schema'] == 'MMHB_NON_APPLICATION_PROCESS_EXEMPTIONS_V1' and value['root'] == str(root), 'Process exemption root/schema mismatch')
    need(isinstance(value['processes'], list), 'Invalid process exemption entries')
    seen = set()
    for entry in value['processes']:
        need(isinstance(entry, dict) and set(entry) == {'pid','startTicks','cwd','cmdlineSha256'}, 'Invalid process exemption identity')
        need(type(entry['pid']) is int and entry['pid'] > 0 and entry['pid'] not in seen, 'Invalid or duplicate exempt PID')
        seen.add(entry['pid'])
        need(isinstance(entry['startTicks'], str) and bool(re.fullmatch('[0-9]+', entry['startTicks'])), 'Invalid process start ticks')
        need(isinstance(entry['cwd'], str) and pathlib.Path(entry['cwd']).is_absolute(), 'Invalid process cwd')
        need(isinstance(entry['cmdlineSha256'], str) and bool(re.fullmatch('[0-9a-f]{64}', entry['cmdlineSha256'])), 'Invalid command identity')
    return value

def process_identity(pid, proc_root):
    process = proc_root/str(pid)
    def start_ticks():
        text=(process/'stat').read_text()
        boundary=text.rfind(') ')
        need(boundary > 0 and int(text.split(' ',1)[0]) == pid, 'Invalid process stat identity')
        fields=text[boundary+2:].split()
        need(len(fields)>19 and fields[19].isdigit(), 'Invalid process start ticks')
        return fields[19]
    first=start_ticks()
    cwd=str((process/'cwd').resolve(strict=True))
    command=(process/'cmdline').read_bytes()
    executable=(process/'exe').resolve(strict=True).name
    need(first == start_ticks() and cwd == str((process/'cwd').resolve(strict=True))
         and command == (process/'cmdline').read_bytes(), 'Process changed during inspection')
    return {'pid':pid,'startTicks':first,'cwd':cwd,'cmdlineSha256':sha(command)},command,executable

def application_command(command):
    # Never exempt the actual source or packaged application, including relative
    # path spellings with redundant separators or dot segments.
    for argument in command.decode('utf8','replace').split('\0'):
        normalized=os.path.normpath(argument.replace('\\','/'))
        if normalized in ('server/app.mjs','dist/server.mjs') or normalized.endswith(('/server/app.mjs','/dist/server.mjs')):return True
    return bool(re.search(r'(?:^|[\s/])(?:server/+app|dist/+server)\.mjs(?:$|[\s\x00])',command.decode('utf8','replace')))

def application_process(identity, command, root):
    if application_command(command):return True
    # The owner's start/dev npm launcher is part of the application, while
    # independently inspected mockup-service launchers have a different cwd.
    text=command.decode('utf8','replace').replace('\0',' ')
    return identity['cwd'] == str(root) and bool(re.search(r'(?:^|[/\s])(?:npm|npm-cli\.js)\s+(?:run\s+)?(?:dev|start)(?:\s|$)',text))

def root_application_entrypoint(identity, command, root):
    # cwd alone is insufficient: Node can launch this app by absolute path from
    # its parent directory. Compare against this root, not another app's suffix.
    targets={(root/'server/app.mjs').resolve(),(root/'dist/server.mjs').resolve()}
    cwd=pathlib.Path(identity['cwd'])
    for argument in command.decode('utf8','replace').split('\0'):
        if not argument or argument.startswith('-'):continue
        candidate=pathlib.Path(argument)
        if not candidate.is_absolute():candidate=cwd/candidate
        try:
            if candidate.resolve() in targets:return True
        except (OSError,RuntimeError):continue
    return False

def absolute_root_entrypoint(command, root):
    # This check deliberately needs no cwd: deleted/unreadable cwd must never
    # hide an explicit owner application argument.
    targets={(root/'server/app.mjs').resolve(),(root/'dist/server.mjs').resolve()}
    for argument in command.decode('utf8','replace').split('\0'):
        candidate=pathlib.Path(argument)
        if argument and candidate.is_absolute():
            try:
                if candidate.resolve() in targets:return True
            except (OSError,RuntimeError):continue
    return False

def stopped(root, exemptions=None, *, proc_root=None):
    proc_root=pathlib.Path('/proc') if proc_root is None else proc_root
    if not proc_root.is_dir():
        need(not exemptions or not exemptions['processes'], 'Cannot verify process exemptions without /proc')
        return
    approved={}
    for expected in (exemptions or {}).get('processes',[]):
        try: identity,command,executable=process_identity(expected['pid'],proc_root)
        except (OSError,RuntimeError,ValueError):raise RuntimeError('Exempt process is missing or changed; PID='+str(expected['pid']))
        need(identity == expected,'Exempt process identity mismatch; PID='+str(expected['pid']))
        need(not application_process(identity,command,root),'Application process cannot be exempted; PID='+str(expected['pid']))
        cwd=pathlib.Path(identity['cwd'])
        need(executable in ('node','nodejs') and (cwd == root or root in cwd.parents),'Exemption is not a workspace Node process')
        approved[expected['pid']]=expected
    seen_approved=set()
    for process in proc_root.iterdir():
        if not process.name.isdigit():continue
        pid=int(process.name)
        # Inspect executable/argv independently before resolving cwd. This
        # produces an application refusal even when its cwd has been deleted.
        try:
            early_command=(process/'cmdline').read_bytes()
            early_executable=(process/'exe').resolve(strict=True).name
        except (OSError,RuntimeError,ValueError):
            early_command=b'';early_executable=None
        if early_executable in ('node','nodejs'):
            need(not absolute_root_entrypoint(early_command,root),'Stop owner application process before changing installed packages; PID='+str(pid))
        try: identity,command,executable=process_identity(pid,proc_root)
        except (OSError,RuntimeError,ValueError):
            need(pid not in approved,'Exempt process changed during scan; PID='+str(pid))
            try: owner_uid=process.stat().st_uid
            except (FileNotFoundError,ProcessLookupError):continue  # actually vanished
            except OSError:
                raise RuntimeError('Cannot establish process ownership; PID='+str(pid))
            # An inaccessible other-user process can be skipped, but a live
            # same-user process with unknown cwd/executable must fail closed.
            need(owner_uid != os.getuid(),'Cannot verify existing same-owner process identity; PID='+str(pid))
            continue
        cwd=pathlib.Path(identity['cwd'])
        if executable in ('node','nodejs'):
            need(not root_application_entrypoint(identity,command,root),'Stop owner application process before changing installed packages; PID='+str(pid))
        if executable in ('node','nodejs') and (cwd == root or root in cwd.parents):
            need(pid in approved,'Stop workspace Node/npm processes before changing installed packages; PID='+str(pid))
            need(identity == approved[pid] and not application_process(identity,command,root),'Exempt process changed or became the application; PID='+str(pid))
            seen_approved.add(pid)
    need(seen_approved == set(approved),'Exempt process disappeared during scan')


def verify_head(root, expected_head):
    if expected_head is None: return
    need(bool(re.fullmatch('[0-9a-f]{40}', expected_head)), 'Invalid expected HEAD')
    env = {'PATH': os.environ.get('PATH', ''), 'GIT_OPTIONAL_LOCKS':'0', 'GIT_CONFIG_NOSYSTEM':'1'}
    actual = subprocess.check_output(['git', '-c', 'core.fsmonitor=false', 'rev-parse', 'HEAD'],
                                    cwd=root, env=env, text=True, timeout=20).strip()
    need(actual == expected_head, 'Owner HEAD changed; no installation permitted')

def verify_lock(original, candidate, manifest):
    need(sha(original) in (BEFORE, AFTER) and sha(candidate) == AFTER, 'Lock changed; no installation attempted')
    old, new, package = json.loads(original), json.loads(candidate), json.loads(manifest)
    need(package.get('name') == 'mymentalhealthbuddy', 'Wrong package identity')
    for field in ['dependencies', 'devDependencies', 'optionalDependencies']:
        need(package.get(field, {}) == new['packages'][''].get(field, {}), 'Manifest dependency declarations differ from lock')
    need(package.get('devDependencies', {}).get('braces') == 'file:vendor/braces'
         and package.get('overrides', {}).get('braces') == '$braces'
         and package.get('pnpm', {}).get('overrides', {}).get('braces') == 'file:vendor/braces',
         'Local braces override changed')
    need(new['packages']['node_modules/braces'].get('resolved') == 'vendor/braces'
         and new['packages']['node_modules/braces'].get('link') is True, 'Local braces link changed')
    if sha(original) == BEFORE:
        need({k:v for k,v in old.items() if k != 'packages'} == {k:v for k,v in new.items() if k != 'packages'}, 'Lock metadata changed')
        need(old['packages'].keys() == new['packages'].keys(), 'Lock package paths changed')
        delta = {k for k in old['packages'] if old['packages'][k] != new['packages'][k]}
        need(delta == {'node_modules/'+n for n in CHANGES}, 'Lock change extends beyond four reviewed entries')
        for name,(before,after) in CHANGES.items():
            need((old['packages']['node_modules/'+name]['version'], new['packages']['node_modules/'+name]['version']) == (before,after), 'Unexpected XML upgrade: '+name)
    names, pending = set(), ['fast-xml-parser']
    while pending:
        name = pending.pop()
        if name in names: continue
        need(name in EXPECTED, 'Unexpected XML dependency: '+name)
        entry = new['packages']['node_modules/'+name]
        need(entry['version'] == EXPECTED[name] and not entry.get('hasInstallScript') and not entry.get('link'), 'Unexpected XML package lifecycle/version/link')
        url = urlsplit(entry.get('resolved',''))
        need(url.scheme == 'https' and url.netloc == 'registry.npmjs.org' and not url.query and not url.fragment,
             'XML cache may contain only exact public npm registry packages')
        names.add(name); pending.extend(entry.get('dependencies',{}))
    need(names == set(EXPECTED), 'Unexpected XML dependency graph')
    return new

def verify_cache(cache, lock):
    for name in EXPECTED:
        integrity = lock['packages']['node_modules/'+name]['integrity']
        need(integrity.startswith('sha512-'), 'Unsupported package integrity')
        try: digest = base64.b64decode(integrity[7:], validate=True)
        except ValueError: raise RuntimeError('Invalid package integrity')
        need(len(digest) == 64, 'Invalid package integrity length')
        h = digest.hex(); blob = cache/'_cacache/content-v2/sha512'/h[:2]/h[2:4]/h[4:]
        need(blob.is_file() and blob.resolve() == blob, 'Offline cache entry missing or linked: '+name)
        need(hashlib.sha512(read(blob)).digest() == digest, 'Offline cache integrity mismatch: '+name)

def main(root, stage, cache, *, expected_head=None, process_exemptions=None, node=None, npm=None):
    os.umask(0o077)
    for p in (root, stage, cache): directory(p)
    root, stage, cache = root.resolve(), stage.resolve(), cache.resolve()
    need(root != stage and root not in stage.parents and stage not in root.parents, 'Stage must be outside the application root')
    need(root != cache and root not in cache.parents, 'Offline cache must be outside the application root')
    process_exemptions=exemption_manifest(process_exemptions,root)
    if root == pathlib.Path('/home/runner/workspace'):
        need(expected_head == REVIEWED_HEAD, 'Active owner root requires the reviewed expected HEAD')
    # Serialize every installer for the same application, even with different stages.
    lock_name = '.mmhb-xml-install-' + sha(str(root).encode())[:20] + '.lock'
    fd = os.open(root.parent/lock_name, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'r+b') as guard:
        need(stat.S_ISREG(os.fstat(guard.fileno()).st_mode), 'Invalid installer lock')
        try: fcntl.flock(guard.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: raise RuntimeError('Another XML installer is running')
        return install(root, stage, cache, expected_head=expected_head, process_exemptions=process_exemptions, node=node, npm=npm)

def install(root, stage, cache, *, expected_head=None, process_exemptions=None, node=None, npm=None):
    verify_head(root, expected_head)
    manifest, original = read(root/'package.json'), read(root/'package-lock.json')
    staged_manifest, candidate = read(stage/'package.json'), read(stage/'package-lock.json')
    need(sha(manifest) == PACKAGE_SHA and staged_manifest == manifest, 'Current/staged manifest changed; no installation attempted')
    for name, expected in ACCOUNT_SOURCE.items():
        need(sha(read(root/name)) == expected, 'Reviewed account source changed: '+name)
    lock = verify_lock(original, candidate, manifest)
    protected = {n:read(root/n) for n in PROTECTED}
    need(protected['package.json'] == manifest, 'Manifest changed during preparation')
    for name,expected in ACCOUNT_SOURCE.items():need(sha(protected[name])==expected,'Reviewed account source changed during snapshot: '+name)
    braces = tree(root/'vendor/braces')
    modules = root/'node_modules'; directory(modules); directory(modules/'@nodable')
    paths = {n:modules/n for n in EXPECTED}
    fingerprints = {n:tree(p) for n,p in paths.items()}
    versions = {n:json.loads(read(p/'package.json'))['version'] for n,p in paths.items()}
    for n,version in versions.items():
        need(version in CHANGES[n] if n in CHANGES else version == EXPECTED[n], 'Unexpected installed version: '+n)
    hidden = modules/'.package-lock.json'
    hidden_data = read(hidden) if hidden.exists() or hidden.is_symlink() else None
    mode = stat.S_IMODE((root/'package-lock.json').stat().st_mode)
    node = node or shutil.which('node'); npm = npm or [shutil.which('npm')]
    need(node and npm and all(npm), 'Node or npm unavailable')
    work = pathlib.Path(tempfile.mkdtemp(prefix='mmhb-xml-current-', dir=root.parent))
    print('WORK_AND_BACKUP='+str(work), flush=True)
    (work/'tmp').mkdir(mode=0o700)
    for name in ['empty-user.npmrc','empty-global.npmrc']: write(work/name,b'')
    env = {k:v for k,v in os.environ.items() if k in ('PATH','HOME')}
    env.update({'TMPDIR':str(work/'tmp'), 'CI':'true', 'npm_config_offline':'true',
        'npm_config_ignore_scripts':'true', 'npm_config_audit':'false', 'npm_config_fund':'false',
        'npm_config_update_notifier':'false', 'npm_config_registry':'https://registry.npmjs.org',
        'npm_config_userconfig':str(work/'empty-user.npmrc'), 'npm_config_globalconfig':str(work/'empty-global.npmrc')})
    def run(args, cwd, label, timeout=60):
        log=work/(label+'.log')
        with log.open('wb') as out:
            try: result=subprocess.run(args,cwd=cwd,env=env,stdout=out,stderr=subprocess.STDOUT,timeout=timeout)
            except subprocess.TimeoutExpired: raise RuntimeError('Timed out: '+label+'; log='+str(log))
        need(result.returncode == 0, 'Command failed: '+label+'; inspect rollback status and log='+str(log))
        return log.read_text()
    def tests(at,label,application=False):
        output=run([node,'-e',JS,str(at),json.dumps(EXPECTED),'application' if application else 'fixture'],at,label,25)
        need('XML_TESTS=PASS;' in output,'Missing XML test completion')
        print(output.strip(),flush=True)
    def unchanged():
        verify_head(root,expected_head)
        for n,data in protected.items(): need(read(root/n)==data,'Protected file changed: '+n)
        need(tree(root/'vendor/braces')==braces,'Local braces tree changed')
    need(run([node,'--version'],work,'node-version').strip().startswith('v24.'),'Node 24 required')
    receipt={'packageSha256':PACKAGE_SHA,'lockSha256':AFTER,'installedVersions':EXPECTED,
        'expectedHead':expected_head,'accountSourceSha256':ACCOUNT_SOURCE,
        'processExemptions':process_exemptions, 'exemptionsUsedForMutation':False,
        'protectedFilesUnchanged':True,'localBracesPatchUnchanged':True,'networkAllowed':False,
        'lifecycleScriptsRun':False,'fullApplicationTestsRun':False,'buildRun':False,'deploymentPerformed':False,'runningApplicationVerified':False}
    if sha(original)==AFTER and versions==EXPECTED:
        tests(root,'already-installed-tests',True);unchanged()
        receipt.update(status='ALREADY_INSTALLED_AND_XML_TESTED',applicationRestartRequired=True,backup=None)
        write(work/'receipt.json',(json.dumps(receipt,indent=2)+'\n').encode());print(json.dumps(receipt,indent=2));return receipt
    stopped(root,process_exemptions)
    need(shutil.disk_usage(root).free>100*1024*1024,'Less than 100 MiB free')
    verify_cache(cache,lock)
    fixture=work/'fixture';fixture.mkdir()
    package={'name':'mmhb-offline-xml-check','version':'1.0.0','private':True,'dependencies':{'fast-xml-parser':EXPECTED['fast-xml-parser']}}
    miniature={'name':package['name'],'version':'1.0.0','lockfileVersion':3,'requires':True,
        'packages':{'':{k:v for k,v in package.items() if k!='private'}}}
    miniature['packages'].update({'node_modules/'+n:lock['packages']['node_modules/'+n] for n in sorted(EXPECTED)})
    for name,data in [('package.json',package),('package-lock.json',miniature)]:write(fixture/name,(json.dumps(data,indent=2)+'\n').encode())
    run(npm+['ci','--offline','--ignore-scripts','--no-audit','--no-fund','--no-update-notifier',
        '--install-strategy=hoisted','--cache='+str(cache),'--registry=https://registry.npmjs.org'],fixture,'offline-install',180)
    installed=json.loads(read(fixture/'node_modules/.package-lock.json'))['packages']
    need(set(installed)==set(miniature['packages'])-{''},'Unexpected installed fixture scope')
    for n in EXPECTED:
        key='node_modules/'+n
        need(installed[key]['version']==EXPECTED[n] and installed[key]['integrity']==lock['packages'][key]['integrity'],'Installed XML differs from reviewed lock: '+n)
    tests(fixture,'fixture-tests')
    replacements={n:tree(fixture/'node_modules'/n) for n in CHANGES}
    unchanged();stopped(root,process_exemptions)
    need(read(root/'package-lock.json')==original,'Lock changed during preparation')
    need((read(hidden) if hidden.exists() or hidden.is_symlink() else None)==hidden_data,'Installed metadata changed')
    for n in EXPECTED:need(tree(paths[n])==fingerprints[n],'Installed package changed: '+n)
    write(work/'package.json.before',manifest);write(work/'package-lock.json.before',original)
    if hidden_data is not None:write(work/'hidden-lock.before',hidden_data)
    backup=work/'old-modules';backup.mkdir();sync_dir(work)
    moved,placed,hidden_moved=[],[],False
    try:
        for n in CHANGES:
            saved=backup/n;saved.parent.mkdir(parents=True,exist_ok=True)
            os.rename(paths[n],saved);moved.append(n)
            os.rename(fixture/'node_modules'/n,paths[n]);placed.append(n)
        atomic(root/'package-lock.json',candidate,mode)
        if hidden_data is not None:os.rename(hidden,work/'hidden-lock.saved');hidden_moved=True
        tests(root,'application-xml-tests',True)
        unchanged();need(read(root/'package-lock.json')==candidate,'Final lock mismatch')
        for n in EXPECTED:need(tree(paths[n])==(replacements[n] if n in CHANGES else fingerprints[n]),'Package changed unexpectedly: '+n)
    except BaseException as install_error:
        rollback={'status':'ROLLBACK_INCOMPLETE','originalFailureType':type(install_error).__name__,
            'expectedOriginalLockSha256':sha(original),'backup':str(work)}
        try:
            # os.replace may have succeeded even if atomic() subsequently raised
            # while syncing the directory. Inspect guarded bytes, not a flag set
            # only after atomic() returns; never overwrite an unrelated edit.
            current_lock=read(root/'package-lock.json')
            need(current_lock in (original,candidate),'Concurrent lock edit; manual recovery required')
            if current_lock != original:atomic(root/'package-lock.json',original,mode)
            if hidden_moved:
                need(not hidden.exists() and not hidden.is_symlink(),'Concurrent installed metadata; manual recovery required')
                os.rename(work/'hidden-lock.saved',hidden)
            for n in reversed(moved):
                if n in placed:
                    need(tree(paths[n])==replacements[n],'Concurrent package edit; manual recovery required')
                    rejected=work/'rejected'/n;rejected.parent.mkdir(parents=True,exist_ok=True);os.rename(paths[n],rejected)
                os.rename(backup/n,paths[n])
            need(read(root/'package-lock.json')==original,'Rollback lock verification failed')
            for n in EXPECTED:need(tree(paths[n])==fingerprints[n],'Rollback package verification failed: '+n)
            need((read(hidden) if hidden.exists() or hidden.is_symlink() else None)==hidden_data,'Rollback metadata verification failed')
            rollback.update(status='ROLLBACK_RESTORED_BYTES_VERIFIED',actualLockSha256=sha(read(root/'package-lock.json')),
                xmlPackageTreesRestored=True,hiddenMetadataRestored=True)
            write(work/'rollback-receipt.json',(json.dumps(rollback,indent=2)+'\n').encode())
            print('ROLLBACK=RESTORED_PREVIOUS_XML_PACKAGES_AND_LOCK',flush=True)
        except BaseException as error:
            rollback.update(status='ROLLBACK_INCOMPLETE',rollbackFailureType=type(error).__name__)
            try:
                if not (work/'rollback-receipt.json').exists():write(work/'rollback-receipt.json',(json.dumps(rollback,indent=2)+'\n').encode())
            except BaseException:pass
            print('ROLLBACK=INCOMPLETE; keep app stopped; backup='+str(work)+'; '+str(error),flush=True)
        raise
    receipt.update(status='XML_CURRENT_SOURCE_INSTALL_PASS',backup=str(work),applicationRestartRequired=True,exemptionsUsedForMutation=bool(process_exemptions and process_exemptions['processes']))
    write(work/'receipt.json',(json.dumps(receipt,indent=2)+'\n').encode());sync_dir(work)
    print(json.dumps(receipt,indent=2));return receipt

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=pathlib.Path,required=True)
    parser.add_argument('--stage',type=pathlib.Path,required=True)
    parser.add_argument('--cache',type=pathlib.Path,required=True)
    parser.add_argument('--expected-head')
    parser.add_argument('--process-exemptions',type=pathlib.Path,help='Explicit pinned non-application process identities; never exempts the application server')
    parser.add_argument('--node')
    parser.add_argument('--npm-cli',help='Optional npm CLI JS file run using --node')
    args=parser.parse_args()
    try:
        node=args.node or shutil.which('node')
        npm=[node,args.npm_cli] if args.npm_cli else None
        main(args.root,args.stage,args.cache,expected_head=args.expected_head,process_exemptions=args.process_exemptions,node=node,npm=npm)
    except (Exception,KeyboardInterrupt) as error:
        print('STOP: '+str(error),file=sys.stderr);sys.exit(1)
