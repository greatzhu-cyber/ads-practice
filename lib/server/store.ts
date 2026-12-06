import { env } from 'cloudflare:workers';
import type { Answer, Attempt, Grade, Paper, Question, Scope } from '../types';
import { getPaper } from './catalog';
import { answeredScope, scopeScore, selectedAnswers } from './scope';
import { aggregate, enqueueChunk, plannedJobs, refreshJobs, type Job, type JudgeEnv } from './judge';
export type Row={partial_reviews?:Attempt['partialReviews'];locked_question_ids?:string;mode:'full'|'partial'|'single';scope:string;parent_id:string|null;id:string;owner:string;paper_id:string;status:string;answers:string;flags:string;results:string;jobs:string;error:string|null;created_at:number;updated_at:number;submitted_at:number|null};
export const runtime=()=>env as Cloudflare.Env & JudgeEnv;
export function identity(req:Request){const id=req.headers.get('oai-authenticated-user-id');if(id&&req.headers.get('oai-authenticated-user-email'))return id;if(import.meta.env.DEV)return 'preview-owner';throw Object.assign(Error('请先登录后再作答。'),{status:401});}
export function db(){if(!env.DB)throw Error('数据库未就绪，请稍后再试。');return env.DB;}
// Submitted partial snapshots are the durable source of locks, including old
// submissions. Draft review feedback comes only from owner-matched submitted snapshots.
export async function findAttempt(id:string,owner:string){
 const row=await db().prepare(`SELECT draft.*,
  (SELECT json_group_array(DISTINCT scoped.key)
   FROM attempts AS partial, json_each(partial.scope) AS scoped
   WHERE partial.parent_id=draft.id AND partial.owner=draft.owner AND partial.mode='partial') AS locked_question_ids
  FROM attempts AS draft WHERE draft.id=? AND draft.owner=?`).bind(id,owner).first<Row>();
 if(!row)throw Object.assign(Error('找不到这份作答记录。'),{status:404});
 if(row.status==='draft'||row.mode==='partial'&&row.parent_id){
  const children=await db().prepare("SELECT id,status,error,results,scope,answers FROM attempts WHERE parent_id=? AND owner=? AND paper_id=? AND mode='partial' AND id!=? AND submitted_at<=? ORDER BY submitted_at DESC,rowid DESC").bind(row.status==='draft'?row.id:row.parent_id,owner,row.paper_id,row.id,row.status==='draft'?Number.MAX_SAFE_INTEGER:row.submitted_at).all<Pick<Row,'id'|'status'|'error'|'results'|'scope'|'answers'>>();
  row.partial_reviews=children.results.map(child=>({answers:Object.fromEntries(Object.entries(JSON.parse(child.answers)).filter(([id])=>Object.hasOwn(JSON.parse(child.scope),id))) as Record<string,Answer>,attemptId:child.id,status:child.status,error:child.error,results:(JSON.parse(child.results) as Grade[]).filter(g=>Object.hasOwn(JSON.parse(child.scope),g.questionId))}));
 }
 return row;
}
export const lockedQuestions=(row:Row):string[]=>JSON.parse(row.locked_question_ids||'[]');

