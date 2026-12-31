// Disposable local D1 only. Test fixtures below exercise validation, never a model assessment.
import assert from 'node:assert/strict'
const base='http://127.0.0.1:4499'
const owner={'oai-authenticated-user-id':'synthetic-mcp-owner','oai-authenticated-user-email':'owner@example.test'}
const uuid=()=>crypto.randomUUID()
const rpc=async (name,args={},headers=owner)=>fetch(base+'/mcp',{method:'POST',redirect:'error',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:uuid(),method:'tools/call',params:{name,arguments:args}})})
async function call(name,args={},error=false){
 const res=await rpc(name,args)
 assert.equal(res.status,200)
 const {result}=await res.json()
 assert.equal(!!result.isError,error, name+' response mismatch')
 return result.structuredContent
}
for(const hdr of [{},{...owner,'oai-authenticated-user-email':'other@example.test'}]){
 for(const name of ['claim_reviews','seal_review','get_review','list_review_summaries','list_cases','get_battle_summary'])
 assert.equal((await rpc(name,{},hdr)).status,403)
 assert.equal((await fetch(base+'/api/battle',{headers:hdr})).status,403)
}
const read=()=>call('read_config_execution')
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date())
const entry={asset:'CSI300',side:'buy',date:today,execution_status:'confirmed',amount_yuan:'123.00',note:'UNTRUSTED_TEST_ONLY',user_confirmed:true}
const create=async (rev,key=uuid(),fail=false)=>call('create_execution_entry',{...entry,idempotency_key:key,expected_revision:rev},fail)
const rev=(await read()).revision
const one=await create(rev)
await create(rev,uuid(),true)
const key=uuid(),two=await create(rev+1,key)
assert.equal((await create(rev+1,key)).entry_id,two.entry_id)
const three=await create(rev+2)
assert.equal((await read()).revision,rev+3)
const id={entry_id:one.entry_id}
const claims=await Promise.all([1,2,3].map(()=>call('claim_reviews',id)))
const jobs=claims.map(x=>x.job).filter(Boolean)
assert.equal(jobs.length,1)
const j=jobs[0]
assert(!JSON.stringify(j).includes(entry.note))
const args=Object.fromEntries(['entry_id','job_id','economic_version','digest','lease'].map(k=>[k,j[k]]))
const label={rating:'insufficient_data',reason:'仅测试格式'}
Object.assign(args,{idempotency_key:uuid(),model:'isolated-contract-fixture',result:{status:'insufficient_data',p_user_win_bp:null,evidence:[],counterpoint:'测试',missing:j.input.missing.length?j.input.missing:["test-only"],execution:label,fit:label}})
await call('seal_review',{...args,lease:'invalid'},true)
await call('seal_review',{...args,digest:'invalid'},true)
await call('seal_review',{...args,result:{...args.result,evidence:[{field:'not-in-facts',text:'test'}]}},true)
assert.equal((await call('get_review',id)).error,'证据或格式校验失败')
const saved=await call('seal_review',args)
const checked=await call('get_review',id)
for(const state of [saved,checked,checked.versions[0]]){
 assert.equal(state.status,'sealed')
 for(const key of ['lease','until','error'])assert.equal(state[key],null)
}
assert.equal((await call('claim_reviews',id)).job,null)
assert.equal((await call('get_battle_summary')).summary.n,0)
assert.equal(saved.official,false)
assert.deepEqual(await call('seal_review',args),saved)
assert.equal((await call('get_review',id)).review_id,saved.review_id)
await call('seal_review',{...args,result:{...args.result,counterpoint:'changed'}},true)
assert.equal((await read()).revision,rev+3)
const edit=async changes=>call('update_execution_entry',{...id,changes,expected_revision:(await read()).revision,idempotency_key:uuid(),user_confirmed:true,reason:'isolated QA'})
await edit({note:'UNTRUSTED_TEST_ONLY_2'})
assert.equal((await call('get_review',id)).versions.length,1)
await edit({amount_yuan:'234'})
assert.equal((await call('get_review',id)).review_id,saved.review_id)
assert.equal((await call('claim_reviews',id)).job,null)
const summaries=await call('list_review_summaries',{ids:[one.entry_id,two.entry_id,three.entry_id]})
assert.equal(summaries.total,3)
assert.equal(summaries.cases.find(x=>x.id===one.entry_id).reused,12300)
await edit({execution_status:'cancelled'})
assert.equal((await call('get_review',id)).versions[0].kind,'withdrawn')
assert.equal((await call('list_cases',id)).total,0)
console.log('PASS: isolated D1 authorization, stale revision, retries, lease race, seal, conflict, amount-only reuse, withdrawal')
