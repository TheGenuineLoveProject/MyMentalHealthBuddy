import contextlib
from datetime import datetime, timezone
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

EXPORTER = Path(__file__).with_name('export_mmhb_source.py')
spec = importlib.util.spec_from_file_location('export_mmhb', EXPORTER)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
results = []


def check(label, condition):
    assert condition, label
    results.append(label)


def git(root, *args):
    env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    return subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false',
                           '-c', 'commit.gpgsign=false', '-c', 'user.name=Export Fixture',
                           '-c', 'user.email=fixture@example.invalid', *args],
                          cwd=root, env=env, check=True, capture_output=True).stdout


def write(root, relative, data):
    p = root / relative
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)


def run(root):
    return subprocess.run(['python3', '-I', str(EXPORTER)], cwd=root, capture_output=True, text=True)


check('Backslash paths cannot become Windows traversal entries', not module.eligible('client/src/\\..\\private.js'))
check('Placeholder plus literal secret rejected', module.suspected_secret(b'postgresql://user:${PASSWORD}literal-secret@example.invalid/database'))
check('Exact variable placeholder remains source-safe syntax', not module.suspected_secret(b'postgresql://user:${PASSWORD}@example.invalid/database'))
for relative in sorted(module.BUILD_FILES):
    check('Required build input selected: ' + relative, module.eligible(relative))
for relative in ['vendor/braces/index.js', 'vendor/braces/lib/parse.js',
                 'platform/registry/components.json', 'platform/schemas/registry/manifest.json',
                 'platform/clinical-safety/psychopathology-education.taxonomy.json',
                 'governance/copyrightScanner.mjs', 'client/public/icons/mark.svg',
                 'client/public/fonts/example.woff2', 'client/src/i18n/en.json']:
    check('Static build dependency selected: ' + relative, module.eligible(relative))
for relative in ['vendor/other-package/index.js', 'vendor/braces/node_modules/dependency/index.js',
                 'client/public/.env.production', 'client/public/uploads/photo.jpg',
                 'platform/customer-records.json', 'content/publishing/drafts/private-list.csv',
                 'server/data/customer-records.json', 'server/db/production-dump.sql']:
    check('Unselected dependency/private path excluded: ' + relative, not module.eligible(relative))
for relative in sorted(module.OPERATIONAL_STATE_FILES):
    check('Mutable operational state excluded: ' + relative, not module.eligible(relative))


