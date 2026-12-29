import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

INSTALLER = Path(__file__).with_name('apply_repair.py')
cases = []

def check(name, condition):
    assert condition, name
    cases.append(name)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def setup(parent, name='case'):
    folder = parent/name
    project, kit = folder/'project', folder/'kit'
    project.mkdir(parents=True)
    kit.mkdir()
    (project/'package.json').write_text('{"name":"synthetic-installer-fixture"}\n')
    shutil.copyfile(INSTALLER, kit/'apply_repair.py')
    old, new = b'// synthetic original\n', b'// synthetic reviewed replacement\n'
    entries = []
    for relative in ['client/src/hooks/useAccountDraft.js', 'client/src/context/AuthContext.jsx']:
        target=project/relative
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(old)
        payload=kit/'payload'/relative
        payload.parent.mkdir(parents=True,exist_ok=True)
        payload.write_bytes(new)
        entries.append({'path':relative,'before_sha256':sha(old),'after_sha256':sha(new)})
    added='scripts/security/synthetic-new-test.mjs'
    payload=kit/'payload'/added
    payload.parent.mkdir(parents=True,exist_ok=True)
    payload.write_bytes(new)
    entries.append({'path':added,'before_sha256':None,'after_sha256':sha(new)})
    manifest={'format_version':1,'changes':entries}
    (kit/'PATCH_MANIFEST.json').write_text(json.dumps(manifest))
    return project,kit,old,new,manifest

def run(project,kit,*arguments):
    return subprocess.run([sys.executable,'-I',str(kit/'apply_repair.py'),'--root',str(project),*arguments],capture_output=True,text=True)

