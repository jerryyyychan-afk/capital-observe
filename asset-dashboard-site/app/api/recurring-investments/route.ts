import {runtime,owner} from '../../../lib/server';
import {getChatGPTUser} from '../../chatgpt-auth';
import {ExecutionRepository,type SQLDatabase} from '../../../shared/server/execution-repository';
import {syncRecurring,localToday} from '../../../shared/server/execution-service';
import {recurringCalendarCoverage} from '../../../shared/src/execution';
export const dynamic='force-dynamic';
// This narrow updater relies on the owner-private Sites dispatch boundary for service access.
// OAI-Sites-Authorization is consumed by dispatch; it does not supply a visitor identity.
// Keep the Site owner-private. No request parameters may choose a date, amount or plan.
async function handle(req:Request,write:boolean){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 const user=await getChatGPTUser();
 if(!runtime.OWNER_EMAIL || (user && !await owner()))return Response.json({error:'Owner authorization required'},{status:403,headers});
 const origin=req.headers.get('origin');
 if(write && origin && origin!==new URL(req.url).origin)return Response.json({error:'Origin rejected'},{status:403,headers});
 try{
  const repo=new ExecutionRepository(runtime.DB as unknown as SQLDatabase);
  const before=await repo.load();
  if(write)await syncRecurring(repo);
  const saved=await repo.load();
  const calendar=recurringCalendarCoverage(saved);
  return Response.json({ok:!calendar.warning,date:localToday(),revision:saved.revision,updatedAt:saved.updatedAt,calendar,
    addedRecords:saved.trades.length-before.trades.length,
    enrolledPlans:saved.plans.filter(p=>p.autoRecordFrom).length,
    todayRecords:saved.trades.filter(t=>t.planId&&t.plannedDate===localToday()&&['recorded','confirmed'].includes(t.status)).length,
    totalPlanRecords:saved.trades.filter(t=>t.planId&&['recorded','confirmed'].includes(t.status)).length},{headers,status:calendar.warning?503:200});
 }catch(e){return Response.json({error:e instanceof Error?e.message:'同步失败'},{status:503,headers});}
}
export const GET=(req:Request)=>handle(req,false);
export const POST=(req:Request)=>handle(req,true);
