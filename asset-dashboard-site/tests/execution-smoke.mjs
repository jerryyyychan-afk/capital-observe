import assert from 'node:assert/strict';
// Fixed local-only synthetic identity: never use against a deployed Site.
const base='http://127.0.0.1:4399';
const auth={'oai-authenticated-user-id':'synthetic-qa-owner','oai-authenticated-user-email':'owner@example.test'};
const get=async p=>{const r=await fetch(base+p,{headers:auth});assert.equal(r.status,200,await r.clone().text());return r.json();};
const command=async(action,data,key=crypto.randomUUID())=>{const before=await get('/api/config-execution/state');const r=await fetch(base+'/api/config-execution/commands',{method:'POST',headers:{...auth,origin:base,'Content-Type':'application/json','If-Match':String(before.revision),'Idempotency-Key':key},body:JSON.stringify({action,data,reason:'Synthetic isolated QA'})});assert.equal(r.status,200,await r.clone().text());return r.json();};
for(const p of ['/api/state','/api/config-execution/state','/api/config-execution/summary','/api/config-execution/export.json']){assert.equal((await fetch(base+p)).status,403);assert.equal((await fetch(base+p,{headers:{...auth,'oai-authenticated-user-email':'other@example.test'}})).status,403);}
const before=await get('/api/state');
const page=await fetch(base+'/?execution=1&asset=GOLD&date=2026-11-18&action=dca',{headers:auth});assert.equal(page.status,200);assert.match(await page.text(),/配置执行/);
const anonymous=await fetch(base+'/?execution=1&asset=GOLD&date=2026-11-18&action=dca',{redirect:'manual'});assert.equal(anonymous.status,307);assert.match(anonymous.headers.get('location'),/execution/);
const key=crypto.randomUUID();
const entry={asset:'CSI300',side:'buy',date:'2026-11-18',amountMinor:'123456'};
let s=await get('/api/config-execution/state');const count=s.trades.length;
await command('record',entry,key);await command('record',entry,key);
s=await get('/api/config-execution/state');assert.equal(s.trades.length,count+1);
const t=s.trades.at(-1);assert.equal(t.status,'recorded');assert.equal(t.priceDate,null);assert.equal(t.feeMinor,null);assert.equal(t.evidence,'');
await command('record',{...entry,id:t.id,amountMinor:'130000'});
s=await get('/api/config-execution/state');assert.equal(s.trades.find(x=>x.id===t.id).executedMinor,'130000');
assert(s.audits.some(a=>a.entityId===t.id&&a.before?.executedMinor==='123456'));
await command('simple-plan',{asset:'NASDAQ100',startDate:'2026-11-18',amountMinor:'25000',frequency:'daily'});
s=await get('/api/config-execution/state');const plan=s.plans.at(-1);
assert(s.trades.some(t=>t.planId===plan.id&&t.plannedDate==='2026-11-18'&&t.status==='recorded'&&!t.manualOverride));
const autoCount=s.trades.filter(t=>t.planId===plan.id).length;
for(let i=0;i<2;i++){const r=await fetch(base+'/api/recurring-investments',{method:'POST'});assert.equal(r.status,200);}
s=await get('/api/config-execution/state');assert.equal(s.trades.filter(t=>t.planId===plan.id).length,autoCount);
const verify=await get('/api/recurring-investments');assert(verify.enrolledPlans>0);
assert.equal(verify.calendar.availableThrough,'2027-12-31');assert.deepEqual(verify.calendar.missingYears,[]);
for(const frequency of ['weekdays','trading']){
 await command('simple-plan',{asset:'GOLD',startDate:'2026-10-01',endDate:'2026-10-10',amountMinor:'25000',frequency});
 const saved=await get('/api/config-execution/state');const p=saved.plans.at(-1);
 assert.deepEqual(saved.trades.filter(t=>t.planId===p.id).map(t=>t.plannedDate).sort(),frequency==='weekdays'?['2026-10-08','2026-10-09','2026-10-10']:['2026-10-08','2026-10-09']);
}
await command('simple-plan',{id:plan.id,status:'paused'});await command('simple-plan',{id:plan.id,status:'active'});await command('simple-plan',{id:plan.id,status:'stopped'});
await command('delete-record',{id:t.id});
const journal=await get('/api/config-execution/summary');assert.equal(journal.schemaVersion,'execution.journal.v2');assert.equal('totalAssetsCnyMinor' in journal,false);assert.equal('reconciliation' in journal,false);
for(const name of ['read_capital','read_config_execution']){const r=await fetch(base+'/mcp',{method:'POST',headers:auth,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:name==='read_capital'?{section:'summary'}:{}}})});assert.equal(r.status,200);const result=(await r.json()).result;assert.equal(result.isError,undefined);if(name==='read_config_execution'){assert.equal(result.structuredContent.schemaVersion,'execution.journal.v2');assert.equal('totalAssetsCnyMinor' in result.structuredContent,false);}}
assert.deepEqual(await get('/api/state'),before);
const csv=await fetch(base+'/api/config-execution/export.csv',{headers:auth});assert.equal(csv.status,200);assert.match(await csv.text(),/requestedMinor/);
const denied=await fetch(base+'/api/config-execution/commands',{method:'POST',headers:{...auth,origin:'https://evil.test','Content-Type':'application/json'},body:'{}'});assert.equal(denied.status,403);
console.log('Real Worker/D1 smoke passed: owner and non-owner authorization, login prefill return, simple cash records, replay, edit/delete, automatic plan backfill and deduplication, plan lifecycle, MCP, export and unchanged capital snapshots.');
