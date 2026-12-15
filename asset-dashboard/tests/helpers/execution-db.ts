import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { SQLDatabase, SQLStatement } from '../../server/execution-repository.ts';
export function sqliteAdapter(db: DatabaseSync): SQLDatabase {
  class Statement implements SQLStatement {
    sql: string;
    args: any[] = [];
    constructor(sql: string) {
      this.sql = sql;
    }
    bind(...args: any[]) {
      this.args = args;
      return this;
    }
    async all() {
      return { results: db.prepare(this.sql).all(...this.args) as any };
    }
    async first<T>() {
      return (db.prepare(this.sql).get(...this.args) ?? null) as T | null;
    }
  }
  return {
    prepare: (sql) => new Statement(sql),
    batch: async (statements) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map((stmt) => {
          const s = stmt as Statement;
          return { results: db.prepare(s.sql).all(...s.args) as any };
        });
        db.exec('COMMIT');
        return results;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
export function migrated() {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0000_aromatic_roxanne_simpson.sql', '0001_unusual_marvex.sql'])
    db.exec(
      readFileSync(
        new URL('../../../asset-dashboard-site/drizzle/' + file, import.meta.url),
        'utf8',
      ),
    );
  return db;
}
