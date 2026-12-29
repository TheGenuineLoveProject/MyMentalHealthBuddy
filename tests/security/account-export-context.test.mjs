import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {exportConversationContext} from '../../server/account/conversationContextExport.mjs';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('owner context reads real files strictly with bounded allocation', async t => {
  const previous = process.cwd();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mmhb-context-export-'));
  process.chdir(root);
  try {
    await t.test('missing stores return the documented empty shape without creating directories', async () => {
      assert.deepEqual(await exportConversationContext(A), {messages: [], summary: '', profile: null});
      assert.deepEqual(await fs.readdir(root), []);
    });
    for (const directory of ['memory', 'memory-summary', 'memory-profile']) {
      await fs.mkdir(path.join('data', directory), {recursive: true});
    }
    const history = path.join('data', 'memory', `${A}.json`);
    const summary = path.join('data', 'memory-summary', `${A}.txt`);
    const profile = path.join('data', 'memory-profile', `${A}.json`);
    await fs.writeFile(history, JSON.stringify([{role: 'user', content: 'My journal mentions token.', credential: 'OMIT_EXTRA_FIELD'}]));
    await fs.writeFile(path.join('data', 'memory', `${B}.json`), JSON.stringify([{role: 'user', content: 'OTHER_OWNER'}]));
    await fs.writeFile(summary, 'Owner A summary');
    await fs.writeFile(profile, JSON.stringify({values: ['kindness'], historical_category: ['owner fact']}));
    await t.test('exports all three stores for A and preserves historical profile categories', async () => {
      const data = await exportConversationContext(A.toUpperCase());
      assert.deepEqual(data.messages, [{role: 'user', content: 'My journal mentions token.'}]);
      assert.equal(data.summary, 'Owner A summary');
      assert.deepEqual(data.profile.historical_category, ['owner fact']);
      assert.ok(!JSON.stringify(data).includes('OTHER_OWNER'));
      assert.ok(!JSON.stringify(data).includes('OMIT_EXTRA_FIELD'));
    });
    await t.test('invalid identities fail before file access', async () => {
      for (const id of [undefined, '', '../' + A, {}, 'anonymous']) {
        await assert.rejects(exportConversationContext(id), TypeError);
      }
    });
    await t.test('malformed history fails without an empty successful export', async () => {
      await fs.writeFile(history, '{broken');
      await assert.rejects(exportConversationContext(A));
      await fs.writeFile(history, JSON.stringify([{role: 'system', content: 'unsupported'}]));
      await assert.rejects(exportConversationContext(A));
      await fs.writeFile(history, '[]');
    });
    await t.test('symlinked owner file is rejected', async () => {
      await fs.unlink(history);
      await fs.symlink(`${B}.json`, history);
      await assert.rejects(exportConversationContext(A));
      await fs.unlink(history);
      await fs.writeFile(history, '[]');
    });
    await t.test('invalid profile shape and text encoding fail explicitly', async () => {
      await fs.writeFile(profile, '[]');
      await assert.rejects(exportConversationContext(A));
      await fs.writeFile(profile, '{}');
      await fs.writeFile(summary, Buffer.from([255]));
      await assert.rejects(exportConversationContext(A));
      await fs.writeFile(summary, '');
    });
    await t.test('oversized context is rejected before export', async () => {
      const handle = await fs.open(summary, 'w');
      await handle.truncate(16 * 1024 * 1024 + 1);
      await handle.close();
      await assert.rejects(exportConversationContext(A), error => error.status === 413 && error.code === 'ACCOUNT_EXPORT_TOO_LARGE');
    });
  } finally {
    process.chdir(previous);
    await fs.rm(root, {recursive: true, force: true});
  }
});
