import { getPaper } from '@/lib/server/catalog';
import { identity,json,failure,checkOrigin,publicAttempt,findAttempt,processAttempt,validateAnswers,saveDraft } from '@/lib/server/store';
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){try{const row=await findAttempt((await params).id,identity(req));return json(publicAttempt(new URL(req.url).searchParams.has('refresh')?await processAttempt(row):row));}catch(e){return failure(e)}}
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){try{checkOrigin(req);const owner=identity(req),row=await findAttempt((await params).id,owner);if(row.status!=='draft')return json({error:'已交卷，不能修改作答。'},409);
 const body=await req.json() as {answers:unknown,flags:unknown};const p=getPaper(row.paper_id)!;const answers=validateAnswers(p,body.answers);const flags=Array.isArray(body.flags)?body.flags.filter((f):f is string=>typeof f==='string'&&p.questions.some(q=>q.id===f)):[];
 return json(publicAttempt(await saveDraft(row,answers,flags)));}catch(e){return failure(e)}}
