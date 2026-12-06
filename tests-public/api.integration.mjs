import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),wrequire=createRequire(require.resolve('wrangler/package.json'));
const {Miniflare}=wrequire('miniflare');
const mf=new Miniflare({modules:[{type:'ESModule',path:path.resolve('dist/server/index.js')},...fs.readdirSync('dist/server',{recursive:true}).filter(f=>f.endsWith('.js')&&f!=='index.js').map(f=>({type:'ESModule',path:path.resolve('dist/server',f)}))],modulesRoot:path.resolve('dist/server'),compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],outboundService:()=>{throw Error('Public demo tests must not contact an evaluator');}});
try{
 const db=await mf.getD1Database('DB');for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of fs.readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint').filter(s=>s.trim()))await db.prepare(sql).run();
 const call=(url,method='GET',body,owner='demo-owner')=>mf.dispatchFetch('https://practice.test'+url,{method,headers:{...(owner?{'oai-authenticated-user-id':owner,'oai-authenticated-user-email':owner+'@test.invalid'}:{}),'Content-Type':'application/json',...(method==='GET'?{}:{Origin:'https://practice.test'})},body:body===undefined?undefined:JSON.stringify(body)});
 const read=async(...args)=>{const r=await call(...args);assert(r.ok,await r.clone().text());return r.json();};
 const catalog=await read('/api/papers');assert.equal(catalog.length,1);assert.equal(catalog[0].id,'public-demo');
 const paper=await read('/api/papers/public-demo');assert(!('answer' in paper.questions[0]));
 const draft=await read('/api/attempts','POST',{paperId:'public-demo'});
 await read('/api/attempts/'+draft.id,'PATCH',{answers:{'demo-1':'T'},flags:[]});
 const result=await read('/api/attempts/'+draft.id+'/partial','POST',{questionIds:['demo-1']});assert.equal(result.status,'completed');assert.equal(result.score,1);
 assert.equal((await call('/api/attempts/'+result.id,'GET',undefined,'other-owner')).status,404);
 assert.equal((await call('/api/attempts/'+result.id,'GET',undefined,null)).status,401);
 console.log('PASS: public demo catalog, answer protection, partial grading and owner isolation; no external traffic.');
}finally{await mf.dispose();}
