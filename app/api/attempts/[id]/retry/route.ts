import { db,identity,json,failure,checkOrigin,publicAttempt,findAttempt } from '@/lib/server/store';
import type { Job } from '@/lib/server/judge';
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{checkOrigin(req);const row=await findAttempt((await params).id,identity(req));if(row.status!=='error')return json(publicAttempt(row));
 const jobs:Job[]=JSON.parse(row.jobs);jobs.forEach(j=>{if(j.verdict==='SYSTEM_ERROR'){j.verdict='QUEUED';j.retry=(j.retry||0)+1;delete j.token;delete j.diagnostic;}});
 await db().prepare('UPDATE attempts SET status=\'judging\',jobs=?,error=NULL,updated_at=? WHERE id=? AND owner=? AND status=\'error\'').bind(JSON.stringify(jobs),Date.now(),row.id,row.owner).run();return json(publicAttempt(await findAttempt(row.id,row.owner)));}catch(e){return failure(e)}}
