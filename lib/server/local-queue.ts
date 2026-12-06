// Outbound-only local worker bridge. This module never exposes fixtures to browsers.
export interface LocalEnv { DB?:D1Database; LOCAL_JUDGE_KEY?:string; LOCAL_ATTEMPT_ID?:string; LOCAL_OWNER?:string }
export type LocalPayload={language:'c'|'cpp';source:string;stdin:string;timeMs:number;memoryMb:number};
export type LocalResult={status:'OK'|'CE'|'RE'|'TLE'|'MLE'|'OLE'|'SE';stdout:string;diagnostic?:string;timeMs:number;memoryKb:number};
export async function localReady(env:LocalEnv){
 if(!env.DB||!env.LOCAL_JUDGE_KEY)return false;
 const row=await env.DB.prepare('SELECT seen_at,ready FROM local_worker WHERE id=1').first<{seen_at:number;ready:number}>();
 return !!row?.ready&&row.seen_at>Date.now()-20000;
}
export async function enqueueLocal(env:LocalEnv,payloads:LocalPayload[],keys:string[]){
 if(!await localReady(env))throw Error('Judge0 故障，本地安全评测机也未在线。作答已保存，可稍后重试。');
 if(!env.LOCAL_ATTEMPT_ID||!env.LOCAL_OWNER)throw Error('本地评测缺少提交上下文。');
 const now=Date.now(),db=env.DB!;
 // Remove expired code/results on every enqueue and claim; queues have a hard lifetime.
 await db.prepare('DELETE FROM local_jobs WHERE expires_at<?').bind(now).run();
 const tokens:string[]=[];
 for(let i=0;i<payloads.length;i++){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.LOCAL_ATTEMPT_ID+':'+keys[i]));
  const id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  // A single atomic INSERT enforces per-owner and global bounds even under concurrent requests.
  await db.prepare(`INSERT OR IGNORE INTO local_jobs(id,owner,payload,status,created_at,expires_at)
   SELECT ?,?,?,'queued',?,? WHERE
   (SELECT count(*) FROM local_jobs WHERE status!='done')<200 AND
   (SELECT count(*) FROM local_jobs WHERE owner=? AND status!='done')<100`)
   .bind(id,env.LOCAL_OWNER,JSON.stringify(payloads[i]),now,now+900000,env.LOCAL_OWNER).run();
  const found=await db.prepare('SELECT id FROM local_jobs WHERE id=? AND owner=?').bind(id,env.LOCAL_OWNER).first();
  if(!found)throw Error('本地评测队列已满。作答已保存，请稍后重试。');
  tokens.push('local:'+id);
 }
 return tokens;
}
export async function pollLocal(env:LocalEnv,tokens:string[]){
 if(!env.DB)throw Error('本地评测队列未配置。');
 const out=new Map<string,LocalResult|null>();
 for(const token of tokens){
  const row=await env.DB.prepare('SELECT status,result,expires_at,lease_until FROM local_jobs WHERE id=? AND owner=?')
   .bind(token.slice(6),env.LOCAL_OWNER||'').first<{status:string;result:string|null;expires_at:number;lease_until:number|null}>();
  if(!row||row.expires_at<Date.now())out.set(token,{status:'SE',stdout:'',diagnostic:'本地任务已过期，请重试评测。',timeMs:0,memoryKb:0});
  else if(row.status==='done')out.set(token,JSON.parse(row.result!));
  else if(!await localReady(env))throw Error('本地评测机已离线。已保存作答和完成的测试点，请上线后重试。');
  else out.set(token,null);
 }
 return out;
}
