import Dashboard from './dashboard';
import {requireChatGPTUser} from './chatgpt-auth';
import {owner} from '../lib/server';
export const dynamic='force-dynamic';
export default async function Home({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const search=await searchParams;const allowed=new URLSearchParams();for(const key of ['execution','asset','date','action','version','blueprint'])if(typeof search[key]==='string')allowed.set(key,search[key] as string);await requireChatGPTUser('/'+(allowed.size?'?'+allowed.toString():''));if(!await owner())return <main className="access"><h1>无权访问</h1><p>此站点仅向所有者开放。</p></main>;return <Dashboard/>;}
