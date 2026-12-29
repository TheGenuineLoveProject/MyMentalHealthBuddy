#!/usr/bin/env bash
(
  set -euo pipefail
  cd /home/runner/workspace
  python3 -I -S -B - <<'MMHB_REVISION_CHECK'
import hashlib, json, os, re, shutil, signal, stat, subprocess
from pathlib import Path

ROOT = Path('/home/runner/workspace')
BASE = '1bb84758325c07db62df23712482bbb83262c62c'
BRANCH = 'mmhb/deploy-ed35be885b6d'
PINS = {
 'package.json':'0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66',
 'package-lock.json':'8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254',
 'pnpm-lock.yaml':'b58e4fb8a51729510d224be88eea4f4807d26cb3f3295f94d15c6750e145947f',
 'client/postcss.config.js':'c14012cb0c28be42b5f7f84ff408983939df2597d4037c5409ee47814fc17b10',
 'vite.config.js':'4b0866ecaacafc2f497010f37c40de9377766f554ca06989efd3ff027a4fff5e',
 'tailwind.config.js':'c36c20564f4f62effe1c5a802804df682d7e4da519d643e99dfde2955569d880',
 'tsconfig.json':'ca65a65cc06d0224dde35f5a8a635fc8f9527770d8c96211ce36b3ebb29548ed',
 'client/src/index.css':'05514d57a4a4071b6e034e15f7f8169fdbdf5a227e0ae3017884e52faeee196e',
 'scripts/security/verify-dependency-patches.mjs':'99796354bf74afc89748c1c4136084bed17c3f1cc3e8fac0585ef094028ae02b',
 'scripts/security/test-braces-patch.mjs':'362332138154feba930aa65d799e927a736ae7f20e3cdec03ca5620655100fc7',
}

def sha(data): return hashlib.sha256(data).hexdigest()
def label(raw):
    text = raw.decode('utf-8', 'replace')
    if (len(text) > 180 or not re.fullmatch(r'[A-Za-z0-9_./+@() -]+', text)
        or re.search(r'(?i)(secret|credential|token|password|\.env|@.+\.)', text)):
        return 'REDACTED_SHA256_' + sha(raw)[:16]
    return text

def changes(raw):
    parts = raw.split(b'\0')
    if parts[-1] != b'' or (len(parts)-1) % 2: raise ValueError('DIFF_FORMAT')
    pairs = [{'change': parts[i].decode('ascii'), 'path': label(parts[i+1])}
             for i in range(0, len(parts)-1, 2)]
    return {'count': len(pairs), 'shown': pairs[:30], 'omitted': max(0,len(pairs)-30),
            'completeListSha256': sha(raw)}

def fingerprints():
    out = {}
    for name in PINS:
        path = ROOT / name
        try:
            if path.resolve(strict=True) != path: raise ValueError('SYMLINK_PATH')
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, 'rb') as stream:
                a = os.fstat(stream.fileno())
                if not stat.S_ISREG(a.st_mode) or a.st_size > 8*1024*1024:
                    raise ValueError('FILE_TYPE_OR_SIZE')
                data = stream.read(8*1024*1024+1)
                b = os.fstat(stream.fileno())
                if len(data) > 8*1024*1024 or any(getattr(a,k)!=getattr(b,k) for k in
                    ('st_dev','st_ino','st_size','st_mtime_ns','st_ctime_ns')):
                    raise ValueError('FILE_CHANGED_DURING_READ')
                out[name] = sha(data)
        except FileNotFoundError: out[name] = 'MISSING'
    return out

