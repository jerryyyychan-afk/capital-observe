import {ExecutionRepository,type SQLDatabase} from '../../shared/server/execution-repository';
import {readExecution,writeExecution} from '../../shared/server/execution-mcp';
import {getChatGPTUser} from '../chatgpt-auth';
import {owner,read,runtime} from '../../lib/server';
import {summary} from '../../lib/metrics';
import {handleMcp} from '../../shared/server/mcp';
export const dynamic='force-dynamic';
export function POST(req:Request){
 const repo=new ExecutionRepository(runtime.DB as unknown as SQLDatabase);
 return handleMcp(req,{authorize:owner,read,summary,
  execution:async args=>readExecution(await repo.load(),args),
  writeExecution:async(name,args)=>{const user=await getChatGPTUser();return writeExecution(name,args,repo,user!.email);}
 });
}
export function GET(){return new Response(null,{status:405,headers:{Allow:'POST','Cache-Control':'no-store'}});}
