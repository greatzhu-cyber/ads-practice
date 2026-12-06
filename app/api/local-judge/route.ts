import {timingSafeEqual} from 'node:crypto';
import {runtime,db,json,failure,findAttempt,processAttempt,type Row} from '@/lib/server/store';
import type {LocalPayload,LocalResult} from '@/lib/server/local-queue';
import type {Job} from '@/lib/server/judge';
import type {Grade} from '@/lib/types';

export async function POST(req:Request){try{
 const key=runtime().LOCAL_JUDGE_KEY,provided=req.headers.get('x-local-judge-key')||'';
 const expected=new TextEncoder().encode(key||''),actual=new TextEncoder().encode(provided);
 if(!key||actual.length!==expected.length||!timingSafeEqual(actual,expected))return json({error:'Unauthorized'},401);
 if(Number(req.headers.get('content-length')||0)>1500000)return json({error:'Too large'},413);
 const raw=await req.text();if(new TextEncoder().encode(raw).length>1500000)return json({error:'Too large'},413);
 const body=JSON.parse(raw),now=Date.now();
 // Machine-authenticated maintenance can resume an already submitted snapshot.
 // It cannot submit drafts, change answers or assign a score supplied by the caller.
 if(body.action==='advance-attempt'){
  if(typeof body.attemptId!=='string'||!/^[a-f0-9-]{36}$/.test(body.attemptId)||typeof body.questionId!=='string'||body.questionId.length>200)
   return json({error:'Invalid attempt'},400);
  const stored=await db().prepare('SELECT * FROM attempts WHERE id=?').bind(body.attemptId).first<Row>();
  if(!stored)return json({error:'Not found'},404);
  if(stored.status==='draft')return json({error:'Drafts cannot be submitted by a worker'},409);
  const jobs:Job[]=JSON.parse(stored.jobs);
  if(!jobs.some(j=>j.questionId===body.questionId))return json({error:'Question was not submitted'},404);
  if(stored.status==='error'){
   jobs.forEach(j=>{if(j.questionId===body.questionId&&j.verdict==='SYSTEM_ERROR'){
    j.verdict='QUEUED';j.retry=(j.retry||0)+1;delete j.token;delete j.diagnostic;
   }});
   await db().prepare("UPDATE attempts SET status='judging',jobs=?,error=NULL,updated_at=? WHERE id=? AND owner=? AND status='error'")
    .bind(JSON.stringify(jobs),now,stored.id,stored.owner).run();
  }
  const updated=await processAttempt(await findAttempt(stored.id,stored.owner),body.questionId);
  const grade=(JSON.parse(updated.results) as Grade[]).find(g=>g.questionId===body.questionId);
  return json({status:updated.status,error:updated.error,grade:grade&&{questionId:grade.questionId,score:grade.score,maxScore:grade.maxScore,verdict:grade.verdict,
   cases:grade.cases?.map(({index,blank,verdict,points,maxPoints,timeMs,memoryKb})=>({index,blank,verdict,points,maxPoints,timeMs,memoryKb}))},
   backend:(JSON.parse(updated.jobs) as Job[]).some(j=>j.questionId===body.questionId&&j.token?.startsWith('local:'))?'local':'Judge0'});
 }
 // Authenticated fixed-code probe checks the complete Site -> PC -> Site path
 // without touching any visitor's attempts, answers or grades.
 if(body.action==='probe'){
  const id=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
  const payload:LocalPayload={language:'c',source:'#include <stdio.h>\nint main(void){puts("42");return 0;}',stdin:'',timeMs:1000,memoryMb:64};
  await db().prepare("DELETE FROM local_jobs WHERE owner='__worker_probe__' AND expires_at<?").bind(now).run();
  const inserted=await db().prepare("INSERT INTO local_jobs(id,owner,payload,status,created_at,expires_at) SELECT ?,'__worker_probe__',?,'queued',?,? WHERE NOT EXISTS(SELECT 1 FROM local_jobs WHERE owner='__worker_probe__')")
   .bind(id,JSON.stringify(payload),now,now+120000).run();
  return json({id:inserted.meta.changes?id:null},inserted.meta.changes?201:429);
 }
 if(body.action==='probe-result'){
  if(typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id))return json({error:'Invalid probe'},400);
  const row=await db().prepare("SELECT status,result FROM local_jobs WHERE id=? AND owner='__worker_probe__'").bind(body.id).first<{status:string;result:string|null}>();
  if(!row)return json({error:'Probe not found'},404);
  if(row.status!=='done')return json({status:row.status});
  const result=JSON.parse(row.result!) as LocalResult;
  await db().prepare("DELETE FROM local_jobs WHERE id=? AND owner='__worker_probe__'").bind(body.id).run();
  return json({status:result.status,passed:result.status==='OK'&&result.stdout.trim()==='42',timeMs:result.timeMs,memoryKb:result.memoryKb});
 }
 if(body.action==='claim'||body.action==='heartbeat'){
  if(typeof body.ready!=='boolean')return json({error:'Invalid readiness'},400);
  await db().batch([
   db().prepare('INSERT INTO local_worker(id,seen_at,ready) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET seen_at=excluded.seen_at,ready=excluded.ready').bind(now,body.ready?1:0),
   db().prepare('DELETE FROM local_jobs WHERE expires_at<?').bind(now),
  ]);
  if(!body.ready||body.action==='heartbeat')return json({jobs:[]});
  const lease=crypto.randomUUID();
  // UPDATE ... RETURNING atomically claims one bounded pair; expired leases can be retried.
  const claimed=await db().prepare(`UPDATE local_jobs SET status='leased',lease=?,lease_until=?
   WHERE id IN (SELECT id FROM local_jobs WHERE expires_at>? AND
   (status='queued' OR (status='leased' AND lease_until<?)) ORDER BY created_at,id LIMIT 2)
   RETURNING id,payload`).bind(lease,now+70000,now,now).all<{id:string;payload:string}>();
  return json({jobs:claimed.results.map(row=>({id:row.id,lease,payload:JSON.parse(row.payload) as LocalPayload}))});
 }
 if(body.action==='complete'){
  if(typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id)||typeof body.lease!=='string')return json({error:'Invalid job'},400);
  const r=body.result as LocalResult;
  if(!r||!['OK','CE','RE','TLE','MLE','OLE','SE'].includes(r.status)||typeof r.stdout!=='string'||r.stdout.length>1048576||
    (r.diagnostic!==undefined&&(typeof r.diagnostic!=='string'||r.diagnostic.length>4000))||
    !Number.isFinite(r.timeMs)||r.timeMs<0||r.timeMs>60000||!Number.isFinite(r.memoryKb)||r.memoryKb<0||r.memoryKb>524288)
   return json({error:'Invalid result'},400);
  const result=await db().prepare("UPDATE local_jobs SET status='done',result=?,payload='{}',lease=NULL,lease_until=NULL WHERE id=? AND lease=? AND status='leased' AND lease_until>? AND expires_at>?")
   .bind(JSON.stringify({status:r.status,stdout:r.stdout,diagnostic:r.diagnostic?.slice(0,4000),timeMs:r.timeMs,memoryKb:r.memoryKb}),body.id,body.lease,now,now).run();
  return json({accepted:!!result.meta.changes},result.meta.changes?200:409);
 }
 return json({error:'Invalid action'},400);
}catch(e){return failure(e)}}
