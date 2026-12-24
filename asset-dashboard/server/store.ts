import { checkBook } from '../src/capitalPlan.ts';
import { validatePlan } from '../src/wealth.ts';
import { DatabaseSync } from 'node:sqlite';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  chmodSync,
} from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  initialCategories,
  normalizeCategoryNames,
  validateSnapshot,
  validDate,
  allocation,
  type State,
  type Snapshot,
} from '../src/domain.ts';
import {
  validateFlow,
  validatePolicy,
  validateReservation,
  validateSettings,
} from './validation.ts';
export {
  validateFlow,
  validatePolicy,
  validateReservation,
  validateSettings,
} from './validation.ts';
export class Store {
  db: DatabaseSync;
  dir: string;
  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
    for (const p of ['attachments', 'backups'])
      mkdirSync(path.join(dir, p), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path.join(dir, 'capital.sqlite'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS snapshots(date TEXT PRIMARY KEY,note TEXT NOT NULL,source TEXT,reported_total INTEGER);
 CREATE TABLE IF NOT EXISTS asset_values(date TEXT REFERENCES snapshots(date) ON DELETE CASCADE,category_id TEXT REFERENCES categories(id),amount INTEGER NOT NULL CHECK(amount>=0),PRIMARY KEY(date,category_id));
 CREATE TABLE IF NOT EXISTS records(kind TEXT,id TEXT,payload TEXT NOT NULL,PRIMARY KEY(kind,id));
 CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,created_at TEXT,action TEXT,payload TEXT);
 `);
    if (!this.db.prepare('SELECT id FROM categories LIMIT 1').get()) {
      for (const c of initialCategories)
        this.db.prepare('INSERT INTO categories VALUES(?,?)').run(c.id, JSON.stringify(c));
      this.record('policies', '0001-01-01', {
        date: '0001-01-01',
        stable: 0.52,
        cash: 0.08,
        cap: 15000000,
      });
    }
  }
  record(kind: string, id: string, payload: unknown) {
    this.db
      .prepare('INSERT OR REPLACE INTO records VALUES(?,?,?)')
      .run(kind, id, JSON.stringify(payload));
  }
  state(): State {
    const categories = this.db
      .prepare('SELECT payload FROM categories ORDER BY rowid')
      .all()
      .map((r) => JSON.parse(r.payload as string));
    const snapshots = this.db
      .prepare('SELECT * FROM snapshots ORDER BY date')
      .all()
      .map((r) => ({
        date: r.date as string,
        note: r.note as string,
        source: (r.source as string) || undefined,
        reportedTotal: r.reported_total == null ? undefined : Number(r.reported_total),
        ...(() => {
          const extra = this.db
            .prepare("SELECT payload FROM records WHERE kind='snapshot_supplemental' AND id=?")
            .get(r.date as string);
          return extra ? { supplemental: JSON.parse(extra.payload as string) } : {};
        })(),
        values: Object.fromEntries(
          this.db
            .prepare('SELECT category_id,amount FROM asset_values WHERE date=?')
            .all(r.date as string)
            .map((v) => [v.category_id, Number(v.amount)]),
        ),
      }));
    const records = (kind: string) =>
      this.db
        .prepare('SELECT payload FROM records WHERE kind=? ORDER BY id')
        .all(kind)
        .map((r) => JSON.parse(r.payload as string));
    return normalizeCategoryNames({
      categories,
      snapshots,
      flows: records('flows'),
      reservations: records('reservations'),
      policies: records('policies'),
      settings: records('settings'),
      ...(records('blueprints').length ? { blueprints: records('blueprints')[0] } : {}),
      ...(records('blueprint').length ? { blueprint: records('blueprint')[0] } : {}),
      reconciliations: records('reconciliations'),
    });
  }
  transaction(action: string, fn: () => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const before = this.state();
      fn();
      this.db
        .prepare('INSERT INTO audit VALUES(?,?,?,?)')
        .run(randomUUID(), new Date().toISOString(), action, JSON.stringify(before));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  putSnapshot(s: Snapshot) {
    this.db
      .prepare(
        'INSERT INTO snapshots VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET note=excluded.note,source=excluded.source,reported_total=excluded.reported_total',
      )
      .run(s.date, s.note ?? '', s.source ?? null, s.reportedTotal ?? null);
    if (s.supplemental !== undefined) this.record('snapshot_supplemental', s.date, s.supplemental);
    this.db.prepare('DELETE FROM asset_values WHERE date=?').run(s.date);
    for (const [id, amount] of Object.entries(s.values))
      this.db.prepare('INSERT INTO asset_values VALUES(?,?,?)').run(s.date, id, amount);
  }
  invalidate() {
    this.db.prepare("DELETE FROM records WHERE kind='reconciliations'").run();
  }
  saveSnapshots(snapshots: Snapshot[], replace: boolean) {
    const state = this.state();
    const dates = new Set<string>();
    for (const s of snapshots) {
      validateSnapshot(s, state.categories);
      if (dates.has(s.date)) throw new Error('本次导入包含重复日期');
      dates.add(s.date);
      if (state.snapshots.some((v) => v.date === s.date) && !replace)
        throw new Error('日期已存在，请确认覆盖差异');
      if (s.source && !/^[a-f0-9-]+\.(png|jpg)$/.test(s.source)) throw new Error('来源图片无效');
      if (s.source && !existsSync(path.join(this.dir, 'attachments', s.source)))
        throw new Error('来源图片不存在');
    }
    if (snapshots.some((s) => state.snapshots.some((old) => old.date === s.date))) this.backup();
    this.transaction('save snapshots', () => {
      for (const s of snapshots) this.putSnapshot(s);
      this.invalidate();
    });
  }
  backup() {
    const attachments: Record<string, string> = {};
    for (const name of readdirSync(path.join(this.dir, 'attachments'))) {
      if (/^[a-f0-9-]+\.(png|jpg)(\.ocr\.json)?$/.test(name))
        attachments[name] = readFileSync(path.join(this.dir, 'attachments', name)).toString(
          'base64',
        );
    }
    const payload = {
      version: 1,
      createdAt: new Date().toISOString(),
      state: this.state(),
      attachments,
      audit: this.db.prepare('SELECT * FROM audit ORDER BY created_at').all(),
    };
    const file = `capital-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 6)}.json`;
    writeFileSync(path.join(this.dir, 'backups', file), JSON.stringify(payload), { mode: 0o600 });
    return { file, payload };
  }
  restore(data: any) {
    const s = data?.state as State;
    if (data?.version !== 1 || !s || !Array.isArray(s.categories) || s.categories.length === 0)
      throw new Error('不支持的备份格式');
    for (const key of [
      'snapshots',
      'flows',
      'reservations',
      'policies',
      'settings',
      'reconciliations',
    ] as const)
      if (!Array.isArray(s[key])) throw new Error('备份结构不完整');
    const ids = new Set<string>();
    for (const c of s.categories) {
      if (
        !/^[a-zA-Z0-9_-]+$/.test(c.id) ||
        ids.has(c.id) ||
        !c.name ||
        !['STABLE', 'GROWTH', 'CASH'].includes(c.group)
      )
        throw new Error('备份分类无效');
      ids.add(c.id);
    }
    const dates = new Set<string>();
    for (const snap of s.snapshots) {
      validateSnapshot(snap, s.categories);
      if (dates.has(snap.date)) throw new Error('备份日期重复');
      dates.add(snap.date);
      if (
        snap.source &&
        (!/^[a-f0-9-]+\.(png|jpg)$/.test(snap.source) || !data.attachments?.[snap.source])
      )
        throw new Error('备份缺失来源截图');
    }
    for (const f of s.flows) validateFlow(f);
    for (const r of s.reservations) validateReservation(r, s);
    for (const p of s.policies) validatePolicy(p);
    for (const v of s.settings) validateSettings(v, s);
    if (s.blueprints !== undefined) checkBook(s.blueprints);
    if (s.blueprint !== undefined) validatePlan(s.blueprint);
    for (const r of s.reconciliations)
      if (!dates.has(r.start) || !dates.has(r.end) || r.start >= r.end)
        throw new Error('现金流区间无效');
    for (const [name, base64] of Object.entries(data.attachments ?? {}))
      if (!/^[a-f0-9-]+\.(png|jpg)(\.ocr\.json)?$/.test(name) || typeof base64 !== 'string')
        throw new Error('附件路径无效');
    this.backup();
    for (const [name, base64] of Object.entries(data.attachments ?? {})) {
      const file = path.join(this.dir, 'attachments', name);
      const bytes = Buffer.from(base64 as string, 'base64');
      if (existsSync(file) && !readFileSync(file).equals(bytes))
        throw new Error('附件与本地已有文件冲突');
      writeFileSync(file, bytes, { mode: 0o600 });
    }
    this.transaction('restore backup', () => {
      this.db.exec(
        'DELETE FROM asset_values; DELETE FROM snapshots; DELETE FROM categories; DELETE FROM records;',
      );
      for (const c of s.categories)
        this.db.prepare('INSERT INTO categories VALUES(?,?)').run(c.id, JSON.stringify(c));
      for (const snap of s.snapshots) this.putSnapshot(snap);
      if (s.blueprints) this.record('blueprints', 'book', s.blueprints);
      if (s.blueprint) this.record('blueprint', 'plan', s.blueprint);
      for (const key of [
        'flows',
        'reservations',
        'policies',
        'settings',
        'reconciliations',
      ] as const)
        for (const [i, v] of s[key].entries())
          this.record(
            key,
            key === 'flows'
              ? (v as any).id
              : key === 'reservations'
                ? `${(v as any).id}/${(v as any).date}`
                : key === 'reconciliations'
                  ? `${(v as any).start}/${(v as any).end}`
                  : (v as any).date,
            v,
          );
      for (const a of data.audit ?? [])
        if (typeof a.id === 'string' && typeof a.payload === 'string')
          this.db
            .prepare('INSERT OR IGNORE INTO audit VALUES(?,?,?,?)')
            .run(a.id, a.created_at, a.action, a.payload);
    });
  }
}