with tempfile.TemporaryDirectory(prefix='mmhb-installer-fixture-') as value:
    parent=Path(value)
    project,kit,old,new,m=setup(parent)
    target=project/m['changes'][0]['path']
    target.chmod(0o755)
    preview=run(project,kit)
    check('Default preview is successful and changes no source',preview.returncode==0 and 'PREVIEW_ONLY' in preview.stdout and target.read_bytes()==old)
    check('Default preview creates no backup or new source directory',not (project/'mmhb-codex-backups').exists() and not (project/'scripts').exists())
    applied=run(project,kit,'--apply')
    check('Apply changes exactly the listed targets',applied.returncode==0 and all((project/e['path']).read_bytes()==new for e in m['changes']))
    check('Existing source permissions are preserved',target.stat().st_mode&0o777==0o755)
    backups=list((project/'mmhb-codex-backups').iterdir())
    check('Backup retains exact original source bytes',len(backups)==1 and (backups[0]/m['changes'][0]['path']).read_bytes()==old)
    check('Backup root and source bytes are owner-only',(project/'mmhb-codex-backups').stat().st_mode&0o777==0o700 and (backups[0]/m['changes'][0]['path']).stat().st_mode&0o777==0o600)
    repeated=run(project,kit,'--apply')
    check('Repeated application is a no-op',repeated.returncode==0 and 'ALREADY_APPLIED' in repeated.stdout and list((project/'mmhb-codex-backups').iterdir())==backups)

    project,kit,old,new,m=setup(parent,'upgrade-existing')
    intermediate=b'// previously reviewed intermediate replacement\n'
    entry=m['changes'][0]
    (project/entry['path']).write_bytes(intermediate)
    entry['accepted_before_sha256']=[sha(old),sha(intermediate)]
    m['format_version']=2
    (kit/'PATCH_MANIFEST.json').write_text(json.dumps(m))
    upgraded=run(project,kit,'--apply')
    check('A reviewed intermediate modified file can upgrade to the cumulative result',upgraded.returncode==0 and (project/entry['path']).read_bytes()==new)

    project,kit,old,new,m=setup(parent,'upgrade-added')
    intermediate=b'// previously reviewed intermediate added file\n'
    entry=m['changes'][2]
    target=project/entry['path'];target.parent.mkdir(parents=True);target.write_bytes(intermediate)
    entry['accepted_before_sha256']=[None,sha(intermediate)]
    m['format_version']=2
    (kit/'PATCH_MANIFEST.json').write_text(json.dumps(m))
    upgraded=run(project,kit,'--apply')
    check('A reviewed intermediate added file can upgrade to the cumulative result',upgraded.returncode==0 and target.read_bytes()==new)

    project,kit,old,new,m=setup(parent,'drift')
    changed=project/m['changes'][1]['path']
    changed.write_bytes(b'// legitimate newer change\n')
    refused=run(project,kit,'--apply')
    check('Any source drift stops before all writes',refused.returncode!=0 and (project/m['changes'][0]['path']).read_bytes()==old and changed.read_bytes()==b'// legitimate newer change\n' and not (project/'mmhb-codex-backups').exists())

    project,kit,old,new,m=setup(parent,'collision')
    collision=project/m['changes'][2]['path'];collision.parent.mkdir(parents=True);collision.write_bytes(b'// pre-existing untracked source\n')
    refused=run(project,kit,'--apply')
    check('Different pre-existing added file is preserved',refused.returncode!=0 and collision.read_bytes()==b'// pre-existing untracked source\n' and (project/m['changes'][0]['path']).read_bytes()==old)

    project,kit,old,new,m=setup(parent,'payload')
    (kit/'payload'/m['changes'][0]['path']).write_bytes(b'// changed packet\n')
    refused=run(project,kit,'--apply')
    check('Payload hash mismatch stops before source writes',refused.returncode!=0 and 'integrity' in refused.stderr and (project/m['changes'][0]['path']).read_bytes()==old)

    for name,ancestor in [('symlink-file',False),('symlink-ancestor',True)]:
        project,kit,old,new,m=setup(parent,name)
        outside=parent/(name+'-outside');outside.mkdir();(outside/'file.js').write_bytes(old)
        target=project/m['changes'][0]['path']
        if ancestor:
            shutil.rmtree(target.parent)
            target.parent.symlink_to(outside,target_is_directory=True)
        else:
            target.unlink();target.symlink_to(outside/'file.js')
        refused=run(project,kit,'--apply')
        check(name+' is rejected without external mutation',refused.returncode!=0 and 'symlink' in refused.stderr and (outside/'file.js').read_bytes()==old)

    project,kit,old,new,m=setup(parent,'traversal')
    m['changes'][0]['path']='../outside.js';(kit/'PATCH_MANIFEST.json').write_text(json.dumps(m))
    refused=run(project,kit,'--apply')
    check('Traversal entry is rejected',refused.returncode!=0 and 'Invalid patch path' in refused.stderr and not (project.parent/'outside.js').exists())

    project,kit,old,new,m=setup(parent,'duplicate')
    m['changes'].append(m['changes'][0]);(kit/'PATCH_MANIFEST.json').write_text(json.dumps(m))
    refused=run(project,kit,'--apply')
    check('Duplicate targets are rejected before mutation',refused.returncode!=0 and 'Duplicate' in refused.stderr and (project/m['changes'][0]['path']).read_bytes()==old)

    for name,concurrent in [('rollback',False),('rollback-preserve-concurrent',True)]:
        project,kit,old,new,m=setup(parent,name)
        spec=importlib.util.spec_from_file_location(name.replace('-','_'),kit/'apply_repair.py')
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        original=module.atomic_write;count=[0]
        target=project/m['changes'][0]['path']
        def interrupted(target_arg,data,mode):
            count[0]+=1
            if count[0]==2:
                if concurrent:target.write_bytes(b'// concurrent legitimate edit\n')
                raise OSError('Synthetic write interruption')
            return original(target_arg,data,mode)
        module.atomic_write=interrupted
        previous_argv=sys.argv
        sys.argv=[str(kit/'apply_repair.py'),'--root',str(project),'--apply']
        output=io.StringIO()
        try:
            with contextlib.redirect_stdout(output),contextlib.redirect_stderr(output):
                module.main()
            raise AssertionError('Interruption not raised')
        except OSError:
            pass
        finally:sys.argv=previous_argv
        if concurrent:
            check('Rollback never overwrites a detected concurrent edit',target.read_bytes()==b'// concurrent legitimate edit\n' and 'ROLLBACK_SKIPPED_CHANGED_FILE' in output.getvalue())
        else:
            check('Failed multi-file apply rolls back already changed source',target.read_bytes()==old and (project/m['changes'][1]['path']).read_bytes()==old and not (project/m['changes'][2]['path']).exists())
        check(name+' keeps original backup for manual review',len(list((project/'mmhb-codex-backups').iterdir()))==1)

print(json.dumps({'scope':'synthetic patch-installer safety checks; not application acceptance','passed':len(cases),'cases':cases},indent=2))
