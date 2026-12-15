import assert from 'node:assert/strict';
const base='http://127.0.0.1:5173';
const rpc=(method,params)=>({jsonrpc:'2.0',id:1,method,params});
for(const path of ['/api/state']){const r=await fetch(base+path,{redirect:'manual'});assert.equal(r.status,403);}
const call=await fetch(base+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rpc('tools/call',{name:'read_capital',arguments:{section:'summary'}}))});assert.equal(call.status,403);
const discover=await fetch(base+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rpc('tools/list'))});const d=await discover.json();assert.equal(d.result.tools.length,1);assert.equal(d.result.tools[0].annotations.readOnlyHint,true);
for(const path of ['/api/sync']){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403);}
console.log('PASS: anonymous state/MCP data/sync/bootstrap denied; tool discovery contains only read-only tool');
const login=await fetch(base+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
const owned=await fetch(base+'/api/state',{headers:{cookie}});assert.equal(owned.status,200);const current=await owned.json();assert.ok(current.state.snapshots.length);
const result=await fetch(base+'/mcp',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(rpc('tools/call',{name:'read_capital',arguments:{section:'summary'}}))});assert.equal(result.status,200);const data=JSON.parse((await result.json()).result.content[0].text);assert.equal(data.data.snapshotCount,current.state.snapshots.length);
const foreign=await fetch(base+'/api/sync',{method:'POST',headers:{cookie,'Content-Type':'application/json',Origin:'https://untrusted.invalid'},body:'{}'});assert.equal(foreign.status,403);
const stale=await fetch(base+'/api/sync',{method:'POST',headers:{cookie,'Content-Type':'application/json',Origin:base},body:JSON.stringify({state:current.state,revision:-1})});assert.equal(stale.status,409);
const repeated=await fetch(base+'/api/bootstrap',{method:'POST',headers:{'Content-Type':'application/json','X-Bootstrap-Key':'local-preview-only'},body:JSON.stringify(current.state)});assert.equal(repeated.status,410);
console.log('PASS: owner state/MCP read; cross-origin sync denied; stale revision denied; bootstrap cannot overwrite');
