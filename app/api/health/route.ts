import { judgeHealth } from '@/lib/server/judge';
import { json,runtime } from '@/lib/server/store';
export async function GET(){try{return json(await judgeHealth(runtime()));}catch{return json({engine:'Judge0',available:false});}}
