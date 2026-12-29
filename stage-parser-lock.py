"""Stage a byte-pinned lockfile repair in a temporary directory. No app files are edited."""
import hashlib, json, pathlib, sys, tempfile

EXPECTED = {
    'package.json': 'b6efa8b2c60a30156a6d0aef2f733693475cb59cfb3bb90b399aa4cb1caa89e7',
    'package-lock.json': 'fb7c2647c102f326739c170475eb32469b984648cda7114a2050c87639023345'
}
TARGET = '2a9881c946c5621554ff5244621f13df820379a0dd07b3b2f8423ec4cdfdf0f4'
UPDATES = {'@nodable/entities': {'version': '3.1.0', 'resolved': 'https://registry.npmjs.org/@nodable/entities/-/entities-3.1.0.tgz', 'integrity': 'sha512-LsS/DjHr+uDM647Gru/cA8+J3a3HfhttwCKLyuoyN7yXTFCxKBtSgMQBvrW9yNPa2/zDRUNuGPaH5QUFoa4arQ=='}, 'fast-xml-parser': {'version': '5.12.0', 'resolved': 'https://registry.npmjs.org/fast-xml-parser/-/fast-xml-parser-5.12.0.tgz', 'integrity': 'sha512-/pXxRBtwxY9w8z7YbgsvIPPcPvFDsTbIkWwTQJhzNJPokj+TbN6ftmcv4j/pEQDvOCNnKGDzuk5Bo2oogIOiFg==', 'dependencies': {'@nodable/entities': '^3.1.0', 'fast-xml-builder': '^1.3.1', 'is-unsafe': '^2.0.3', 'path-expression-matcher': '^1.6.2', 'strnum': '^2.5.1', 'xml-naming': '^0.3.0'}}, 'is-unsafe': {'version': '2.0.3', 'resolved': 'https://registry.npmjs.org/is-unsafe/-/is-unsafe-2.0.3.tgz', 'integrity': 'sha512-ZBllczCCO267vgdFb6Tq3pv+LhHaCiGMdr+ZsuL+OopruAg7S+3ZDs1vD0RPC0uSrkjzbraxaGjtX1YBxjPeFQ=='}, 'strnum': {'version': '2.5.1', 'resolved': 'https://registry.npmjs.org/strnum/-/strnum-2.5.1.tgz', 'integrity': 'sha512-UM4nTLWzQiDBseVxUGxN0wJzIk0UU89Qi7pKXz9qISo+lhviJikTuikBsK/oFRlpvYHvSdz0TVoLyQ+sEpYwxA=='}}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def main():
    root = pathlib.Path(sys.argv[1] if len(sys.argv) == 2 else '.').resolve()
    saved = {}
    for name, expected in EXPECTED.items():
        path = root / name
        if path.is_symlink() or not path.is_file():
            raise RuntimeError('Missing or linked input: ' + name)
        saved[name] = path.read_bytes()
        if digest(saved[name]) != expected:
            raise RuntimeError('Input changed; review before proceeding: ' + name)
    lock = json.loads(saved['package-lock.json'])
    for name, update in UPDATES.items():
        lock['packages']['node_modules/' + name].update(update)
    result = (json.dumps(lock, indent=2, ensure_ascii=False) + '\n').encode()
    if digest(result) != TARGET:
        raise RuntimeError('Candidate does not match reviewed bytes')
    stage = pathlib.Path(tempfile.mkdtemp(prefix='mmhb-parser-review-'))
    stage.chmod(0o700)
    (stage / 'package.json').write_bytes(saved['package.json'])
    (stage / 'package-lock.json').write_bytes(result)
    unchanged = all((root / name).read_bytes() == data for name, data in saved.items())
    receipt = {'status': 'STAGED_PACKAGE_PAIR' if unchanged else 'REJECTED_CONCURRENT_CHANGE',
               'stage': str(stage), 'sourceFilesUnchanged': unchanged,
               'packageSha256': EXPECTED['package.json'], 'lockSha256': TARGET,
               'applicationStarted': False, 'installedDependenciesVerified': False,
               'sourceGatesRun': False, 'deploymentPerformed': False}
    (stage / 'receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt, indent=2))
    return 0 if unchanged else 1

if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, RuntimeError) as error:
        print('STOP: ' + str(error), file=sys.stderr)
        sys.exit(1)
