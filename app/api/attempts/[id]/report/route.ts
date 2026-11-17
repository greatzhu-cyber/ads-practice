import { getPaper, publicPaper } from '@/lib/server/catalog';
import { identity, findAttempt, publicAttempt, failure, json } from '@/lib/server/store';
import { renderAttemptReport, reportFilename } from '@/lib/report';

export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){try{
 const row=await findAttempt((await params).id,identity(req));
 if(row.mode==='single')return json({error:'单题提交的评测明细请在题目中查看。'},403);
 if(row.status==='draft')return json({error:'请先提交作答，再导出批改报告。'},403);
 const paper=getPaper(row.paper_id);if(!paper)return json({error:'题集不存在。'},404);
 const attempt=publicAttempt(row),name=reportFilename(paper,attempt),encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 // Only public question DTOs and the owner's result snapshot enter the renderer.
 // Never load private jobs, testcases or Judge0 responses for report exports.
 const markdown=renderAttemptReport(publicPaper(paper),attempt,new URL(req.url).origin);
 return new Response(markdown,{headers:{'Content-Type':'text/markdown; charset=utf-8','Content-Disposition':`attachment; filename="ads-report-${row.id}.md"; filename*=UTF-8''${encoded}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return failure(e)}}
