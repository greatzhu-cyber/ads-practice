import type { Answer, Grade, Paper, Question, CaseResult, Scope } from '../types';
import { compileSource, getTests, type TestCase } from './tests';
import { limitGrade } from './scope';
import {enqueueLocal,pollLocal,localReady,type LocalEnv,type LocalPayload} from './local-queue';
export type Job = { questionId:string; blank:number; index:number; maxPoints:number; scoring?:'all-or-nothing'; blankMaxPoints?:number; test?:TestCase; token?:string; submittedAt?:number; retry?:number; verdict:string; timeMs:number|null; memoryKb:number|null; diagnostic?:string };
export interface JudgeEnv extends LocalEnv { JUDGE0_URL?:string; JUDGE0_TOKEN?:string; JUDGE0_C_ID?:string; JUDGE0_CPP_ID?:string }
class ServiceError extends Error { fallback=true; }
const b64=(s:string)=>{const bytes=new TextEncoder().encode(s);let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary);};
const unb64=(s:string|null|undefined)=>{if(!s)return '';try{return new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))}catch{return s}};
const normalize=(s:string)=>s.trim().split(/\s+/).join(' ');
function url(env:JudgeEnv){const u=env.JUDGE0_URL;if(!u)throw new ServiceError('尚未连接原生编译评测服务。作答已保存，服务连接后可重试评测。');if(!u.startsWith('https://')&&!u.startsWith('http://127.0.0.1'))throw Error('评测服务地址必须使用 HTTPS');return u.replace(/\/$/,'');}
async function remote(env:JudgeEnv,path:string,body?:unknown):Promise<any>{
 const headers:Record<string,string>={'Content-Type':'application/json','Accept':'application/json'};
 if(env.JUDGE0_TOKEN)headers['X-Auth-Token']=env.JUDGE0_TOKEN;
 // Reads may be retried safely. Never automatically replay a POST: a gateway
 // error can occur after the provider has already accepted the submissions.
 const attempts=body?1:2;
 for(let attempt=0;attempt<attempts;attempt++){
  let response:Response;
  try{response=await fetch(url(env)+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});}catch{
   if(attempt+1<attempts)continue;
   throw new ServiceError('评测服务连接超时。已保存作答，请稍后重试评测。');
  }
  if(!response.ok){const status=response.status;await response.text();
   if([502,503,504].includes(status)&&attempt+1<attempts){await new Promise(resolve=>setTimeout(resolve,500));continue;}
   const message=status===429?'评测服务繁忙（请求限流），请稍后重试。':`外部编译评测接口暂不可用（HTTP ${status}），不会将服务故障计为答错。请保留本次记录，服务恢复后重试评测。`;
   throw [400,422].includes(status)?Error(message):new ServiceError(message);
  }
  try{return await response.json();}catch{throw new ServiceError('评测服务返回格式异常，请稍后重试。');}
 }
 throw Error('评测服务暂不可用。');
}
export async function judgeHealth(env:JudgeEnv){
 let local=false;try{local=await localReady(env);}catch{}
 try{
 const config=await remote(env,'/config_info');
 // config_info can be served by a different region from submissions. Probe
 // the actual result API with a nonexistent token; never create a health job.
 const probe=await remote(env,'/submissions/batch?tokens=00000000-0000-0000-0000-000000000000&fields=token,status');
 return {engine:'Judge0 → 本地 OJ',available:!config.maintenance_mode&&Array.isArray(probe.submissions)||local,localAvailable:local,networkDisabled:config.allow_enable_network===false};
 }catch(e){if(!env.LOCAL_JUDGE_KEY)throw e;return {engine:'Judge0 → 本地 OJ',available:local,localAvailable:local,networkDisabled:true};}
}
function localPayload(paper:Paper,answers:Record<string,Answer>,j:Job):LocalPayload{
 const q=paper.questions.find(q=>q.id===j.questionId)!,a=answers[q.id],code=Array.isArray(a)?a[j.blank]:(a as {code:string}).code;
 return {language:!Array.isArray(a)&&typeof a==='object'&&a.language==='cpp'?'cpp':'c',source:compileSource(q,code,j.blank),stdin:(j.test||getTests(q)[j.index]).input,timeMs:q.judge!.timeMs,memoryMb:q.judge!.memoryMb};
}
async function fallbackJobs(paper:Paper,answers:Record<string,Answer>,jobs:Job[],env:JudgeEnv){
 const tokens=await enqueueLocal(env,jobs.map(j=>localPayload(paper,answers,j)),jobs.map(j=>`${j.questionId}:${j.blank}:${j.index}:${j.retry||0}`));
 jobs.forEach((j,i)=>{j.token=tokens[i];j.verdict='QUEUED';delete j.diagnostic;});
}
export function objectiveGrade(q:Question,a:Answer|undefined):Grade{
 let verdict='UNANSWERED',score=0;
 if(q.excluded)verdict='EXCLUDED';
 else if(q.type!=='blanks'&&q.type!=='code'){
  if(q.type==='multiple'&&Array.isArray(a)&&a.length){const expected=Array.isArray(q.answer)?q.answer:[];const uniq=[...new Set(a)].sort();verdict=uniq.join('|')===[...expected].sort().join('|')?'AC':'WA';}
  else if(typeof a==='string'&&a){const expected=Array.isArray(q.answer)?q.answer:[q.answer];verdict=expected.includes(a)?'AC':'WA';}
  if(verdict==='AC')score=q.points;
 }
 return {questionId:q.id,score,maxScore:q.points,verdict,answer:q.answer,explanation:q.explanation,auditNote:q.auditNote};
}
export function plannedJobs(paper:Paper,answers:Record<string,Answer>):Job[]{
 const jobs:Job[]=[];
 for(const q of paper.questions){if(!q.judge||q.excluded)continue;const a=answers[q.id];const tests=getTests(q);
  if(q.type==='blanks')for(let blank=0;blank<q.judge.solutions.length;blank++){if(!Array.isArray(a)||!a[blank]?.trim())continue;const bp=q.judge.blankPoints?.[blank]??q.points/q.judge.solutions.length;tests.forEach((_,index)=>jobs.push({questionId:q.id,blank,index,maxPoints:0,scoring:'all-or-nothing',blankMaxPoints:bp,test:{...tests[index]},verdict:'QUEUED',timeMs:null,memoryKb:null}));}
  else if(a&&typeof a==='object'&&!Array.isArray(a)&&a.code?.trim())tests.forEach((_,index)=>jobs.push({questionId:q.id,blank:0,index,maxPoints:q.judge!.casePoints?.[index]??q.points/tests.length,test:{...tests[index]},verdict:'QUEUED',timeMs:null,memoryKb:null}));
 }
 return jobs;
}
export async function enqueueChunk(paper:Paper,answers:Record<string,Answer>,jobs:Job[],env:JudgeEnv){
 const pending=jobs.filter(j=>!j.token&&j.verdict==='QUEUED').slice(0,20);if(!pending.length)return;
 const submissions=pending.map(j=>{const q=paper.questions.find(q=>q.id===j.questionId)!;const a=answers[q.id];const code=Array.isArray(a)?a[j.blank]:(a as {code:string}).code;
  const cpp=!Array.isArray(a)&&typeof a==='object'&&a.language==='cpp';
  const source=compileSource(q,code,j.blank),test=j.test||getTests(q)[j.index];
  // Judge0's run.sh needs to fork. A one-process limit prevents even valid programs from starting.
  return {language_id:Number(cpp?env.JUDGE0_CPP_ID||54:env.JUDGE0_C_ID||50),source_code:b64(source),stdin:b64(test.input),cpu_time_limit:q.judge!.timeMs/1000,cpu_extra_time:0,wall_time_limit:Math.max(2,q.judge!.timeMs/1000*3),memory_limit:q.judge!.memoryMb*1024,stack_limit:q.judge!.memoryMb*1024,max_file_size:128,max_processes_and_or_threads:32,enable_network:false,compiler_options:cpp?'-O2 -std=c++17':'-O2 -std=c11'};
 });
 try{
 const response=await remote(env,'/submissions/batch?base64_encoded=true',{submissions});
 if(!Array.isArray(response)||response.length!==pending.length||response.some((r:any)=>typeof r.token!=='string'))throw new ServiceError('评测服务返回格式异常，请稍后重试。');
 response.forEach((r:any,i:number)=>{pending[i].token=r.token;pending[i].submittedAt=Date.now();});
 }catch(e){if(!(e instanceof ServiceError)||!env.LOCAL_JUDGE_KEY)throw e;await fallbackJobs(paper,answers,pending,env);}
}
export async function refreshJobs(paper:Paper,jobs:Job[],env:JudgeEnv,answers?:Record<string,Answer>){
 const local=jobs.filter(j=>j.token?.startsWith('local:')&&['QUEUED','RUNNING'].includes(j.verdict));
 if(local.length){const results=await pollLocal(env,local.map(j=>j.token!));for(const j of local){const r=results.get(j.token!);if(!r){j.verdict='RUNNING';continue;}
  j.timeMs=r.timeMs;j.memoryKb=r.memoryKb;
  j.verdict=r.status==='OK'?(normalize(r.stdout)===normalize((j.test||getTests(paper.questions.find(q=>q.id===j.questionId)!)[j.index]).output)?'AC':'WA'):r.status==='SE'?'SYSTEM_ERROR':r.status;
  if(r.status==='CE'||r.status==='SE')j.diagnostic=r.diagnostic?.slice(0,4000);
 }}
 const pending=jobs.filter(j=>j.token&&!j.token.startsWith('local:')&&['QUEUED','RUNNING'].includes(j.verdict));
 for(let start=0;start<pending.length;start+=20){const chunk=pending.slice(start,start+20);
  // Never expose tokens, stdout, stderr or hidden inputs through the public API.
  try{
  const r=await remote(env,'/submissions/batch?base64_encoded=true&fields=token,status,stdout,time,memory,compile_output,message&tokens='+chunk.map(j=>j.token).join(','));
  if(!Array.isArray(r.submissions)||r.submissions.length!==chunk.length||chunk.some(j=>!r.submissions.some((s:any)=>s?.token===j.token)))throw new ServiceError('评测结果格式异常。');
  for(const s of r.submissions){const j=chunk.find(j=>j.token===s.token);if(!j)continue;const id=s.status?.id;
   j.timeMs=s.time==null?null:Math.round(Number(s.time)*1000);j.memoryKb=s.memory??null;
   if(id===1)j.verdict='QUEUED';else if(id===2)j.verdict='RUNNING';else if(id===3){const q=paper.questions.find(q=>q.id===j.questionId)!;j.verdict=normalize(unb64(s.stdout))===normalize((j.test||getTests(q)[j.index]).output)?'AC':'WA';}
   else if(id===4)j.verdict='WA';else if(id===5)j.verdict='TLE';else if(id===6){j.verdict='CE';j.diagnostic=unb64(s.compile_output).slice(0,4000);}
   else if(id===13||id===14){j.verdict='SYSTEM_ERROR';j.diagnostic='评测沙箱故障，请重试。';}
   else if(id>=7&&id<=12){const limitKb=(paper.questions.find(q=>q.id===j.questionId)?.judge?.memoryMb??Infinity)*1024;j.verdict=Number(s.memory)>=limitKb||/memory|alloc/i.test(unb64(s.message))?'MLE':id===8?'OLE':'RE';}
   else j.verdict='SYSTEM_ERROR';
  }
  const failed=chunk.filter(j=>j.verdict==='SYSTEM_ERROR'||(['QUEUED','RUNNING'].includes(j.verdict)&&Date.now()-(j.submittedAt||0)>60000));
  if(failed.length&&env.LOCAL_JUDGE_KEY&&answers)await fallbackJobs(paper,answers,failed,env);
  }catch(e){if(!(e instanceof ServiceError)||!env.LOCAL_JUDGE_KEY||!answers)throw e;await fallbackJobs(paper,answers,chunk.filter(j=>['QUEUED','RUNNING'].includes(j.verdict)),env);}
 }
}
export function aggregate(paper:Paper,answers:Record<string,Answer>,jobs:Job[],scope?:Scope):Grade[]{
 return paper.questions.filter(q=>!scope||(q.id in scope)).map(q=>{const grade=limitGrade(q,objectiveGrade(q,answers[q.id]),scope);if(!q.judge||q.excluded)return grade;
  const j=jobs.filter(j=>j.questionId===q.id);if(!j.length)return grade;
  const hideContext=scope&&Array.isArray(scope[q.id])&&(scope[q.id] as number[]).length<q.judge.solutions.length;
  const cases:CaseResult[]=j.map(({index,blank,verdict,maxPoints,timeMs,memoryKb,diagnostic})=>({index,blank,verdict,maxPoints,points:verdict==='AC'?maxPoints:0,timeMs,memoryKb,diagnostic:diagnostic&&hideContext?'本空未通过编译。为保护其他尚未作答空的参考代码，此处仅显示编译错误状态。':diagnostic}));
  if(q.type==='blanks'&&j.every(x=>x.scoring==='all-or-nothing')){
   grade.blankResults=[...new Set(j.map(x=>x.blank))].map(blank=>{
    const group=j.filter(x=>x.blank===blank),maxScore=group[0].blankMaxPoints!;
    const verdict=group.some(x=>x.verdict==='SYSTEM_ERROR')?'SYSTEM_ERROR':group.some(x=>['QUEUED','RUNNING'].includes(x.verdict))?'JUDGING':group.every(x=>x.verdict==='AC')?'AC':group.find(x=>x.verdict!=='AC')!.verdict;
    return {blank,maxScore,verdict,score:verdict==='AC'?maxScore:0};
   });
   grade.score=grade.blankResults.reduce((s,b)=>s+b.score,0);
  }else grade.score=Math.round(cases.reduce((s,c)=>s+c.points,0)*100)/100;
  grade.cases=cases;
  grade.verdict=j.some(x=>x.verdict==='SYSTEM_ERROR')?'SYSTEM_ERROR':j.some(x=>['QUEUED','RUNNING'].includes(x.verdict))?'JUDGING':grade.score>=grade.maxScore-0.001?'AC':grade.score>0?'PARTIAL':j.find(x=>x.verdict==='CE')?'CE':j.find(x=>x.verdict==='TLE')?'TLE':'WA';return grade;
 });
}
