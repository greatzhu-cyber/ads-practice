import { getPaper } from '@/lib/server/catalog';
import {identity,json,failure,checkOrigin,publicAttempt,findAttempt,saveSubmit} from '@/lib/server/store';
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{checkOrigin(req);const row=await findAttempt((await params).id,identity(req));if(row.status!=='draft')return json(publicAttempt(row));return json(publicAttempt(await saveSubmit(row,getPaper(row.paper_id)!)));}catch(e){return failure(e)}}
