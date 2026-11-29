import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import type { Env } from '../src/types';
import { createInMemoryD1, createInMemoryR2 } from './d1-shim';

const root = process.cwd();
const schema = readFileSync(join(root, 'migrations', '0001_initial.sql'), 'utf8');
const seed = readFileSync(join(root, 'migrations', '0002_seed.sql'), 'utf8');
const accounts = readFileSync(join(root, 'migrations', '0003_accounts.sql'), 'utf8');
const clearDemos = readFileSync(join(root, 'migrations', '0004_remove_demo_events.sql'), 'utf8');

describe('TryBakaiti concurrent request sanity', () => {
  it('serves 500 public discovery requests across 50 concurrent clients', async () => {
    const env: Env = {
      DB: createInMemoryD1(),
      BUCKET: createInMemoryR2(),
      PUBLIC_HOST: 'trybakaiti.in',
      ADMIN_HOST: 'admin.trybakaiti.in',
      SIGNING_SECRET: 'local-load-test-signing-secret',
      DEV_SHOW_OTP: 'false',
      ALLOW_DEMO_UPI_VERIFY: 'false',
    };
    await env.DB.exec(schema);
    await env.DB.exec(seed);
    await env.DB.exec(accounts);
    await env.DB.exec(clearDemos);

    const latencies: number[] = [];
    const statusCodes: number[] = [];
    const batchSize = 50;
    const iterations = 10;
    for (let round = 0; round < iterations; round++) {
      const batch = await Promise.all(Array.from({ length: batchSize }, async (_, client) => {
        const start = performance.now();
        const path = client % 2 === 0 ? '/' : '/api/events';
        const response = await app.request(`https://trybakaiti.in${path}`, {}, env);
        const elapsed = performance.now() - start;
        if (path === '/') {
          const html = await response.text();
          expect(html).toContain('Make plans.');
          expect(html).toContain('No events just yet.');
        } else {
          const payload = await response.json() as { events?: unknown[]; cities?: unknown[] };
          expect(payload.events).toEqual([]);
          expect(payload.cities).toEqual([]);
        }
        return { status: response.status, elapsed };
      }));
      statusCodes.push(...batch.map((result) => result.status));
      latencies.push(...batch.map((result) => result.elapsed));
    }

    const sorted = [...latencies].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.50)];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    console.info(`[LOAD] ${latencies.length} app-level requests; concurrency=${batchSize}; p50=${p50.toFixed(2)}ms; p95=${p95.toFixed(2)}ms; errors=${statusCodes.filter((status) => status !== 200).length}`);
    expect(statusCodes.every((status) => status === 200)).toBe(true);
    expect(p95).toBeLessThan(5000);
  });
});
