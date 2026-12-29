"""Synthetic installer safeguards; no real project or database access."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'fixtures'
spec = importlib.util.spec_from_file_location('repair', HERE / 'apply_repair.py')
repair = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair)


class Safeguards(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='mmhb-postcss-test-')
        self.root = Path(self.temp.name)
        self.cwd = Path.cwd()
        self.old = (repair.ROOT, repair.git, repair.inspect)
        repair.ROOT = self.root
        for name in repair.PINS:
            p = self.root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes((SOURCE / name).read_bytes())
        def git(*args):
            return {('rev-parse', '--show-toplevel'): str(self.root),
                    ('rev-parse', 'HEAD'): repair.HEAD,
                    ('branch', '--show-current'): repair.BRANCH}[args]
        repair.git = git
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(self.cwd)
        repair.ROOT, repair.git, repair.inspect = self.old
        self.temp.cleanup()

    def test_preview_and_exact_add_idempotence(self):
        self.assertEqual(repair.execute()['status'], 'PREVIEW_PASS')
        self.assertFalse((self.root / repair.TARGET).exists())
        (self.root / 'unrelated.txt').write_text('preserve me')
        self.assertEqual(repair.execute(True)['filesAdded'], 1)
        self.assertEqual((self.root / repair.TARGET).read_bytes(), repair.PAYLOAD)
        self.assertEqual(repair.execute(True)['status'], 'ALREADY_APPLIED')
        self.assertEqual((self.root / 'unrelated.txt').read_text(), 'preserve me')

    def test_all_competing_configs(self):
        for folder in ('', 'client'):
            for name in repair.CONFIGS:
                if not folder and name == repair.TARGET:
                    continue
                with self.subTest(folder=folder, name=name):
                    p = self.root / folder / name
                    p.write_text('preserve existing configuration')
                    with self.assertRaises(RuntimeError): repair.execute(True)
                    self.assertEqual(p.read_text(), 'preserve existing configuration')
                    self.assertFalse((self.root / repair.TARGET).exists())
                    p.unlink()

    def test_client_package_boundary(self):
        (self.root / 'client/package.json').write_text('{}')
        with self.assertRaisesRegex(RuntimeError, 'BOUNDARY'): repair.execute(True)
        self.assertFalse((self.root / repair.TARGET).exists())

    def test_source_drift(self):
        p = self.root / 'vite.config.js'; p.write_bytes(p.read_bytes() + b'// newer edit\n')
        with self.assertRaisesRegex(RuntimeError, 'SOURCE_CHANGED'): repair.execute(True)
        self.assertFalse((self.root / repair.TARGET).exists())

    def test_head_drift(self):
        saved = repair.git
        repair.git = lambda *args: 'different' if args == ('rev-parse', 'HEAD') else saved(*args)
        with self.assertRaisesRegex(RuntimeError, 'HEAD_CHANGED'): repair.execute(True)
        self.assertFalse((self.root / repair.TARGET).exists())

    def test_different_target(self):
        p = self.root / repair.TARGET; p.write_text('newer custom config')
        with self.assertRaisesRegex(RuntimeError, 'DIFFERENT_TARGET'): repair.execute(True)
        self.assertEqual(p.read_text(), 'newer custom config')

    def test_symlink(self):
        p = self.root / repair.TARGET; p.symlink_to(self.root / 'package.json')
        with self.assertRaisesRegex(RuntimeError, 'LINKED_PATH'): repair.execute(True)
        self.assertTrue(p.is_symlink())

    def test_postwrite_drift_rolls_back_only_our_addition(self):
        original = repair.inspect
        count = 0
        def inspect():
            nonlocal count
            count += 1
            if count == 3: raise RuntimeError('source changed during write')
            return original()
        repair.inspect = inspect
        with self.assertRaises(RuntimeError): repair.execute(True)
        self.assertFalse((self.root / repair.TARGET).exists())

    def test_concurrent_target_edit_preserved(self):
        original = repair.inspect
        count = 0
        def inspect():
            nonlocal count
            count += 1
            if count == 3:
                (self.root / repair.TARGET).write_text('concurrent edit')
                raise RuntimeError('concurrent change')
            return original()
        repair.inspect = inspect
        with self.assertRaises(RuntimeError): repair.execute(True)
        self.assertEqual((self.root / repair.TARGET).read_text(), 'concurrent edit')


if __name__ == '__main__':
    unittest.main(verbosity=2)
