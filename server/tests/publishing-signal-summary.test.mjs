import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';

vi.mock('../middleware/auth.mjs', () => ({
  requireAuth: (_req, _res, next) => next(),
  requireAdmin: (_req, _res, next) => next(),
}));
vi.mock('../utils/logger.mjs', () => ({
  logger: { error: vi.fn(), warn: vi.fn() },
}));
vi.mock('../db/client.mjs', () => ({ default: {} }));

import router from '../routes/admin-publishing.mjs';
import { logger } from '../utils/logger.mjs';

const app = express();
app.use(router);
const directories = [];
const originalRead = fs.readFileSync.bind(fs);
const target = path.join(process.cwd(), 'logs/signals.jsonl');
function fixture(contents) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publishing-signals-'));
  directories.push(dir);
  const file = path.join(dir, 'signals.jsonl');
  if (contents !== undefined) fs.writeFileSync(file, contents);
  vi.spyOn(fs, 'readFileSync').mockImplementation((filePath, ...args) =>
    originalRead(filePath === target ? file : filePath, ...args));
}
const getSummary = () => request(app).get('/signals/summary');
const event = (overrides = {}) => ({ ts: new Date().toISOString(), eventType: 'view', page: '/blog', ...overrides });
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  for (const dir of directories.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('publishing signal summaries with isolated logs', () => {
  it.each([[undefined, 'missing'], ['', 'available'], [' \n\r\n', 'available']])(
    'distinguishes optional missing logs from empty logs (%s)', async (contents, sourceStatus) => {
      fixture(contents);
      const res = await getSummary();
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ totalEvents: 0, partial: false, skippedRecords: 0, sourceStatus });
    });

  it('preserves valid recent events while disclosing malformed and invalid records', async () => {
    fixture([
      JSON.stringify(event({ ts: '2000-01-01T00:00:00Z' })),
      JSON.stringify(event()),
      '{private corrupt record',
      'null', '[]', '{}',
      JSON.stringify(event({ ts: 'invalid' })),
      JSON.stringify(event({ page: {} })),
      JSON.stringify(event({ eventType: '' })),
      JSON.stringify(event({ eventType: '__proto__', page: 'constructor' })),
      ' \r',
      '{"truncated":',
    ].join('\n'));
    const res = await getSummary();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ totalEvents: 2, partial: true, skippedRecords: 8 });
    expect(res.body.data.byEvent).toContainEqual({ name: '__proto__', count: 1 });
    expect(res.body.data.byRoute).toContainEqual({ route: 'constructor', count: 1 });
    expect(res.body.data.recentEvents).toHaveLength(2);
    expect(logger.warn).toHaveBeenCalledWith(
      'Signals summary contains unreadable records', { skippedRecords: 8 });
    expect(JSON.stringify(res.body)).not.toContain('private corrupt');
  });

  it('does not present wholly corrupt logs as a complete empty summary', async () => {
    fixture('bad json\n{"unfinished":');
    const res = await getSummary();
    expect(res.body.data).toMatchObject({ totalEvents: 0, partial: true, skippedRecords: 2 });
  });

  it('keeps valid logs complete and applies the seven-day window', async () => {
    fixture([event(), event({ ts: '2000-01-01T00:00:00Z' })].map(JSON.stringify).join('\n'));
    const res = await getSummary();
    expect(res.body.data).toMatchObject({
      totalEvents: 1, partial: false, skippedRecords: 0,
      byEvent: [{ name: 'view', count: 1 }], byRoute: [{ route: '/blog', count: 1 }],
    });
  });

  it.each(['EACCES', 'EIO', 'ENOTDIR'])('returns an explicit error on %s and recovers', async code => {
    fixture(JSON.stringify(event()));
    const read = fs.readFileSync.getMockImplementation();
    fs.readFileSync.mockImplementation((filePath, ...args) => {
      if (filePath === target) throw Object.assign(new Error('private filesystem details'), { code });
      return read(filePath, ...args);
    });
    const exists = vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    const res = await getSummary();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: 'Failed to load signals. Please retry.' });
    expect(exists).not.toHaveBeenCalled();
    fs.readFileSync.mockImplementation(read);
    expect((await getSummary()).body.data).toMatchObject({ totalEvents: 1, partial: false });
  });
});