def main():
    r = {'commandId':'MMHB_REVISION_RECONCILIATION','status':'STOPPED',
         'releaseDecision':'NO_GO','sourceWrites':0,'installRun':False,'buildRun':False,
         'deployed':False,'nextAction':'REVIEW_REVISION_RECEIPT_ONLY;DO_NOT_RERUN_RECOVERY',
         'fullWorkingTreeAndVendorIntegrityVerified':False}
    phase = 'GIT_IDENTITY'
    def alarm(signum, frame): raise TimeoutError()
    signal.signal(signal.SIGALRM, alarm); signal.alarm(60)
    try:
        git = shutil.which('git')
        if not git or Path(git).resolve().is_relative_to(ROOT):
            raise ValueError('SYSTEM_GIT_REQUIRED')
        env = {'PATH':os.environ.get('PATH','/usr/bin:/bin'),'LC_ALL':'C',
               'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
               'GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1','GIT_ALLOW_PROTOCOL':'',
               'GIT_TERMINAL_PROMPT':'0'}
        def g(*args, allowed=(0,)):
            p = subprocess.run([git,'--no-pager','--no-replace-objects','--no-optional-locks',
                 '-c','core.fsmonitor=false',*args],cwd=ROOT,env=env,
                 stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=10)
            if p.returncode not in allowed or len(p.stdout)>8*1024*1024:
                raise ValueError('GIT_QUERY_FAILED_OR_OUTPUT_LIMIT')
            return p.returncode,p.stdout
        def identity():
            return [g('rev-parse','--show-toplevel')[1].strip(),
                    g('rev-parse','--verify','HEAD^{commit}')[1].strip(),
                    g('branch','--show-current')[1].strip()]
        initial = identity(); top,head,branch = initial
        r['expected'] = {'root':str(ROOT),'head':BASE,'branch':BRANCH}
        r['actual'] = {'root':label(top),'head':head.decode('ascii'),
                       'branch':label(branch) if branch else 'DETACHED_HEAD'}
        r['matches'] = {'root':top==os.fsencode(ROOT),'head':head==BASE.encode(),
                        'branch':branch==BRANCH.encode()}
        if not r['matches']['root']: raise ValueError('WRONG_GIT_ROOT')
        phase = 'REVISION_COMPARISON'
        head = head.decode('ascii')
        r['headTree'] = g('rev-parse',head+'^{tree}')[1].decode().strip()
        index_before = g('ls-files','--stage','-z')[1]
        before = fingerprints()
        code,base = g('rev-parse','--verify','--quiet',BASE+'^{commit}',allowed=(0,1,128))
        r['baselineAvailableLocally'] = code==0 and base.strip()==BASE.encode()
        if r['baselineAvailableLocally']:
            r['baseTree'] = g('rev-parse',BASE+'^{tree}')[1].decode().strip()
            r['committedTreeMatchesBaseline'] = r['headTree']==r['baseTree']
            r['shallowRepository'] = g('rev-parse','--is-shallow-repository')[1].strip()==b'true'
            r['baselineIsAncestor'] = g('merge-base','--is-ancestor',BASE,head,allowed=(0,1))[0]==0
            r['committedChanges'] = changes(g('diff-tree','--no-commit-id','-r','--name-status',
                '--no-renames','--no-ext-diff','--no-textconv','-z',BASE,head,'--')[1])
        else: r['committedComparison'] = 'NOT_AVAILABLE_NO_FETCH_ATTEMPTED'
        r['stagedChanges'] = changes(g('diff','--cached','--name-status','--no-renames',
            '--no-ext-diff','--no-textconv','--ignore-submodules=none','-z',head,'--')[1])
        r['untrackedFileCount'] = g('ls-files','--others','--exclude-standard','-z')[1].count(b'\0')
        r['reviewedControlCount'] = len(PINS)
        r['changedOrMissingControls'] = [{'path':p,'expected':PINS[p],'actual':v}
                                        for p,v in before.items() if v!=PINS[p]]
        r['allReviewedControlsMatch'] = not r['changedOrMissingControls']
        r['unstagedFilesOutsideReviewedControls'] = 'NOT_INSPECTED'
        phase = 'STABILITY_RECHECK'
        r['checkedIdentityIndexAndControlsStable'] = (identity()==initial and fingerprints()==before
                                                     and g('ls-files','--stage','-z')[1]==index_before)
        if not r['checkedIdentityIndexAndControlsStable']: raise ValueError('CHECKED_STATE_CHANGED')
        r['status'] = 'READ_ONLY_REVISION_COMPARISON_COMPLETE'
    except Exception as exc:
        r['failedGate']=phase; r['errorType']=type(exc).__name__
        r['reason']=str(exc) if re.fullmatch(r'[A-Z_]{1,100}',str(exc)) else 'INSPECTION_ERROR'
    finally: signal.alarm(0)
    print('RESULT='+json.dumps(r,separators=(',',':')))
    return 0 if r['status']=='READ_ONLY_REVISION_COMPARISON_COMPLETE' else 2

if __name__=='__main__': raise SystemExit(main())
MMHB_REVISION_CHECK
)
