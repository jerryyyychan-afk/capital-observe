import { quote } from './steam.ts';
import { revise } from '../src/capitalPlan.ts';
import { validatePlan } from '../src/wealth.ts';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import {
  Store,
  validateFlow,
  validatePolicy,
  validateReservation,
  validateSettings,
} from './store.ts';
import { parseOCR, parseCSV } from './import.ts';
import { allocation, validDate, SUPPLEMENTAL_FIELDS } from '../src/domain.ts';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 4317);
const store = new Store(process.env.DATA_DIR ?? path.join(root, 'data'));
const run = promisify(execFile);
const production = process.argv.includes('--production');
const vite = production
  ? null
  : await (
      await import('vite')
    ).createServer({ root, server: { middlewareMode: true, host: '127.0.0.1' }, appType: 'spa' });
const json = (res: http.ServerResponse, data: unknown, status = 200) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
};
async function body(req: http.IncomingMessage) {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 90 * 1024 * 1024) throw new Error('文件过大（上限 90MB）');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}
const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host ?? '';
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host)) {
      res.writeHead(403);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', `http://${host}`);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.headers.origin && req.headers.origin !== `http://${host}`)
        throw new Error('仅允许本地同源请求');
      if (!req.headers['content-type']?.startsWith('application/json'))
        throw new Error('请求格式无效');
    }
    if (url.pathname === '/api/steam' && req.method === 'GET') {
      json(res, await quote(url.searchParams.get('appId')));
      return;
    }
    if (url.pathname === '/api/state') {
      json(res, store.state());
      return;
    }
    if (url.pathname === '/api/export.csv') {
      const s = store.state();
      const quote = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
      const rows = [
        [
          'date',
          ...s.categories.map((c) => c.name),
          'total_assets',
          'note',
          ...SUPPLEMENTAL_FIELDS.map((f) => `${f.label} [${f.currency}]（不计入总资产）`),
        ],
        ...s.snapshots.map((v) => [
          v.date,
          ...s.categories.map((c) =>
            v.values[c.id] == null ? '' : (v.values[c.id] / 100).toFixed(2),
          ),
          (Object.values(v.values).reduce((a, b) => a + b, 0) / 100).toFixed(2),
          v.note,
          ...SUPPLEMENTAL_FIELDS.map((f) =>
            v.supplemental?.[f.id] == null ? '' : (v.supplemental[f.id]! / 100).toFixed(2),
          ),
        ]),
      ];
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="capital.csv"',
      });
      res.end('\uFEFF' + rows.map((r) => r.map(quote).join(',')).join('\n'));
      return;
    }
    if (url.pathname.startsWith('/api/attachment/')) {
      const name = url.pathname.split('/').pop()!;
      if (!/^[a-f0-9-]+\.(png|jpg)$/.test(name)) throw new Error('附件不存在');
      res.writeHead(200, {
        'Content-Type': name.endsWith('png') ? 'image/png' : 'image/jpeg',
        'Cache-Control': 'no-store',
      });
      res.end(readFileSync(path.join(store.dir, 'attachments', name)));
      return;
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const b = await body(req);
      const state = store.state();
      switch (url.pathname) {
        case '/api/reference': {
          const source = '11111111-1111-4111-8111-111111111111.png';
          const reference = path.join(store.dir, 'reference.png');
          const recognized = path.join(store.dir, 'reference.ocr.json');
          if (!existsSync(reference) || !existsSync(recognized))
            throw new Error('没有预置截图，请粘贴你的截图');
          writeFileSync(path.join(store.dir, 'attachments', source), readFileSync(reference), {
            mode: 0o600,
          });
          writeFileSync(
            path.join(store.dir, 'attachments', source + '.ocr.json'),
            readFileSync(recognized),
            { mode: 0o600 },
          );
          const drafts = parseOCR(
            JSON.parse(readFileSync(recognized, 'utf8')),
            state.categories.filter((c) => c.enabled),
          ).map((d) => ({ ...d, source }));
          json(res, { drafts, source });
          return;
        }
        case '/api/snapshots':
          store.saveSnapshots(b.snapshots, b.replace === true);
          break;
        case '/api/delete-snapshot':
          if (!validDate(b.date)) throw new Error('日期无效');
          store.backup();
          store.transaction('delete snapshot', () => {
            store.db.prepare('DELETE FROM snapshots WHERE date=?').run(b.date);
            store.db
              .prepare("DELETE FROM records WHERE kind='snapshot_supplemental' AND id=?")
              .run(b.date);
            store.invalidate();
          });
          break;
        case '/api/ocr': {
          const data = b.image as string;
          if (typeof data !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(data))
            throw new Error('请选择 PNG 或 JPEG 图片');
          const ext = data.startsWith('data:image/png') ? 'png' : 'jpg';
          const name = `${randomUUID()}.${ext}`;
          const file = path.join(store.dir, 'attachments', name);
          const bytes = Buffer.from(data.split(',')[1], 'base64');
          if (bytes.length > 20 * 1024 * 1024) throw new Error('图片大小不能超过 20MB');
          writeFileSync(file, bytes, { mode: 0o600 });
          if (!existsSync(path.join(root, 'scripts/ocr')))
            await run(
              'swiftc',
              [
                '-module-cache-path',
                '/tmp/capital-swift-cache',
                path.join(root, 'scripts/ocr.swift'),
                '-o',
                path.join(root, 'scripts/ocr'),
              ],
              { timeout: 120000 },
            );
          let stdout: string;
          try {
            ({ stdout } = await run(path.join(root, 'scripts/ocr'), [file], {
              timeout: 90000,
              maxBuffer: 8 * 1024 * 1024,
            }));
          } catch {
            json(
              res,
              {
                error:
                  '本地识别失败，原图已保留。可手动核对录入；请从终端启动网站以允许 macOS Vision 运行。',
                source: name,
              },
              422,
            );
            return;
          }
          const boxes = JSON.parse(stdout);
          writeFileSync(path.join(store.dir, 'attachments', `${name}.ocr.json`), stdout);
          try {
            json(res, {
              source: name,
              drafts: parseOCR(
                boxes,
                state.categories.filter((c) => c.enabled),
              ).map((d) => ({ ...d, source: name })),
            });
          } catch (e) {
            json(res, { error: (e as Error).message, source: name }, 422);
          }
          return;
        }
        case '/api/parse-csv':
          json(
            res,
            parseCSV(
              b.text,
              state.categories.filter((c) => c.enabled),
              b.mapping,
            ),
          );
          return;
        case '/api/flow': {
          const f = { ...b, id: randomUUID() };
          validateFlow(f);
          store.transaction('add cash flow', () => {
            store.record('flows', f.id, f);
            store.invalidate();
          });
          break;
        }
        case '/api/delete-flow':
          store.backup();
          store.transaction('delete cash flow', () => {
            store.db.prepare("DELETE FROM records WHERE kind='flows' AND id=?").run(b.id);
            store.invalidate();
          });
          break;
        case '/api/reconcile':
          if (
            !state.snapshots.some((s) => s.date === b.start) ||
            !state.snapshots.some((s) => s.date === b.end) ||
            b.start >= b.end
          )
            throw new Error('区间无效');
          store.transaction('confirm cash flow completeness', () =>
            store.record('reconciliations', `${b.start}/${b.end}`, { start: b.start, end: b.end }),
          );
          break;
        case '/api/reservation': {
          const r = { ...b, id: b.id || randomUUID() };
          validateReservation(r, state);
          const next = {
            ...state,
            reservations: [
              ...state.reservations.filter((v) => !(v.id === r.id && v.date === r.date)),
              r,
            ],
          };
          for (const s of next.snapshots.filter((s) => s.date >= r.date))
            if (allocation(next, s).invalid)
              throw new Error('预留金额超过对应日期的来源余额，请减少预留或调整生效日期');
          if (!next.snapshots.some((s) => s.date <= r.date))
            throw new Error('请先保存该日期或之前的资产记录');
          const latest = [...next.snapshots].filter((s) => s.date <= r.date).at(-1)!;
          if (allocation(next, { ...latest, date: r.date }).invalid)
            throw new Error('预留金额超过最新来源余额');
          store.transaction('reservation version', () =>
            store.record('reservations', `${r.id}/${r.date}`, r),
          );
          break;
        }
        case '/api/blueprint':
          if (b.kind) {
            store.transaction('blueprint', () =>
              store.record('blueprints', 'book', revise(store.state(), b)),
            );
            break;
          }
          if (state.blueprints) throw Error('请刷新后在资本蓝图编辑');
          validatePlan(b);
          store.transaction('blueprint', () => store.record('blueprint', 'plan', b));
          break;
        case '/api/settings':
          validateSettings(b, state);
          store.transaction('settings version', () => store.record('settings', b.date, b));
          break;
        case '/api/policy':
          validatePolicy(b);
          store.transaction('allocation policy version', () => store.record('policies', b.date, b));
          break;
        case '/api/category': {
          const c = {
            id: `asset_${randomUUID().slice(0, 8)}`,
            name: String(b.name ?? '').trim(),
            group: b.group,
            enabled: true,
            fire: true,
            introducedOn: new Date().toLocaleDateString('sv-SE'),
          };
          if (!c.name || c.name.length > 50 || !['STABLE', 'GROWTH', 'CASH'].includes(c.group))
            throw new Error('分类无效');
          store.transaction('add category', () =>
            store.db.prepare('INSERT INTO categories VALUES(?,?)').run(c.id, JSON.stringify(c)),
          );
          break;
        }
        case '/api/fire-category': {
          const c = state.categories.find((c) => c.id === b.id);
          if (!c) throw new Error('分类不存在');
          store.transaction('fire eligibility', () =>
            store.db
              .prepare('UPDATE categories SET payload=? WHERE id=?')
              .run(JSON.stringify({ ...c, fire: !!b.fire }), c.id),
          );
          break;
        }
        case '/api/backup':
          json(res, store.backup());
          return;
        case '/api/restore':
          store.restore(b);
          break;
        default:
          json(res, { error: '接口不存在' }, 404);
          return;
      }
      json(res, { ok: true });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      json(res, { error: '接口不存在' }, 404);
      return;
    }
    if (vite) {
      vite.middlewares(req, res);
      return;
    }
    let file = path.join(root, 'dist', decodeURIComponent(url.pathname));
    if (!file.startsWith(path.join(root, 'dist') + path.sep) && file !== path.join(root, 'dist'))
      throw new Error('路径无效');
    if (!existsSync(file) || url.pathname === '/') file = path.join(root, 'dist/index.html');
    const mime: Record<string, string> = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.ttf': 'font/ttf',
    };
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch (e) {
    json(res, { error: e instanceof Error ? e.message : '操作失败' }, 400);
  }
});
server.listen(port, '127.0.0.1', () => console.log(`资本观察 http://127.0.0.1:${port}`));

server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `端口 ${port} 已被占用。如网站已经运行，请直接打开 http://127.0.0.1:${port}`
      : e.message,
  );
  process.exit(1);
});
