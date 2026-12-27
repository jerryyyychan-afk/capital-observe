import { owner, read, json, sameOrigin, input, validate } from '../../../lib/server';
import {attach,book} from '../../../lib/portfolio';
import {localToday} from '../../../shared/server/execution-service';
import { mutate } from '../../../shared/server/mutations';
import { parseCSV } from '../../../shared/server/import';
import { expectedRevision, save } from '../../../lib/persistence';
import { SUPPLEMENTAL_FIELDS } from '../../../shared/src/domain';
export const dynamic='force-dynamic';
export async function POST(req:Request, context:{params:Promise<{operation:string}>}) {
 if (!await owner()) return json({error:'需要所有者登录'},403);
 if (!sameOrigin(req)) return json({error:'只允许同源请求'},403);
 try {
  const {operation}=await context.params, b=await input(req), current=await read();
  if (!current) return json({error:'尚无资产数据，请先导入'},409);
  if (operation==='parse-csv') return json(parseCSV(b.text,current.state.categories.filter(c=>c.enabled),b.mapping));
  if (operation==='backup') return json({file:`capital-${new Date().toISOString().slice(0,10)}.json`,payload:{version:1,createdAt:new Date().toISOString(),state:current.state,attachments:{},audit:[]}});
  if (['ocr','reference'].includes(operation)) return json({error:'请在录入窗口选择截图识别，图片将在浏览器内处理'},422);
  expectedRevision(req.headers.get('if-match'),current.revision);
  if (operation==='restore' && b.version!==1) throw Error('不支持的备份格式');
  const ledger=operation==='reservation'?await book().load():undefined;
  const state=validate(operation==='restore'?b.state:mutate(current.state,operation,b,ledger?(s,snap)=>attach(s,snap,ledger,s.snapshots.at(-1)?.date===snap.date?[localToday(),b.date].sort().at(-1):snap.date):undefined));
  const revision=await save(state,current.revision);
  const response=json({ok:true});response.headers.set('X-Capital-Revision',String(revision));return response;
 } catch(e) {return json({error:e instanceof Error?e.message:'操作失败'},(e as {status?:number}).status??400);}
}
export async function GET(req:Request, context:{params:Promise<{operation:string}>}) {
 if (!await owner()) return json({error:'需要所有者登录'},403);
 const {operation}=await context.params;
 if (operation!=='export.csv') return json({error:'接口不存在'},404);
 const current=await read(); if (!current) return json({error:'尚无资产数据'},404);
 const s=current.state;
 // Prevent spreadsheet formula execution in free-text cells while retaining numeric values.
 const quote=(value:unknown)=>{let v=String(value??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
 const rows=[['date',...s.categories.map(c=>c.name),'total_assets','note',...SUPPLEMENTAL_FIELDS.map(f=>`${f.label} [${f.currency}]（不计入总资产）`)],...s.snapshots.map(v=>[v.date,...s.categories.map(c=>v.values[c.id]==null?'':(v.values[c.id]/100).toFixed(2)),(Object.values(v.values).reduce((a,b)=>a+b,0)/100).toFixed(2),v.note,...SUPPLEMENTAL_FIELDS.map(f=>v.supplemental?.[f.id]==null?'':(v.supplemental[f.id]!/100).toFixed(2))])];
 return new Response('\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="capital.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
