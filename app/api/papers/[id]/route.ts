import { getPaper, publicPaper } from '@/lib/server/catalog';
import { json } from '@/lib/server/store';
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;const p=getPaper(id);return p?json(publicPaper(p)):json({error:'题集不存在。'},404);}
