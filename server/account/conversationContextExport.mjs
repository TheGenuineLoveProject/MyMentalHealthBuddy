import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import {AccountExportError} from './accountExport.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CONTEXT_BYTES = 16 * 1024 * 1024;

// Read the owner's existing three stores without the chat loaders' error fallback.
// The route supplies only the authenticated database identity.
export async function exportConversationContext(userId) {
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    throw new TypeError('Authenticated account identity required');
  }
  const owner = userId.toLowerCase();
  let remaining = MAX_CONTEXT_BYTES;
  const oversized = new AccountExportError('ACCOUNT_EXPORT_TOO_LARGE', 413,
    'Your data exceeds the download limit. Please contact support for help exporting it.');
  async function readStore(directory, extension, fallback, parse) {
    const filename = path.resolve('data', directory, `${owner}.${extension}`);
    let handle;
    try {
      handle = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
    } catch (error) {
      if (error.code === 'ENOENT') return fallback;
      throw error;
    }
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) throw new Error('Context export unavailable');
      if (stat.size > remaining) throw oversized;
      // A bounded read also handles a file growing after stat without allocating
      // an unbounded readFile buffer. Stored contexts are read separately.
      const chunks = [];
      for await (const chunk of handle.createReadStream({autoClose: false})) {
        remaining -= chunk.length;
        if (remaining < 0) throw oversized;
        chunks.push(chunk);
      }
      const text = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks));
      return parse(text);
    } finally {
      await handle.close();
    }
  }
  const messages = await readStore('memory', 'json', [], text => {
    const data = JSON.parse(text);
    if (!Array.isArray(data) || data.some(message => !message ||
        !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
      throw new TypeError('Invalid conversation history');
    }
    return data.map(({role, content}) => ({role, content}));
  });
  const summary = await readStore('memory-summary', 'txt', '', text => text);
  const profile = await readStore('memory-profile', 'json', null, text => {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new TypeError('Invalid conversation profile');
    }
    return data;
  });
  return {messages, summary, profile};
}
