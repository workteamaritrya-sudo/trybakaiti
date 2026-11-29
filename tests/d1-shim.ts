import { DatabaseSync } from 'node:sqlite';

/**
 * Lightweight Cloudflare D1 & R2 in-memory test shims powered by Node's built-in node:sqlite.
 */
export function createInMemoryD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');

  const wrapPrepared = (sql: string, boundParams: unknown[] = []): D1PreparedStatement => {
    const stmt = {
      bind(...values: unknown[]) {
        return wrapPrepared(sql, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const prepared = db.prepare(sql);
        const row = prepared.get(...(boundParams as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = db.prepare(sql);
        const info = prepared.run(...(boundParams as never[]));
        return {
          success: true,
          results: [] as T[],
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: 0,
            rows_written: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
            changed_db: Number(info.changes ?? 0) > 0,
            changes: Number(info.changes ?? 0),
          },
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const prepared = db.prepare(sql);
        const rows = prepared.all(...(boundParams as never[])) as T[];
        return {
          success: true,
          results: rows,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        };
      },
      async raw<T = unknown[]>(): Promise<T[]> {
        const prepared = db.prepare(sql);
        const rows = prepared.all(...(boundParams as never[])) as Record<string, unknown>[];
        return rows.map((r) => Object.values(r)) as T[];
      },
    } as unknown as D1PreparedStatement;
    return stmt;
  };

  return {
    prepare(query: string) {
      return wrapPrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results: D1Result<T>[] = [];
        for (const s of statements) {
          results.push(await s.run<T>());
        }
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    withSession() {
      throw new Error('withSession not implemented in shim');
    },
  } as unknown as D1Database;
}

export function createInMemoryR2(): R2Bucket {
  const store = new Map<string, { body: Uint8Array; contentType: string; etag: string }>();

  return {
    async put(key: string, value: ArrayBuffer | ArrayBufferView | string, opts?: R2PutOptions) {
      const bytes =
        typeof value === 'string'
          ? new TextEncoder().encode(value)
          : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      const ct =
        (opts?.httpMetadata as R2HTTPMetadata | undefined)?.contentType || 'application/octet-stream';
      const etag = `"${key.length}-${bytes.byteLength}"`;
      store.set(key, { body: bytes, contentType: ct, etag });
      return { key, etag } as unknown as R2Object;
    },
    async get(key: string) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key,
        httpEtag: item.etag,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(item.body);
            controller.close();
          },
        }),
        writeHttpMetadata(headers: Headers) {
          headers.set('Content-Type', item.contentType);
        },
      } as unknown as R2ObjectBody;
    },
  } as unknown as R2Bucket;
}