with tempfile.TemporaryDirectory(prefix='mmhb-export-fixture-') as temporary:
    root = Path(temporary) / 'project with spaces'
    root.mkdir()
    git(root, 'init', '--quiet')
    write(root, 'package.json', b'{"name":"synthetic-export-fixture"}\n')
    write(root, 'client/src/WeeklyReflection.jsx', b'export default "before";\n')
    write(root, 'server/app.mjs', b'// Synthetic source fixture; never executed.\n')
    build_bytes = {}
    for relative in sorted(module.BUILD_FILES):
        content = b'{"synthetic_build_fixture":true}\n' if relative.endswith('.json') else b'/* synthetic build fixture, never executed */\n'
        build_bytes[relative] = content
        write(root, relative, content)
    write(root, 'vendor/braces/lib/parse.js', b'// Synthetic local vendor source\n')
    write(root, 'platform/schemas/registry/manifest.json', b'{"synthetic_schema_fixture":true}\n')
    write(root, 'client/public/icons/test.svg', b'<svg xmlns="http://www.w3.org/2000/svg"/>\n')
    write(root, 'client/src/removed.ts', b'export const removed = true;\n')
    write(root, 'scripts/check.sh', b'#!/bin/sh\nexit 0\n')
    (root/'scripts/check.sh').chmod(0o755)
    write(root, 'docs/weekly-retry-and-late-response-continuation.md', b'Synthetic evidence, not app acceptance.\n')
    write(root, 'server/data/records.json', b'{"synthetic_private_canary":"do not collect"}')
    for relative in sorted(module.OPERATIONAL_STATE_FILES):
        write(root, relative, b'{"synthetic_operational_state":"do not collect"}\n')
    write(root, '.env', b'FIXTURE_PASSWORD=do-not-export-this-fake-value\n')
    write(root, 'client/src/.env.local', b'FIXTURE_TOKEN=do-not-export\n')
    write(root, 'client/src/node_modules/nested.js', b'// should be omitted\n')
    write(root, 'server/backups/database.sql', b'-- synthetic backup; not source\n')
    write(root, 'server/production-dump.sql', b'-- synthetic private snapshot; not migration source\n')
    write(root, 'server/migrations/001.sql', b'CREATE TABLE synthetic_fixture(id integer);\n')
    write(root, 'private/patients/example/AGENTS.md', b'Synthetic private path; must be omitted\n')
    write(root, 'vite.config.backup', b'Synthetic backup config; must be omitted\n')
    write(root, '.gitignore', b'client/src/ignored.ts\n')
    git(root, 'add', '.')
    git(root, 'commit', '--quiet', '-m', 'Disposable exporter fixture')
    exact='  export const draft = "Unicode 🪷 é 漢字";\n\t// trailing whitespace  \n\n'.encode()
    write(root, 'client/src/WeeklyReflection.jsx', exact)
    write(root, 'client/src/new.ts', b'export const newSource = true;\n')
    write(root, 'client/src/ignored.ts', b'// deliberately ignored source\n')
    write(root, 'Content_Drafts.json', b'{"review_pack":"excluded"}')
    write(root, 'START_HERE.md', b'Uploaded planning pack\n')
    (root/'client/src/removed.ts').unlink()
    head_before=git(root,'rev-parse','HEAD')
    index_before=hashlib.sha256((root/'.git/index').read_bytes()).hexdigest()
    first=run(root)
    check('Exporter runs from a project path containing spaces', first.returncode==0)
    archive=next(root.glob('MMHB_Source_Handoff_*.zip'))
    with zipfile.ZipFile(archive) as z:
        manifest=json.loads(z.read('SOURCE_HANDOFF.json'))
        members=set(z.namelist())
        check('Current tracked Unicode/whitespace bytes preserved', z.read('source/client/src/WeeklyReflection.jsx')==exact)
        check('Explicit build inputs retain exact bytes', all(z.read('source/'+name)==data for name,data in build_bytes.items()))
        check('Local vendor, registry schema and public source assets included', all('source/'+name in members for name in ['vendor/braces/lib/parse.js', 'platform/schemas/registry/manifest.json', 'client/public/icons/test.svg']))
        check('Build-input presence metadata is bounded and truthful', manifest['required_build_inputs_not_collected']==[] and manifest['required_local_vendor_source_present'] is True and any('not runtime closure' in limit for limit in manifest['limits']))
        check('Nonignored untracked source preserved', 'source/client/src/new.ts' in members)
        check('Uploaded pack files excluded', 'source/Content_Drafts.json' not in members and 'source/START_HERE.md' not in members)
        check('Nested credentials and dependencies excluded', not any('.env' in n or 'node_modules' in n for n in members))
        check('Runtime JSON and backup omitted', 'source/server/data/records.json' not in members and 'source/server/backups/database.sql' not in members)
        check('Publishing registry included but mutable publishing state omitted', 'source/content/publishing/publishingRegistry.json' in members and all('source/'+name not in members for name in module.OPERATIONAL_STATE_FILES))
        check('Operational-state omission policy explicit', manifest['operational_state_files_not_collected']==sorted(module.OPERATIONAL_STATE_FILES) and any('Mutable publishing state' in limit for limit in manifest['limits']))
        check('SQL migration retained and arbitrary dump excluded', 'source/server/migrations/001.sql' in members and 'source/server/production-dump.sql' not in members)
        check('Instructions outside source scope and backup config omitted', 'source/private/patients/example/AGENTS.md' not in members and 'source/vite.config.backup' not in members)
        check('Excluded private filenames not disclosed in manifest', 'excluded_paths' not in manifest and 'private/patients' not in z.read('SOURCE_HANDOFF.json').decode())
        check('Deleted tracked source recorded', 'client/src/removed.ts' in manifest['selected_missing_files'])
        check('Ignored source limitation explicit', 'source/client/src/ignored.ts' not in members and any('Ignored files' in s for s in manifest['limits']))
        check('Every recorded hash matches exact archive bytes', all(hashlib.sha256(z.read('source/'+e['path'])).hexdigest()==e['sha256'] for e in manifest['entries']))
        inventory=json.dumps(manifest['entries'],ensure_ascii=True,sort_keys=True,separators=(',',':')).encode()
        check('Documented inventory hash reproduced', hashlib.sha256(inventory).hexdigest()==manifest['inventory_sha256'])
        check('Executable mode retained', (z.getinfo('source/scripts/check.sh').external_attr >> 16) & 0o777 == 0o755)
        check('ZIP integrity and safe member names', z.testzip() is None and all(not n.startswith('/') and '..' not in Path(n).parts for n in members))
    check('Git HEAD and index untouched', git(root,'rev-parse','HEAD')==head_before and hashlib.sha256((root/'.git/index').read_bytes()).hexdigest()==index_before)
    check('Existing source untouched', (root/'client/src/WeeklyReflection.jsx').read_bytes()==exact)
    check('ZIP owner-only permissions', archive.stat().st_mode & 0o777 == 0o600)
    before_archives=set(root.glob('*.zip'))
    original_html=(root/'client/index.html').read_bytes()
    (root/'client/index.html').unlink()
    collected=run(root)
    missing_packet=next(iter(set(root.glob('*.zip'))-before_archives))
    with zipfile.ZipFile(missing_packet) as z:
        metadata=json.loads(z.read('SOURCE_HANDOFF.json'))
        check('Missing required build source is reported explicitly', collected.returncode==0 and 'client/index.html' in metadata['required_build_inputs_not_collected'] and 'client/index.html' in metadata['selected_missing_files'])
    write(root,'client/index.html',original_html)
    before_archives=set(root.glob('*.zip'))
    original_schema=(root/'server/db/schema.canonical.sql').read_bytes()
    schema_canary='github_pat_'+'A'*60
    write(root,'server/db/schema.canonical.sql',('-- synthetic canary '+schema_canary+'\n').encode())
    collected=run(root)
    flagged_packet=next(iter(set(root.glob('*.zip'))-before_archives))
    with zipfile.ZipFile(flagged_packet) as z:
        metadata=json.loads(z.read('SOURCE_HANDOFF.json'))
        check('Required build resource still obeys credential omission', collected.returncode==0 and 'server/db/schema.canonical.sql' in metadata['required_build_inputs_not_collected'] and any(e['path']=='server/db/schema.canonical.sql' for e in metadata['credential_flagged_files']) and 'source/server/db/schema.canonical.sql' not in z.namelist())
        check('Flagged build resource bytes are never disclosed', schema_canary not in collected.stdout+collected.stderr and all(schema_canary.encode() not in z.read(name) for name in z.namelist()))
    check('Credential omission never rewrites a required build resource',(root/'server/db/schema.canonical.sql').read_bytes()==('-- synthetic canary '+schema_canary+'\n').encode())
    write(root,'server/db/schema.canonical.sql',original_schema)
    before_archives=set(root.glob('*.zip'))
    (root/'client/src/symlink.jsx').symlink_to(root/'.env')
    rejected=run(root)
    check('Selected symlink rejected without a new ZIP', rejected.returncode!=0 and 'symlink' in rejected.stderr and set(root.glob('*.zip'))==before_archives)
    (root/'client/src/symlink.jsx').unlink()
    secret='ghp_'+'A'*40
    write(root,'client/src/suspect.js',('export const token="'+secret+'";\n').encode())
    secret_bytes=(root/'client/src/suspect.js').read_bytes()
    collected=run(root)
    check('Flagged source no longer blocks a partial ZIP', collected.returncode==0 and 'helper v4' in collected.stdout)
    partial=next(iter(set(root.glob('*.zip'))-before_archives))
    with zipfile.ZipFile(partial) as z:
        metadata=json.loads(z.read('SOURCE_HANDOFF.json'))
        check('Entire flagged source is absent from ZIP', 'source/client/src/suspect.js' not in z.namelist())
        check('Omission path and reason recorded without secret or content hash', metadata['credential_flagged_files']==[{'path':'client/src/suspect.js','reason':'common credential pattern; entire file omitted'}] and secret not in z.read('SOURCE_HANDOFF.json').decode() and not any(e['path']=='client/src/suspect.js' for e in metadata['entries']))
        check('Partial scope remains explicit', metadata['collector_version']==4 and metadata['credential_flagged_file_count']==1 and any('partial packet' in s for s in metadata['limits']))
        check('Secret value absent from every member and output', secret not in collected.stdout+collected.stderr and all(secret.encode() not in z.read(n) for n in z.namelist()))
        check('Partial ZIP still preserves exact requested source', z.read('source/client/src/WeeklyReflection.jsx')==exact and z.testzip() is None)
    check('Flagged original remains unchanged', (root/'client/src/suspect.js').read_bytes()==secret_bytes)
    before_archives=set(root.glob('*.zip'))
    (root/'client/src/suspect.js').unlink()
    local_url='postgresql://fixture_owner:synthetic-local-secret@localhost/fixture'
    write(root,'server/local_config.mjs',('export const db="'+local_url+'";\n').encode())
    jwt_canary='eyJ'+'a'*9+'.'+'b'*12+'.'+'c'*12
    shell_bytes=('#!/bin/sh\nfixture="'+jwt_canary+'"\n').encode()
    write(root,'scripts/check-contract-routes.sh',shell_bytes)
    collected=run(root)
    check('Screenshot path with a token-shaped literal permits a partial ZIP', collected.returncode==0 and 'Credential-flagged files omitted: 2' in collected.stdout)
    partial=next(iter(set(root.glob('*.zip'))-before_archives))
    with zipfile.ZipFile(partial) as z:
        metadata=json.loads(z.read('SOURCE_HANDOFF.json'))
        check('All flagged files omitted rather than stopping at first match', {e['path'] for e in metadata['credential_flagged_files']}=={'server/local_config.mjs','scripts/check-contract-routes.sh'} and 'source/server/local_config.mjs' not in z.namelist() and 'source/scripts/check-contract-routes.sh' not in z.namelist())
        check('Local hostname cannot exempt a password from omission', local_url not in collected.stdout+collected.stderr and all(local_url.encode() not in z.read(n) for n in z.namelist()))
        check('Token-shaped shell literal is never disclosed', jwt_canary not in collected.stdout+collected.stderr and all(jwt_canary.encode() not in z.read(n) for n in z.namelist()))
    check('Original contract script remains unchanged', (root/'scripts/check-contract-routes.sh').read_bytes()==shell_bytes)
    check('Collector performs no source or Git mutation after omissions', git(root,'rev-parse','HEAD')==head_before and hashlib.sha256((root/'.git/index').read_bytes()).hexdigest()==index_before and (root/'client/src/WeeklyReflection.jsx').read_bytes()==exact)
    before_archives=set(root.glob('*.zip'))
    (root/'server/local_config.mjs').unlink()
    (root/'scripts/check-contract-routes.sh').unlink()
    original_package=(root/'package.json').read_bytes()
    write(root,'package.json',('{"name":"synthetic","token":"'+secret+'"}\n').encode())
    rejected=run(root)
    check('Flagged required manifest fails with no new ZIP or secret exposure', rejected.returncode!=0 and 'Required package.json' in rejected.stderr and secret not in rejected.stdout+rejected.stderr and set(root.glob('*.zip'))==before_archives)
    write(root,'package.json',original_package)
    oldcwd=Path.cwd()
    os.chdir(root)
    saved_git=module.git
    count=[0]
    def changing_git(*args):
        value=saved_git(*args)
        if args==('rev-parse','HEAD'):
            count[0]+=1
            if count[0]==2:
                write(root,'client/src/WeeklyReflection.jsx',b'// concurrent new edit\n')
        return value
    module.git=changing_git
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            module.main()
        raise AssertionError('Expected concurrent-edit rejection')
    except RuntimeError as error:
        check('Concurrent source edit rejects collection', 'changed during collection' in str(error) and set(root.glob('*.zip'))==before_archives)
    finally:
        module.git=saved_git
        write(root,'client/src/WeeklyReflection.jsx',exact)
    saved_datetime=module.datetime
    fixed=datetime(2026,10,10,4,0,0,tzinfo=timezone.utc)
    class FixedTime:
        @staticmethod
        def now(tz): return fixed
    module.datetime=FixedTime
    try:
        with contextlib.redirect_stdout(io.StringIO()): module.main()
        fixed_archive=next(root.glob('MMHB_Source_Handoff_20261010T040000000000Z_*.zip'))
        oldbytes=fixed_archive.read_bytes()
        try:
            with contextlib.redirect_stdout(io.StringIO()): module.main()
            raise AssertionError('Expected exclusive-create rejection')
        except FileExistsError:
            check('Preexisting archive is never overwritten or removed', fixed_archive.exists() and fixed_archive.read_bytes()==oldbytes)
    finally:
        module.datetime=saved_datetime
        os.chdir(oldcwd)

print(json.dumps({'scope':'synthetic source-collector checks; not application acceptance', 'passed':len(results), 'cases':results}, indent=2))
