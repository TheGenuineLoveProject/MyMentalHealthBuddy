import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.dirname(fileURLToPath(import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const targets = [
  ['scripts/runtime-package.mjs', 'c153dcef90c9c71de89ed31c1090b56f7a91e4415383c7bb346bed9cd09279f3'],
  ['scripts/test-runtime-package.mjs', '9da61965d71830c4a0259ac9a460c03af3e7433825657b07cdf978e79a380289'],
];
const metadata = {
  id: 'MMHB_Runtime_Roots_Fix_2026-10-10',
  files: targets.map(([relative, before]) => {
    const bytes = fs.readFileSync(path.join(root, 'payload', relative));
    return { path: relative, before, after: hash(bytes), content: bytes.toString('base64') };
  }),
};
const template = fs.readFileSync(path.join(root, 'installer-template.mjs'), 'utf8');
const sentinel = '/* MMHB_EMBEDDED_PACKAGE */ null';
if (template.split(sentinel).length !== 2) throw Error('INVALID_TEMPLATE_SENTINEL');
const output = path.join(root, 'MMHB_Roots_Fix.mjs');
fs.writeFileSync(output, template.replace(sentinel, JSON.stringify(metadata)), { mode: 0o644 });
fs.writeFileSync(path.join(root, 'PAYLOAD_SHA256.json'), JSON.stringify({
  installer: { filename: path.basename(output), sha256: hash(fs.readFileSync(output)) },
  buildAnchor: '6c3536f15a387597f75f8b50d565ca8fb4fe222831032940144d09b0e1698c03',
  files: metadata.files.map(({ content, ...spec }) => spec),
}, null, 2) + '\n');
console.log(output);
console.log('INSTALLER_SHA256=' + hash(fs.readFileSync(output)));
