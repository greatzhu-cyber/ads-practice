import {getPaper} from '@/lib/server/catalog';
import {getTests} from '@/lib/server/tests';
import {identity,findAttempt,failure,json} from '@/lib/server/store';
import {zipFiles} from '@/lib/server/zip';
import type {Job} from '@/lib/server/judge';
import type {Grade,Scope} from '@/lib/types';
import {canDownloadCase} from '@/lib/cases';
export async function GET(req:Request,{params}:{params:Promise<{id:string;questionId:string;blank:string;index:string}>}){try{
 const {id,questionId,blank,index}=await params,row=await findAttempt(id,identity(req)),b=Number(blank),i=Number(index);
 if(row.status==='draft'||!Number.isInteger(b)||b<0||!Number.isInteger(i)||i<0)return json({error:'此测试点尚未进行评测。'},403);
 const grades:Grade[]=JSON.parse(row.results),grade=grades.find(g=>g.questionId===questionId),result=grade?.cases?.find(c=>c.blank===b&&c.index===i);
 const scope:Scope|undefined=row.mode==='full'?undefined:JSON.parse(row.scope);
 const inScope=!scope||(Object.hasOwn(scope,questionId)&&(!Array.isArray(scope[questionId])||scope[questionId].includes(b)));
 if(!result||!inScope||!canDownloadCase(result.verdict))return json({error:'只有已有评测结果的测试点可以下载。'},403);
 const q=getPaper(row.paper_id)?.questions.find(q=>q.id===questionId);if(!q?.judge)return json({error:'测试点不存在。'},404);const jobs:Job[]=JSON.parse(row.jobs);const t=jobs.find(j=>j.questionId===questionId&&j.blank===b&&j.index===i)?.test||getTests(q)[i];if(!t)return json({error:'测试点不存在。'},404);
 const zip=zipFiles({'input.txt':t.input,'expected_output.txt':t.output,'README.txt':`ADS 练习室\n题目：${q.number} ${q.title}\n${q.type==='blanks'?'空：'+(b+1)+'\n':''}测试点：${i+1}\n结果：${result.verdict}\n时间限制：${q.judge.timeMs} ms\n内存限制：${q.judge.memoryMb} MB\n\ninput.txt 是标准输入，expected_output.txt 是期望输出。\n各空、各测试点均独立评测；此下载不包含其他测试点。\n`});
 return new Response(zip as BodyInit,{headers:{'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${q.id}-blank${b+1}-case${i+1}.zip"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return failure(e)}}
