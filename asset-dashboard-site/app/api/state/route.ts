import {owner,read,json} from '../../../lib/server';
export const dynamic='force-dynamic';
export async function GET(){
 if(!await owner())return json({error:'需要所有者登录'},403);
 const current=await read();if(!current)return json({error:'尚无资产数据'},404);
 const response=json(current.state);response.headers.set('X-Capital-Revision',String(current.revision));return response;
}