export async function saveDraft(row:Row,answers:Record<string,Answer>,flags:string[]){
 const locked=lockedQuestions(row),saved=JSON.parse(row.answers) as Record<string,Answer>;
 const sameAnswer=(a:Answer|undefined,b:Answer|undefined)=>{
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b))return a.code===b.code&&a.language===b.language;
  return JSON.stringify(a)===JSON.stringify(b);
 };
 if(locked.some(id=>!sameAnswer(saved[id],answers[id])))throw Object.assign(Error('部分评测过的题目已锁定，不能修改或清空答案。请刷新后继续其他题目。'),{status:409});
 // Compare-and-swap plus the live snapshot check prevents a stale tab from
 // changing a question if another request partially submits it in the meantime.
 const result=await db().prepare(`UPDATE attempts SET answers=?,flags=?,updated_at=?
  WHERE id=? AND owner=? AND status='draft' AND answers=?
  AND NOT EXISTS (
   SELECT 1 FROM attempts AS partial, json_each(partial.scope) AS scoped
   WHERE partial.parent_id=attempts.id AND partial.owner=attempts.owner AND partial.mode='partial'
   AND scoped.key NOT IN (SELECT value FROM json_each(?)))`)
  .bind(JSON.stringify(answers),JSON.stringify(flags),Date.now(),row.id,row.owner,row.answers,JSON.stringify(locked)).run();
 if(!result.meta.changes)throw Object.assign(Error('作答或评测状态已更新，请刷新后继续答题。'),{status:409});
 return findAttempt(row.id,row.owner);
}
export function publicAttempt(row:Row):Attempt{
 const paper=getPaper(row.paper_id)!;
 const snapshot:Grade[]=row.status==='draft'?[]:JSON.parse(row.results);
 const results=row.mode==='single'
  ? snapshot.map(({questionId,score,maxScore,verdict,cases})=>({questionId,score,maxScore,verdict,cases}))
  : snapshot;
 const scope:Scope|undefined=row.mode==='full'?undefined:JSON.parse(row.scope);
 const currentPaperMax=paper.questions.reduce((sum,q)=>sum+q.points,0);
 const savedMax=results.length?results.reduce((sum,result)=>sum+result.maxScore,0):undefined;
 return {
  judgeBackend:(JSON.parse(row.jobs) as Job[]).some(j=>j.token?.startsWith('local:'))?'本地 OJ':undefined,
  partialReviews:row.partial_reviews,mode:row.mode,parentDraftId:row.parent_id,scope,lockedQuestionIds:row.status==='draft'?lockedQuestions(row):undefined,
  paperMaxScore:scope?currentPaperMax:savedMax??currentPaperMax,
  id:row.id,paperId:row.paper_id,paperTitle:paper.title,status:row.status,
  answers:JSON.parse(row.answers),flags:JSON.parse(row.flags),results,
  createdAt:row.created_at,updatedAt:row.updated_at,submittedAt:row.submitted_at,error:row.error,
  score:Math.round(results.reduce((sum,result)=>sum+result.score,0)*100)/100,
  maxScore:savedMax??(scope?scopeScore(paper,scope):currentPaperMax),
  sourceNotes:row.status==='draft'||scope?undefined:paper.sourceNotes
 };
}
export async function processAttempt(row:Row,onlyQuestionId?:string){
 if(row.status!=='judging')return row;
 const paper=getPaper(row.paper_id)!;const answers=JSON.parse(row.answers);const jobs:Job[]=JSON.parse(row.jobs);let error:string|null=null;
 try{
  const settings=runtime();
  // Runtime binding objects can expose secrets through getters rather than enumerable properties.
  const judgeEnv:JudgeEnv={JUDGE0_URL:settings.JUDGE0_URL,JUDGE0_TOKEN:settings.JUDGE0_TOKEN,
   JUDGE0_C_ID:settings.JUDGE0_C_ID,JUDGE0_CPP_ID:settings.JUDGE0_CPP_ID,LOCAL_JUDGE_KEY:settings.LOCAL_JUDGE_KEY,
   DB:db(),LOCAL_ATTEMPT_ID:row.id,LOCAL_OWNER:row.owner};
  const activeJobs=onlyQuestionId?jobs.filter(j=>j.questionId===onlyQuestionId):jobs;
  if(activeJobs.some(j=>!j.token&&j.verdict==='QUEUED'))await enqueueChunk(paper,answers,activeJobs,judgeEnv);
  else await refreshJobs(paper,activeJobs,judgeEnv,answers);
 }catch(e){error=e instanceof Error?e.message:'评测服务暂不可用。';}
 // A refresh advances program jobs. Objective grades are fixed at submission.
 const savedGrades=new Map((JSON.parse(row.results) as Grade[]).map(grade=>[grade.questionId,grade]));
 const programIds=new Set(paper.questions.filter(q=>q.judge).map(q=>q.id));
 const results=aggregate(paper,answers,jobs,row.mode==='full'?undefined:JSON.parse(row.scope))
  .map(grade=>{
   const saved=savedGrades.get(grade.questionId);
   // Newly completed programming questions must not rescore a historical
   // EXCLUDED snapshot while unrelated jobs from that attempt are refreshed.
   return saved?.verdict==='EXCLUDED'||!programIds.has(grade.questionId)?saved??grade:grade;
  });
 const hasPending=jobs.some(j=>['QUEUED','RUNNING'].includes(j.verdict));
 const systemError=jobs.some(j=>j.verdict==='SYSTEM_ERROR');
 const status=error||systemError?'error':hasPending?'judging':'completed';
 const updated=Date.now();await db().prepare('UPDATE attempts SET status=?,jobs=?,results=?,error=?,updated_at=? WHERE id=? AND owner=? AND status=\'judging\'').bind(status,JSON.stringify(jobs),JSON.stringify(results),error||(systemError?'评测服务发生内部错误，可重新评测未完成的测试点。':null),updated,row.id,row.owner).run();
 return await findAttempt(row.id,row.owner);
}
export async function saveSubmit(row:Row,paper:Paper){
 const jobs=plannedJobs(paper,JSON.parse(row.answers)),results=aggregate(paper,JSON.parse(row.answers),jobs);const now=Date.now();
 const updated=await db().prepare('UPDATE attempts SET status=?,jobs=?,results=?,submitted_at=?,updated_at=? WHERE id=? AND owner=? AND status=\'draft\' AND answers=?').bind(jobs.length?'judging':'completed',JSON.stringify(jobs),JSON.stringify(results),now,now,row.id,row.owner,row.answers).run();
 if(!updated.meta.changes)throw Object.assign(Error('作答或提交状态已更新，请刷新后再提交。'),{status:409});
 return findAttempt(row.id,row.owner);
}

