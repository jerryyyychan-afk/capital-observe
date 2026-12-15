import { runtime } from './server';
import type { State } from './domain';
export function expectedRevision(value: string | null, current: number) {
 if (value === null || !/^\d+$/.test(value) || Number(value) !== current) throw Object.assign(Error('数据已更新，请刷新页面后重试'), {status:409});
}
export async function save(state: State, revision: number) {
 const result = await runtime.DB.batch([
  runtime.DB.prepare('INSERT INTO capital_revisions(revision,payload,updated_at) SELECT revision,payload,updated_at FROM capital WHERE id=1 AND revision=? ON CONFLICT DO NOTHING').bind(revision),
  runtime.DB.prepare('UPDATE capital SET payload=?,updated_at=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(state),new Date().toISOString(),revision),
 ]);
 if (!result[1].meta.changes) throw Object.assign(Error('数据已更新，请刷新页面后重试'),{status:409});
 return revision + 1;
}
