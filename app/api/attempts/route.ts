import { getPaper, isPublishedPaper } from '@/lib/server/catalog';
import { db,identity,json,failure,checkOrigin,publicAttempt,findAttempt,type Row } from '@/lib/server/store';
export async function GET(req:Request){try{const user=identity(req);const rows=await db().prepare("SELECT * FROM attempts WHERE owner=? AND mode!='single' ORDER BY COALESCE(submitted_at,created_at) DESC LIMIT 200").bind(user).all<Row>();return json(rows.results.map(row=>{const a=publicAttempt(row);return {...a,isSummary:true,answers:{},flags:[],sourceNotes:undefined,results:a.results.map(({questionId,score,maxScore,verdict})=>({questionId,score,maxScore,verdict}))}}));}catch(e){return failure(e)}}
export async function POST(req:Request){try{checkOrigin(req);const owner=identity(req);const body=await req.json() as {paperId:string};const p=getPaper(body.paperId);if(!p)return json({error:'题集不存在。'},404);
 const existing=await db().prepare('SELECT * FROM attempts WHERE owner=? AND paper_id=? AND status=\'draft\' ORDER BY created_at DESC LIMIT 1').bind(owner,p.id).first<Row>();if(existing)return json(publicAttempt(await findAttempt(existing.id,owner)));
 if(!isPublishedPaper(p.id))return json({error:'该题集已撤下，历史作答仍可查看。'},404);
 const id=crypto.randomUUID(),now=Date.now();await db().prepare('INSERT INTO attempts (id,owner,paper_id,created_at,updated_at) VALUES (?,?,?,?,?)').bind(id,owner,p.id,now,now).run();
 const row=await db().prepare('SELECT * FROM attempts WHERE id=? AND owner=?').bind(id,owner).first<Row>();return json(publicAttempt(row!),201);
 }catch(e){return failure(e)}}
