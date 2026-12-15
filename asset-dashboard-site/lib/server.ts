import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../app/chatgpt-auth';
import { type State, normalizeCategoryNames } from './domain';
export {validate} from './validate';
export const runtime = env as unknown as {DB:D1Database; OWNER_EMAIL?:string};
export async function owner() {
 const user=await getChatGPTUser();
 return !!user && !!runtime.OWNER_EMAIL && user.email.toLowerCase()===runtime.OWNER_EMAIL.toLowerCase();
}
export function json(data:unknown,status=200){return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
export async function read(){
 const row=await runtime.DB.prepare('SELECT payload, updated_at, revision FROM capital WHERE id=1').first<{payload:string;updated_at:string;revision:number}>();
 return row?{state:normalizeCategoryNames(JSON.parse(row.payload) as State),updatedAt:row.updated_at,revision:row.revision}:null;
}
export function sameOrigin(req:Request){return req.headers.get('origin')===new URL(req.url).origin && req.headers.get('content-type')?.startsWith('application/json');}
export async function input(req:Request){const text=await req.text();if(text.length>4*1024*1024)throw Error('数据超过 4MB');return JSON.parse(text);}
