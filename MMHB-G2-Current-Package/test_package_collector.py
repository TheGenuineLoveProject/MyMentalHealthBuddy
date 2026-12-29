"""Synthetic collector tests only. Does not execute MMHB or use a database."""
import contextlib, hashlib, importlib.util, json, os, pathlib, stat, tempfile, unittest
from unittest.mock import patch

HERE=pathlib.Path(__file__).parent
spec=importlib.util.spec_from_file_location('capture', HERE/'MMHB-G2-Observe-Package.py')
c=importlib.util.module_from_spec(spec); spec.loader.exec_module(c)
DELIVERY=(HERE/'MMHB-G2-Observe-Package.py').read_bytes()

class Case(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.base=pathlib.Path(self.tmp.name)
        self.candidate=self.base/'candidate'; self.candidate.mkdir()
        self.root=self.candidate/'dist'; self.root.mkdir()
        self.archive=self.base/'evidence'/'archive'; self.archive.mkdir(parents=True,mode=0o700)
        (self.root/'node_modules'/'fake').mkdir(parents=True)
        (self.root/'server.mjs').write_bytes(b'// synthetic bytes, not executed\r\n')
        (self.root/'schema.canonical.sql').write_bytes(b'-- synthetic, not SQL executed\n')
        (self.root/'node_modules'/'fake'/'index.js').write_bytes(b'\x00\x01\xffsynthetic\x00')
        src={'root':str(self.candidate),'file_count':417,'files':[{'test_index':i} for i in range(417)],'raw_stream_sha256':'a'*64}
        controls={'source-current.manifest.json':c.enc(src),'main-scoped-source.manifest.json':b'{}\n',
                  'method.json':b'{}\n','generator.py':b'# synthetic prior generator, not executed\n'}
        self.pins={k:c.sha(v) for k,v in controls.items()}
        for k,v in controls.items(): (self.archive/k).write_bytes(v)
        rec={'status':'CURRENT_SOURCE_CAPTURED_NOT_G2_ACCEPTANCE','source_raw_stream_sha256':'a'*64,'artifact_sha256':self.pins}
        (self.archive/'source-capture.result.json').write_bytes(c.enc(rec))
        docs={'G2-CONTINUATION-EVIDENCE.md':b'Build output: `dist/server.mjs`\n', 'G2-CLOCK-EVIDENCE.md':b'Synthetic clock result.\n'}
        self.reports={k:c.sha(v) for k,v in docs.items()}
        for k,v in docs.items(): (self.candidate/k).write_bytes(v)
        self.expected=c.snapshot(self.root)[1]; self.out=self.archive.parent/'next'
    def tearDown(self): self.tmp.cleanup()
    def run_capture(self,expected=None,count=3,result=None):
        result={} if result is None else result
        result.setdefault('new_evidence_files_written',[])
        return c.collect(self.candidate,self.archive,'next','a'*64,self.expected if expected is None else expected,
                         count,self.pins,self.reports,DELIVERY,result)
    def fails(self,code,fn=None):
        with self.assertRaises(c.Stop) as cm: (fn or self.run_capture)()
        self.assertEqual(str(cm.exception),code)
    def test_01_success_flags_and_saved_manifest(self):
        r=self.run_capture(); self.assertEqual(r['status'],'CURRENT_PACKAGE_CAPTURED_NOT_G2_ACCEPTANCE')
        self.assertFalse(r['source_to_package_link_verified']); self.assertFalse(r['historical_package_root_verified'])
        m=json.loads((self.out/'package-current.manifest.json').read_text())
        self.assertEqual(m['file_count'],3); self.assertEqual(m['raw_stream_sha256'],self.expected)
        self.assertEqual((self.out/'package-capture-controller.py').read_bytes(),DELIVERY)
    def test_02_repeat_is_read_only(self):
        self.run_capture(); before={p.name:c.stamp(p.stat()) for p in self.out.iterdir()}
        r=self.run_capture(); self.assertTrue(r['existing_capture_reused']); self.assertEqual(r['new_evidence_files_written'],[])
        self.assertEqual(before,{p.name:c.stamp(p.stat()) for p in self.out.iterdir()})
    def test_03_wrong_count_no_archive(self):
        self.fails('PROPOSED_PACKAGE_COUNT_DIFFERS_NO_ALTERNATE_SEARCH',lambda:self.run_capture(count=4)); self.assertFalse(self.out.exists())
    def test_04_wrong_digest_no_archive(self):
        self.fails('PROPOSED_PACKAGE_DIGEST_DIFFERS_NO_ALTERNATE_SEARCH',lambda:self.run_capture(expected='0'*64)); self.assertFalse(self.out.exists())
    def test_05_changed_source_manifest_rejected(self):
        (self.archive/'source-current.manifest.json').write_text('{}')
        self.fails('EXISTING_EVIDENCE_CHANGED')
    def test_06_receipt_disagreement_rejected(self):
        (self.archive/'source-capture.result.json').write_text('{}')
        self.fails('SOURCE_RECEIPT_DIFFERS')
    def test_07_changed_report_rejected(self):
        (self.candidate/'G2-CLOCK-EVIDENCE.md').write_text('changed')
        self.fails('EXISTING_EVIDENCE_CHANGED')
    def test_08_missing_root_no_alternate_search(self):
        self.root.rename(self.candidate/'unrelated-package')
        with self.assertRaises(FileNotFoundError): self.run_capture()
        self.assertFalse(self.out.exists())
    def test_09_root_symlink_refused(self):
        dst=self.candidate/'elsewhere'; self.root.rename(dst); self.root.symlink_to(dst,target_is_directory=True)
        with self.assertRaises(OSError): self.run_capture()
        self.assertFalse(self.out.exists())
    def test_10_package_file_symlink_refused(self):
        file=self.root/'server.mjs'; file.unlink(); file.symlink_to(self.archive/'method.json')
        self.fails('SYMLINK_OR_SPECIAL_FILE_REVIEW')
    def test_11_package_fifo_refused(self):
        os.mkfifo(self.root/'pipe'); self.fails('SYMLINK_OR_SPECIAL_FILE_REVIEW')
    def test_12_private_file_refused(self):
        (self.root/'.env.production').write_text('synthetic not a credential'); self.fails('PRIVATE_FILE_SCOPE_REVIEW')
    def test_13_output_conflict_preserved(self):
        self.run_capture(); p=self.out/'package-current.manifest.json'; p.write_text('preserve this conflict')
        self.fails('EXISTING_PACKAGE_CAPTURE_DIFFERS_KEEP_IT'); self.assertEqual(p.read_text(),'preserve this conflict')
    def test_14_partial_output_not_repaired(self):
        self.out.mkdir(mode=0o700); p=self.out/'partial'; p.write_text('keep')
        self.fails('EXISTING_PACKAGE_CAPTURE_INCOMPLETE_OR_DIFFERENT_KEEP_IT'); self.assertEqual(p.read_text(),'keep')
    def test_15_output_symlink_refused(self):
        other=self.base/'other'; other.mkdir(); self.out.symlink_to(other,target_is_directory=True)
        with self.assertRaises(OSError): self.run_capture()
        self.assertEqual(list(other.iterdir()),[])
    def test_16_raw_binary_and_crlf_preserved(self):
        rows,digest,*_=c.snapshot(self.root); h=hashlib.sha256()
        for r in rows:
            h.update(r['path'].encode()); h.update(b'\0'); h.update((self.root/r['path']).read_bytes()); h.update(b'\0')
        self.assertEqual(digest,h.hexdigest())
        self.assertEqual(rows[-1]['sha256'],hashlib.sha256((self.root/'server.mjs').read_bytes()).hexdigest())
    def test_17_utf16_sort(self):
        self.assertEqual(sorted(['\ue000','\U00010000'],key=c.order),['\U00010000','\ue000'])
    def test_18_stability_detects_change_between_observations(self):
        original=c.snapshot; calls=[0]
        def changed(root):
            calls[0]+=1
            if calls[0]==2: (root/'server.mjs').write_text('changed after first scan')
            return original(root)
        with patch.object(c,'snapshot',changed): self.fails('PACKAGE_CHANGED_BETWEEN_OBSERVATIONS')
        self.assertFalse(self.out.exists())
    def test_19_preservation_detects_change_before_receipt(self):
        original=c.snapshot; calls=[0]
        def changed(root):
            calls[0]+=1
            if calls[0]==3: (root/'server.mjs').write_text('changed after output preparation')
            return original(root)
        with patch.object(c,'snapshot',changed): self.fails('PACKAGE_CHANGED_BEFORE_RECEIPT')
        self.assertFalse((self.out/'result.json').exists())
    def test_20_json_duplicates_rejected(self):
        self.fails('DUPLICATE_JSON_KEY',lambda:c.parse(b'{"k":1,"k":2}'))
    def test_21_large_sparse_file_refused(self):
        with (self.root/'oversized').open('wb') as f: f.truncate(64*1024*1024+1)
        self.fails('PACKAGE_FILE_LIMIT')
    def test_22_missing_root_server_entry_rejected(self):
        (self.root/'server.mjs').rename(self.root/'other.mjs'); self.expected=c.snapshot(self.root)[1]
        self.fails('ROOT_SERVER_ENTRY_MISSING')
    def test_23_full_953_synthetic_file_capture(self):
        for i in range(950): (self.root/f'asset-{i:04d}.txt').write_bytes(b'synthetic fixture\n')
        self.expected=c.snapshot(self.root)[1]; r=self.run_capture(count=953)
        self.assertEqual(r['package_file_count'],953)
    def test_24_source_and_reports_bytes_preserved(self):
        before={p:c.read(p) for p in self.archive.iterdir()}
        before.update({self.candidate/k:c.read(self.candidate/k) for k in self.reports})
        self.run_capture(); self.assertTrue(all(c.read(p)==v for p,v in before.items()))
    def test_25_output_permissions(self):
        self.run_capture(); self.assertEqual(stat.S_IMODE(self.out.stat().st_mode),0o700)
        self.assertTrue(all(stat.S_IMODE(p.stat().st_mode)==0o600 for p in self.out.iterdir()))
    def test_26_modified_receipt_not_overwritten(self):
        self.run_capture(); p=self.out/'result.json'; p.write_bytes(b'old evidence must remain')
        self.fails('EXISTING_PACKAGE_RECEIPT_DIFFERS_KEEP_IT'); self.assertEqual(p.read_bytes(),b'old evidence must remain')
    def test_27_control_character_path_refused(self):
        (self.root/'bad\nname').write_text('synthetic'); self.fails('UNSAFE_PACKAGE_NAME')
    def test_28_package_mode_change_detected(self):
        original=c.snapshot; calls=[0]
        def changed(root):
            calls[0]+=1
            if calls[0]==2: (root/'server.mjs').chmod(0o755)
            return original(root)
        with patch.object(c,'snapshot',changed): self.fails('PACKAGE_CHANGED_BETWEEN_OBSERVATIONS')

if __name__=='__main__': unittest.main(verbosity=2)