export async function savePartial(row:Row,paper:Paper,selected?:string[]){
 if(row.status!=='draft')throw Object.assign(Error('请从草稿提交部分评测。'),{status:409});
 const locked=lockedQuestions(row);
 if(selected?.some(id=>locked.includes(id)))throw Object.assign(Error('部分评测过的题目已锁定，请仅选择未评测题目。'),{status:409});
 const allAnswers=JSON.parse(row.answers),scope=answeredScope(paper,allAnswers,selected??paper.questions.filter(q=>!locked.includes(q.id)).map(q=>q.id));
 if(!Object.keys(scope).length)throw Object.assign(Error('请至少选择一道已作答的题目。'),{status:400});
 const answers=selectedAnswers(allAnswers,scope),jobs=plannedJobs(paper,answers),results=aggregate(paper,answers,jobs,scope),id=crypto.randomUUID(),now=Date.now();
 const inserted=await db().prepare(`INSERT INTO attempts (id,owner,paper_id,mode,scope,parent_id,status,answers,flags,results,jobs,created_at,updated_at,submitted_at)
  SELECT ?,draft.owner,draft.paper_id,'partial',?,draft.id,?,?,draft.flags,?,?,draft.created_at,?,?
  FROM attempts AS draft WHERE draft.id=? AND draft.owner=? AND draft.status='draft' AND draft.answers=?
  AND NOT EXISTS (
   SELECT 1 FROM attempts AS partial, json_each(partial.scope) AS scoped
   WHERE partial.parent_id=draft.id AND partial.owner=draft.owner AND partial.mode='partial'
   AND scoped.key IN (SELECT key FROM json_each(?)))`)
  .bind(id,JSON.stringify(scope),jobs.length?'judging':'completed',JSON.stringify(answers),JSON.stringify(results),JSON.stringify(jobs),now,now,row.id,row.owner,row.answers,JSON.stringify(scope)).run();
 if(!inserted.meta.changes)throw Object.assign(Error('作答或评测状态已更新，请刷新后重新选择未评测题目。'),{status:409});
 return findAttempt(id,row.owner);
}

export async function latestSingle(row:Row,questionId:string,pendingOnly=false){
 const scope=JSON.stringify({[questionId]:null});
 return db().prepare(`SELECT * FROM attempts WHERE owner=? AND parent_id=? AND mode='single' AND scope=?
  ${pendingOnly?"AND status='judging'":''} ORDER BY submitted_at DESC, rowid DESC LIMIT 1`)
  .bind(row.owner,row.id,scope).first<Row>();
}

