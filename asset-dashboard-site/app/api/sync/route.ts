import {owner,read,json,runtime,validate,sameOrigin,input} from '../../../lib/server';
export async function POST(req:Request){
 if(!await owner())return json({error:'需要所有者登录'},403);
 if(!sameOrigin(req))return json({error:'只允许同源同步'},403);
 try{const b=await input(req);const state=validate(b.state);const current=await read();if(!current||b.revision!==current.revision)return json({error:'云端已变化，请刷新后重试'},409);
 if(current.state.blueprints && JSON.stringify(state.blueprints)!==JSON.stringify(current.state.blueprints))return json({error:'同步不能更改蓝图版本，请使用蓝图编辑或完整备份恢复'},409);
 const payload=JSON.stringify(state),now=new Date().toISOString();
 const result=await runtime.DB.batch([
 runtime.DB.prepare('INSERT INTO capital_revisions(revision,payload,updated_at) SELECT revision,payload,updated_at FROM capital WHERE id=1 AND revision=? ON CONFLICT DO NOTHING').bind(b.revision),
 runtime.DB.prepare('UPDATE capital SET payload=?,updated_at=?,revision=revision+1 WHERE id=1 AND revision=?').bind(payload,now,b.revision)]);
 if(!result[1].meta.changes)return json({error:'同步冲突，请刷新'},409);return json({ok:true});
 }catch{return json({error:'同步数据无效，云端未更新'},400);}}
