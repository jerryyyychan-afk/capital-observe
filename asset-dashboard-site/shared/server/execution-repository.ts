import { emptyExecution, type Execution } from '../src/execution.ts';
import type { Repository } from './execution-service.ts';
export type SQLStatement = {
  bind(...args: unknown[]): SQLStatement;
  all(): Promise<{ results: Record<string, unknown>[] }>;
  first<T>(): Promise<T | null>;
};
export type SQLDatabase = {
  prepare(sql: string): SQLStatement;
  batch(statements: SQLStatement[]): Promise<{ results: Record<string, unknown>[] }[]>;
};
export const executionTables = {
  products: 'investment_products',
  plans: 'investment_plans',
  versions: 'plan_versions',
  trades: 'trade_records',
  calendars: 'calendar_overrides',
  links: 'asset_snapshot_links',
  audits: 'trade_audit_events',
} as const;
// The first append-only revision insert is a global optimistic lock. A D1 batch is
// transactional: on a competing revision/key failure, projections and audit all roll back.
export class ExecutionRepository implements Repository {
  outbox?: (before:Execution, after:Execution) => Promise<SQLStatement[]>;
  constructor(privateDB: SQLDatabase, outbox?: ExecutionRepository['outbox']) {
    this.db = privateDB;
    this.outbox = outbox;
  }
  db: SQLDatabase;
  async load() {
    const s = emptyExecution(),
      entries = Object.entries(executionTables);
    // A transactional batch avoids D1's low compound-SELECT term limit.
    const results = await this.db.batch([
      ...entries.map(([, table]) => this.db.prepare(`SELECT payload FROM ${table}`)),
      this.db.prepare(
        'SELECT revision,created_at FROM execution_commits ORDER BY revision DESC LIMIT 1',
      ),
    ]);
    entries.forEach(([key], i) => {
      for (const row of results[i].results)
        (s[key as keyof typeof executionTables] as unknown[]).push(JSON.parse(String(row.payload)));
    });
    const meta = results.at(-1)?.results[0];
    if (meta) {
      s.revision = Number(meta.revision);
      s.updatedAt = String(meta.created_at);
    }
    s.versions.sort(
      (a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.sequence - b.sequence,
    );
    return s;
  }
  async receipt(key: string) {
    return this.db
      .prepare('SELECT hash,revision FROM execution_requests WHERE id=?')
      .bind(key)
      .first<{ hash: string; revision: number }>();
  }
  async commit(before: Execution, after: Execution, key: string, hash: string) {
    const statements = [
      this.db
        .prepare('INSERT INTO execution_commits(revision,created_at) VALUES(?,?)')
        .bind(after.revision, after.updatedAt),
      this.db
        .prepare('INSERT INTO execution_requests(id,hash,revision) VALUES(?,?,?)')
        .bind(key, hash, after.revision),
    ];
    for (const [k, table] of Object.entries(executionTables)) {
      const field = k as keyof typeof executionTables;
      const old = new Map(before[field].map((x) => [x.id, JSON.stringify(x)]));
      for (const v of after[field]) {
        const payload = JSON.stringify(v);
        if (old.get(v.id) === payload) continue;
        if (field === 'trades')
          statements.push(
            this.db
              .prepare(
                `INSERT INTO ${table}(id,payload,event_key) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,event_key=excluded.event_key`,
              )
              .bind(v.id, payload, 'eventKey' in v ? v.eventKey : null),
          );
        else if (field === 'audits' || field === 'versions')
          statements.push(
            this.db.prepare(`INSERT INTO ${table}(id,payload) VALUES(?,?)`).bind(v.id, payload),
          );
        else
          statements.push(
            this.db
              .prepare(
                `INSERT INTO ${table}(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload`,
              )
              .bind(v.id, payload),
          );
      }
    }
    if(this.outbox) statements.push(...await this.outbox(before,after));
    await this.db.batch(statements);
  }
}