export async function saveSingle(row:Row,paper:Paper,question:Question,value:unknown){
 if(row.status!=='draft')throw Object.assign(Error('请在答题草稿中提交本题。'),{status:409});
 if(lockedQuestions(row).includes(question.id))throw Object.assign(Error('本题已部分评测，作答已锁定。'),{status:409});
 const answers=validateAnswers(paper,{[question.id]:value});
 const scope=answeredScope(paper,answers,[question.id]);
 if(!Object.hasOwn(scope,question.id))throw Object.assign(Error('请先填写本题代码。'),{status:400});
 const jobs=plannedJobs(paper,answers),results=aggregate(paper,answers,jobs,scope);
 const id=crypto.randomUUID(),now=Date.now(),scopeJson=JSON.stringify(scope);
 const inserted=await db().prepare(`INSERT INTO attempts (id,owner,paper_id,mode,scope,parent_id,status,answers,results,jobs,created_at,updated_at,submitted_at)
  SELECT ?,owner,paper_id,'single',?,id,'judging',?,?,?,?,?,?
  FROM attempts WHERE id=? AND owner=? AND status='draft'
  AND NOT EXISTS (SELECT 1 FROM attempts WHERE owner=? AND parent_id=? AND mode='single' AND scope=? AND status='judging')
  AND NOT EXISTS (
   SELECT 1 FROM attempts AS partial, json_each(partial.scope) AS scoped
   WHERE partial.owner=? AND partial.parent_id=? AND partial.mode='partial' AND scoped.key=?)`)
  .bind(id,scopeJson,JSON.stringify(answers),JSON.stringify(results),JSON.stringify(jobs),now,now,now,row.id,row.owner,row.owner,row.id,scopeJson,row.owner,row.id,question.id).run();
 if(inserted.meta.changes)return findAttempt(id,row.owner);
 const pending=await latestSingle(row,question.id,true);
 if(pending){
  const previous=(JSON.parse(pending.answers) as Record<string,Answer>)[question.id];
  const submitted=answers[question.id];
  if(previous&&submitted&&typeof previous==='object'&&typeof submitted==='object'
   &&!Array.isArray(previous)&&!Array.isArray(submitted)
   &&previous.code===submitted.code&&previous.language===submitted.language)return pending;
  throw Object.assign(Error('本题已有评测在进行，请先查看上次提交。'),{status:409});
 }
 throw Object.assign(Error('草稿状态已更新，请刷新后再试。'),{status:409});
}

export function json(value:unknown,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export function failure(e:unknown){return json({error:e instanceof Error?e.message:'请求失败，请稍后重试。'},(e as {status?:number})?.status||500);}
export function checkOrigin(req:Request){const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw Object.assign(Error('不允许跨站写入。'),{status:403});}
export function validateAnswers(paper:Paper,value:unknown):Record<string,Answer>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Object.assign(Error('作答格式错误'),{status:400});
 const a=value as Record<string,Answer>,out:Record<string,Answer>={};
 for(const q of paper.questions){const v=a[q.id];if(v===undefined)continue;
  if(q.type==='blanks'){if(!Array.isArray(v)||v.length!==q.judge!.solutions.length||v.some(x=>typeof x!=='string'||x.length>4096))throw Object.assign(Error('填空作答格式或长度错误。'),{status:400});out[q.id]=v;}
  else if(q.type==='code'){if(!v||typeof v!=='object'||Array.isArray(v)||typeof v.code!=='string'||new TextEncoder().encode(v.code).length>16384||!['c','cpp'].includes(v.language))throw Object.assign(Error('程序长度不得超过16KB，语言须为C或C++。'),{status:400});out[q.id]=v;}
  else if(q.type==='multiple'){if(!Array.isArray(v)||v.length>10||v.some(x=>!q.options?.some(o=>o.key===x)))throw Object.assign(Error('选项不合法。'),{status:400});out[q.id]=[...new Set(v)];}
  else{if(typeof v!=='string'||!(q.type==='boolean'?['T','F','']:['',...(q.options?.map(o=>o.key)||[])]).includes(v))throw Object.assign(Error('选项不合法。'),{status:400});out[q.id]=v;}
 }
 return out;
}
