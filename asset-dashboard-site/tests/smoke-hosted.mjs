// Run against the disposable local D1 preview only. Never accepts a production URL.
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:5173';
const auth={Cookie:'__sites_local_auth=1'};
const get=path=>fetch(origin+'/api/'+path,{headers:auth});
const post=(path,body,revision,extra={})=>fetch(origin+'/api/'+path,{method:'POST',headers:{...auth,Origin:origin,'Content-Type':'application/json',...(revision?{'If-Match':revision}:{}),...extra},body:JSON.stringify(body)});
const response=await get('state');assert.equal(response.status,200);
const initial=await response.json(), revision=response.headers.get('X-Capital-Revision');assert.ok(revision);
assert.equal((await fetch(origin+'/api/state')).status,403);
assert.equal((await post('policy',initial.policies[0],revision,{Origin:'https://example.invalid'})).status,403);
assert.equal((await post('policy',initial.policies[0],'0')).status,409);
assert.equal((await post('snapshots',{snapshots:[{date:'bad'}]},revision)).status,400);
const backup=await (await post('backup',{},revision)).json();assert.deepEqual(backup.payload.state,initial);
const csv=await get('export.csv');assert.equal(csv.status,200);assert.match(await csv.text(),/total_assets/);
try {
 const results=await Promise.all([post('policy',initial.policies[0],revision),post('policy',initial.policies[0],revision)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const after=await get('state');const latestRevision=after.headers.get('X-Capital-Revision');
 assert.equal(Number(latestRevision),Number(revision)+1);
 const restore=await post('restore',backup.payload,latestRevision);assert.equal(restore.status,200);
 assert.deepEqual(await (await get('state')).json(),initial);
 console.log('PASS: owner authentication, same-origin enforcement, stale version rejection, atomic concurrent writes, invalid input, backup/restore, CSV. Local preview data unchanged.');
} catch(error) {
 const current=await get('state');await post('restore',backup.payload,current.headers.get('X-Capital-Revision'));throw error;
}
