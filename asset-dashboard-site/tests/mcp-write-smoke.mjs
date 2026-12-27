import assert from 'node:assert/strict';
// Synthetic local identities only; this script never accepts a production URL.
const base='http://127.0.0.1:4499';
const owner={'oai-authenticated-user-id':'synthetic-mcp-owner','oai-authenticated-user-email':'owner@example.test'};
const rpc=async(method,params={},headers=owner)=>{
 const r=await fetch(base+'/mcp',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method,params})});
 const body=await r.json();return {status:r.status,body};
};
const call=async(name,args)=>{const r=await rpc('tools/call',{name,arguments:args});assert.equal(r.status,200);return r.body.result;};
const read=async(args={})=>{const r=await call('read_config_execution',args);assert(!r.isError,JSON.stringify(r));return r.structuredContent;};
const write=async(name,args)=>{const s=await read();return call(name,{idempotency_key:crypto.randomUUID(),expected_revision:s.revision,user_confirmed:true,...args});};
const capital=async()=>{const r=await fetch(base+'/api/state',{headers:owner});assert.equal(r.status,200);return r.json();};
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date());
const before=await capital();
const list=(await rpc('tools/list')).body.result.tools;
assert.equal(list.length,15);
for(const name of ['read_config_execution','create_execution_entry','manage_recurring_plan'])assert(list.find(t=>t.name===name).inputSchema.properties.asset.enum.includes('DIVIDEND'));
assert(list.find(t=>t.name==='update_execution_entry').inputSchema.properties.changes.properties.asset.enum.includes('DIVIDEND'));
for(const name of ['create_execution_entry','update_execution_entry','manage_recurring_plan']){
 assert.equal(list.find(t=>t.name===name).annotations.readOnlyHint,false);
 for(const auth of [{},{...owner,'oai-authenticated-user-email':'other@example.test'}])assert.equal((await rpc('tools/call',{name,arguments:{}},auth)).status,403);
}
const revision=(await read()).revision;
const args={asset:'DIVIDEND',side:'buy',date:today,amount_yuan:'1200.00',execution_status:'confirmed',note:'isolated MCP QA',idempotency_key:crypto.randomUUID(),expected_revision:revision,user_confirmed:true};
const first=(await call('create_execution_entry',args)).structuredContent;assert.equal(first.ok,true);assert(first.entry_id);assert(first.server_confirmed_at);
const again=(await call('create_execution_entry',args)).structuredContent;assert.equal(again.entry_id,first.entry_id);assert.equal(again.replayed,true);
let r=await read({entry_id:first.entry_id});assert.equal(r.entries.length,1);assert.equal(r.entries[0].asset,'DIVIDEND');assert.equal(r.entries[0].executedMinor,'120000');assert.equal(r.days[0].netMinor,'120000');
const edited=(await write('update_execution_entry',{entry_id:first.entry_id,reason:'QA amount correction',changes:{amount_yuan:'1500',nav:'1.25'}})).structuredContent;assert.equal(edited.ok,true);
r=await read({entry_id:first.entry_id,include_history:true});assert.equal(r.entries[0].executedMinor,'150000');assert(r.history.some(a=>a.before?.executedMinor==='120000'&&a.after?.executedMinor==='150000'));
const plan=(await write('manage_recurring_plan',{action:'create',asset:'DIVIDEND',amount_yuan:'10',start_date:today,frequency:'daily',skip_dates:[]})).structuredContent;assert.equal(plan.ok,true);
r=await read({plan_id:plan.plan_id});assert.equal(r.entries.length,1);assert.equal(r.days[0].netMinor,'1000');assert.equal(r.entries[0].executionStatus,'recorded');assert.equal(r.entries[0].sourceLabel,'按计划自动记录');assert.equal(r.recurringRecordPolicy.requiresDailyConfirmation,false);assert.equal(r.automaticDays[0].netMinor,'1000');
const auto=r.entries[0];
const dup=(await write('create_execution_entry',{asset:'DIVIDEND',side:'buy',date:today,amount_yuan:'10',execution_status:'confirmed',plan_id:plan.plan_id})).structuredContent;assert.equal(dup.code,'ENTRY_EXISTS');assert.equal(dup.existing_entry_id,auto.id);
assert.equal((await write('update_execution_entry',{entry_id:auto.id,reason:'Synthetic amount correction',changes:{amount_yuan:'12'}})).structuredContent.ok,true);
r=await read({plan_id:plan.plan_id});assert.equal(r.days[0].netMinor,'1200');assert.equal(r.automaticDays.length,0);
await write('manage_recurring_plan',{action:'pause',plan_id:plan.plan_id});r=await read({plan_id:plan.plan_id,include_history:true});assert.equal(r.plans[0].version.status,'paused');assert(r.history.some(a=>a.entity==='versions'&&a.after?.status==='paused'));
await write('manage_recurring_plan',{action:'resume',plan_id:plan.plan_id});await write('manage_recurring_plan',{action:'stop',plan_id:plan.plan_id});
assert.equal((await write('manage_recurring_plan',{action:'resume',plan_id:plan.plan_id})).isError,true);
const unchanged=(await read()).revision;await read();assert.equal((await read()).revision,unchanged);
const {budget:beforeBudget,...beforeState}=before;
const {budget:afterBudget,...afterState}=await capital();
assert.deepEqual(afterState,beforeState);
assert.equal(afterBudget.ledgerRevision,unchanged);
const rules=(await call('read_capital_rules',{})).structuredContent.data;
assert.deepEqual(rules.budget,afterBudget);
const costs=(await call('read_position_costs',{include_history:true})).structuredContent.data;
assert.equal(costs.ledgerRevision,unchanged);
assert.equal(costs.positions.length,4);
console.log('PASS: actual local Worker/D1 MCP discovery, owner authorization, create/read/update/audit, replay, duplicate-plan protection, execution confirmation split, pause/resume/stop, pure read, unchanged capital.');
