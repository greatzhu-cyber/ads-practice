'use client';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, LayoutGrid, ListChecks, History, Flag, Check, ChevronRight, Clock3, Code2, Send, X, CheckCircle2, AlertCircle, RotateCcw, Settings2, Search, GraduationCap, Loader2, Download, ShieldCheck, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { canDownloadCase } from '@/lib/cases';
import type { Answer, Attempt, Grade, Paper, PaperSummary, Question, QuestionType, Session } from '@/lib/types';

const typeNames:Record<QuestionType,string>={boolean:'判断题',single:'单选题',multiple:'多选题',blanks:'程序填空',code:'编程题'};
const order:QuestionType[]=['boolean','single','multiple','blanks','code'];
const fmt=(n:number)=>Number.isInteger(n)?String(n):n.toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
const date=(n:number)=>new Date(n).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
async function api<T>(path:string,options:RequestInit={}):Promise<T>{const r=await fetch(path,{...options,headers:{'Content-Type':'application/json',...options.headers}});const data=await r.json() as T & {error?:string};if(!r.ok)throw Error(data.error||'请求失败，请稍后再试。');return data;}
function Markdown({children}:{children:string}){return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[rehypeKatex]}>{children}</ReactMarkdown></div>}
function answered(q:Question,a:Answer|undefined){if(q.excluded)return false;if(q.type==='blanks')return Array.isArray(a)&&a.length===q.program?.blanks&&a.every(x=>x.trim());if(q.type==='code')return !!a&&typeof a==='object'&&!Array.isArray(a)&&a.code.trim().length>0&&a.code!==q.program?.starter;return Array.isArray(a)?a.length>0:typeof a==='string'&&a.length>0;}
function hasWork(q:Question,a:Answer|undefined){return q.type==='blanks'?Array.isArray(a)&&a.some(x=>x.trim()):answered(q,a)}
function reviewAnswers(a:Attempt){return a.mode==='partial'?Object.assign({},...(a.partialReviews||[]).slice().reverse().map(r=>r.answers),a.answers):a.answers;}
function statusName(s:string){return ({AC:'正确',WA:'答案错误',PARTIAL:'部分通过',CE:'编译错误',TLE:'运行超时',MLE:'内存超限',RE:'运行错误',OLE:'输出超限',UNANSWERED:'未作答',EXCLUDED:'不计分',JUDGING:'评测中',QUEUED:'排队中',RUNNING:'运行中',SYSTEM_ERROR:'评测服务异常',NOT_SUBMITTED:'未提交'} as Record<string,string>)[s]||s;}
function Verdict({value}:{value:string}){return <span className={'verdict v-'+value.toLowerCase()}>{value==='AC'?<CheckCircle2 size={14}/>:value==='JUDGING'||value==='QUEUED'||value==='RUNNING'?<Loader2 size={14} className="spin"/>:null}{statusName(value)}</span>}

export default function App(){
 const [session,setSession]=useState<Session|null>(null);
 const [engineReady,setEngineReady]=useState<boolean|null>(null),[catalog,setCatalog]=useState<PaperSummary[]>([]),[history,setHistory]=useState<Attempt[]>([]),[paper,setPaper]=useState<Paper|null>(null),[attempt,setAttempt]=useState<Attempt|null>(null);
 const [answers,setAnswers]=useState<Record<string,Answer>>({}),[flags,setFlags]=useState<string[]>([]),[active,setActive]=useState(0),[section,setSection]=useState('sets'),[report,setReport]=useState(false),[wrongOnly,setWrongOnly]=useState(false);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[saveStatus,setSaveStatus]=useState('已保存'),[font,setFont]=useState(19),[settings,setSettings]=useState(false),[confirm,setConfirm]=useState(false),[collapsed,setCollapsed]=useState(false),[query,setQuery]=useState(''),[elapsed,setElapsed]=useState(0),[showAudit,setShowAudit]=useState(false),[submitMode,setSubmitMode]=useState<'full'|'partial'>('full'),[selectedQuestions,setSelectedQuestions]=useState<string[]>([]);
 const [single,setSingle]=useState<Attempt|null>(null),[singleOpen,setSingleOpen]=useState(false),[singleBusy,setSingleBusy]=useState(false);
 const dirty=useRef(false),saveQueue=useRef<Promise<unknown>>(Promise.resolve()),scroller=useRef<HTMLDivElement>(null);
 const isDraft=attempt?.status==='draft',isBrowsing=!!paper&&!attempt,question=paper?.questions[active],isSubmitted=!!attempt&&!isDraft;
 const lockedQuestionIds=attempt?.lockedQuestionIds||[];
 const questionLocked=!!question&&lockedQuestionIds.includes(question.id);
 const canEdit=isDraft&&!busy&&!questionLocked;
 const partialCandidates=paper?.questions.filter(q=>!lockedQuestionIds.includes(q.id)&&hasWork(q,answers[q.id]))||[];
 async function reloadHistory(){if(!session?.authenticated){setHistory([]);return [];}const h=await api<Attempt[]>('/api/attempts');setHistory(h);return h;}
 async function loadAttempt(a:Attempt){setLoading(true);try{if(a.isSummary)a=await api<Attempt>('/api/attempts/'+a.id);if(a.mode==='single'&&a.parentDraftId){await loadAttempt(await api<Attempt>('/api/attempts/'+a.parentDraftId));setSingle(a);setSingleOpen(true);return;}const p=await api<Paper>('/api/papers/'+a.paperId+'?attempt='+encodeURIComponent(a.id));setPaper(p);setAttempt(a);setAnswers(reviewAnswers(a));setFlags(a.flags);dirty.current=false;setActive(0);setReport(a.status!=='draft');setSection('sets');setWrongOnly(false);setShowAudit(false);setSaveStatus('已保存');window.history.replaceState(null,'','?attempt='+a.id);}catch(e){setNotice((e as Error).message)}finally{setLoading(false)}}
 useEffect(()=>{setFont(Number(localStorage.getItem('ads-font'))||19);(async()=>{try{
  const [c,user]=await Promise.all([api<PaperSummary[]>('/api/papers'),api<Session>('/api/session?return_to='+encodeURIComponent(location.pathname+location.search))]);setCatalog(c);setSession(user);
  api<{available:boolean}>('/api/health').then(h=>setEngineReady(h.available)).catch(()=>setEngineReady(false));
  const params=new URLSearchParams(location.search),id=params.get('attempt'),paperId=params.get('paper'),startId=params.get('start');
  if(user.authenticated)setHistory(await api<Attempt[]>('/api/attempts'));
  if(user.authenticated&&id)await loadAttempt(await api<Attempt>('/api/attempts/'+encodeURIComponent(id)));
  else if(user.authenticated&&startId&&c.some(p=>p.id===startId)){
   await loadAttempt(await api<Attempt>('/api/attempts',{method:'POST',body:JSON.stringify({paperId:startId})}));
   setHistory(await api<Attempt[]>('/api/attempts'));
  }else if(paperId&&c.some(p=>p.id===paperId))setPaper(await api<Paper>('/api/papers/'+encodeURIComponent(paperId)));
 }catch(e){setNotice((e as Error).message)}finally{setLoading(false)}})()},[]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),6500);return()=>clearTimeout(t)},[notice]);
 useEffect(()=>{if(!attempt)return;const tick=()=>setElapsed(Math.max(0,Math.floor(((attempt.submittedAt||Date.now())-attempt.createdAt)/1000)));tick();const t=setInterval(tick,1000);return()=>clearInterval(t)},[attempt?.id,attempt?.submittedAt]);
 useEffect(()=>{if(attempt?.status!=='judging')return;let disposed=false,t:ReturnType<typeof setTimeout>;
  const poll=async()=>{try{const a=await api<Attempt>('/api/attempts/'+attempt.id+'?refresh=1');if(disposed)return;setAttempt(a);if(a.status!=='judging'){await reloadHistory();return;}}catch(e){if(!disposed)setNotice((e as Error).message)}if(!disposed)t=setTimeout(poll,2500)};t=setTimeout(poll,300);return()=>{disposed=true;clearTimeout(t)};
 },[attempt?.id,attempt?.status]);
 useEffect(()=>{
  if(single?.status!=='judging')return;
  let disposed=false,timer:ReturnType<typeof setTimeout>;
  const poll=async()=>{
   try{
    const next=await api<Attempt>('/api/attempts/'+single.id+'?refresh=1');
    if(disposed)return;
    setSingle(next);
    if(next.status!=='judging')return;
   }catch(error){if(!disposed)setNotice((error as Error).message);}
   if(!disposed)timer=setTimeout(poll,2500);
  };
  timer=setTimeout(poll,300);
  return ()=>{disposed=true;clearTimeout(timer);};
 },[single?.id,single?.status]);
 useEffect(()=>{
  if(!isDraft||!attempt?.partialReviews?.some(r=>r.status==='judging'))return;
  let stopped=false;
  const timer=setTimeout(async()=>{try{
   for(const r of attempt.partialReviews||[])if(r.status==='judging')await api<Attempt>('/api/attempts/'+r.attemptId+'?refresh=1');
   const next=await api<Attempt>('/api/attempts/'+attempt.id);
   if(!stopped)setAttempt(current=>current?.id===next.id?{...current,partialReviews:next.partialReviews}:current);
  }catch(e){if(!stopped)setNotice((e as Error).message);}},2500);
  return()=>{stopped=true;clearTimeout(timer);};
 },[attempt?.id,attempt?.partialReviews,isDraft]);
 async function openSingle(q:Question,submitCode:boolean){
  if(!isDraft||!attempt||singleBusy||submitCode&&lockedQuestionIds.includes(q.id))return;
  setSingleBusy(true);
  try{
   const route='/api/attempts/'+attempt.id+'/questions/'+encodeURIComponent(q.id);
   const next=await api<Attempt|null>(route,submitCode?{method:'POST',body:JSON.stringify(answers[q.id])}:{});
   if(!next){setNotice('本题还没有单独提交记录。');return;}
   setSingle(next);
   setSingleOpen(true);
  }catch(error){setNotice((error as Error).message);}
  finally{setSingleBusy(false);}
 }
 async function retrySingle(){
  if(!single||singleBusy)return;
  setSingleBusy(true);
  try{setSingle(await api<Attempt>('/api/attempts/'+single.id+'/retry',{method:'POST'}));}
  catch(error){setNotice((error as Error).message);}
  finally{setSingleBusy(false);}
 }
 function enqueueSave(snapshot:Record<string,Answer>,marks:string[]){if(!attempt||attempt.status!=='draft')return Promise.resolve();const id=attempt.id;setSaveStatus('保存中');const task=saveQueue.current.catch(()=>{}).then(()=>api<Attempt>('/api/attempts/'+id,{method:'PATCH',body:JSON.stringify({answers:snapshot,flags:marks})}));saveQueue.current=task;task.then(()=>setSaveStatus('已保存')).catch(e=>{setSaveStatus('保存失败');setNotice((e as Error).message)});return task;}
 useEffect(()=>{if(!isDraft||!dirty.current)return;setSaveStatus('待保存');const t=setTimeout(()=>{enqueueSave(answers,flags);},700);return()=>clearTimeout(t)},[answers,flags]);
 function update(q:Question,a:Answer){if(!isDraft||busy||lockedQuestionIds.includes(q.id))return;dirty.current=true;setAnswers(v=>({...v,[q.id]:a}));}
 function toggleFlag(id:string){if(!isDraft)return;dirty.current=true;setFlags(f=>f.includes(id)?f.filter(x=>x!==id):[...f,id]);}
 async function previewPaper(id:string){
  setBusy(true);
  try{
   setPaper(await api<Paper>('/api/papers/'+encodeURIComponent(id)));
   setAttempt(null);setAnswers({});setFlags([]);setActive(0);setReport(false);
   setWrongOnly(false);setShowAudit(false);dirty.current=false;
   window.history.replaceState(null,'','?paper='+encodeURIComponent(id));
  }catch(error){setNotice((error as Error).message);}
  finally{setBusy(false);}
 }
 async function openPaper(id:string){
  if(!session?.authenticated){await previewPaper(id);return;}
  setBusy(true);
  try{
   const a=await api<Attempt>('/api/attempts',{method:'POST',body:JSON.stringify({paperId:id})});
   await loadAttempt(a);await reloadHistory();
  }catch(error){setNotice((error as Error).message);}
  finally{setBusy(false);}
 }
 async function goHome(next='sets'){if(isDraft&&dirty.current){try{await enqueueSave(answers,flags);dirty.current=false;}catch{return}}setPaper(null);setAttempt(null);setSection(next);setReport(false);window.history.replaceState(null,'','/');await reloadHistory().catch(()=>{});}
 async function submit(){if(!attempt)return;setBusy(true);try{await enqueueSave(answers,flags);dirty.current=false;const a=await api<Attempt>('/api/attempts/'+attempt.id+(submitMode==='partial'?'/partial':'/submit'),{method:'POST',body:submitMode==='partial'?JSON.stringify({questionIds:selectedQuestions}):undefined});setAttempt(a);if(submitMode==='partial'){setAnswers(reviewAnswers(a));window.history.replaceState(null,'','?attempt='+a.id);}setConfirm(false);setReport(true);await reloadHistory();}catch(e){setNotice((e as Error).message)}finally{setBusy(false)}}
 async function retry(){if(!attempt)return;setBusy(true);try{setAttempt(await api<Attempt>('/api/attempts/'+attempt.id+'/retry',{method:'POST'}))}catch(e){setNotice((e as Error).message)}finally{setBusy(false)}}
 function jump(i:number){setActive(i);setReport(false);scroller.current?.scrollTo({top:0,behavior:'smooth'});}
 const completed=paper?.questions.filter(q=>answered(q,answers[q.id])).length||0,gradable=paper?.questions.filter(q=>!q.excluded).length||0;
 const groupedByWeek=!!paper?.questions.length&&paper.questions.every(q=>!!q.group);
 const navigationGroups=(groupedByWeek?[...new Set(paper!.questions.map(q=>q.group!))]:order.filter(t=>paper?.questions.some(q=>q.type===t))).map(key=>({
  key,label:groupedByWeek?key:typeNames[key as QuestionType],
  items:(paper?.questions||[]).map((q,i)=>({q,i})).filter(({q})=>groupedByWeek?q.group===key:q.type===key)
 }));
 const reviewFor=(id:string)=>attempt?.partialReviews?.find(r=>r.results.some(g=>g.questionId===id));
 const gradeFor=(id:string)=>attempt?.results.find(r=>r.questionId===id)||reviewFor(id)?.results.find(r=>r.questionId===id);
 const grade=question&&gradeFor(question.id);
 const savedReview=question&&reviewFor(question.id);
 const isReviewed=isSubmitted||isDraft&&questionLocked&&!!grade;
 const gradedTotal=attempt?.results.length?attempt.results.filter(r=>r.verdict!=='EXCLUDED').length:gradable;
 const partial=attempt?.mode==='partial',partialMax=paper?.questions.filter(q=>selectedQuestions.includes(q.id)&&hasWork(q,answers[q.id])).reduce((s,q)=>s+(q.type==='blanks'?(answers[q.id] as string[]).reduce((n,v,i)=>n+(v.trim()?(q.program?.blankPoints[i]||0):0),0):q.points),0)||0;
 const activeCatalog=catalog.find(c=>c.id===paper?.id),finished=history.filter(a=>a.status!=='draft');
 const totalWrong=history.filter(a=>a.status==='completed').flatMap(a=>a.results.filter(r=>r.verdict!=='AC'&&r.verdict!=='EXCLUDED')).length;
 const singleQuestion=single?.paperId===paper?.id?paper?.questions.find(q=>q.id===single?.results[0]?.questionId):undefined;
 const timeText=`${String(Math.floor(elapsed/3600)).padStart(2,'0')}:${String(Math.floor(elapsed/60)%60).padStart(2,'0')}:${String(elapsed%60).padStart(2,'0')}`;
 const wrongItems=history.filter(a=>a.status==='completed').flatMap(a=>a.results.filter(g=>g.verdict!=='AC'&&g.verdict!=='EXCLUDED').map(g=>({a,g})));

 return <div className="app-shell" style={{'--question-font':font+'px'} as React.CSSProperties}>
  <header className="topbar">
   <button className="brand" onClick={()=>goHome()} aria-label="返回题集"><span className="brand-symbol"><BookOpen size={22}/></span><span>ADS<span className="brand-divider"/>练习室</span></button>
   {paper?<div className="breadcrumb"><span>题目集</span><ChevronRight size={14}/><strong>{paper.title}</strong></div>:<div className="header-subtitle">高级数据结构与算法分析</div>}
   <div className="header-actions">{engineReady!==null&&<span className={'oj-status '+(engineReady?'online':'')}>{engineReady?'OJ 已连接':'OJ 暂不可用'}</span>}
    {paper&&<span className={'session-badge '+(isDraft?'':'done')}>{isBrowsing?'考前浏览':isDraft?'答题中':attempt?.status==='judging'?'评测中':'已交卷'}</span>}
    <button className="icon-button" aria-label="阅读设置" onClick={()=>setSettings(!settings)}><Settings2 size={20}/></button>
    {session?.authenticated?<div className="account-chip"><span className="avatar" title={session.displayName||''}>{session.initials}</span><a href={session.signOutUrl||'/signout-with-chatgpt?return_to=%2F'} target="_top" className="account-signout">退出</a></div>:session&&<a className="primary small" href={session.signInUrl} target="_top">使用 ChatGPT 登录</a>}
   </div>
  </header>
  {settings&&<div className="settings-popover"><div className="between"><strong>阅读设置</strong><button className="icon-button" aria-label="关闭阅读设置" onClick={()=>setSettings(false)}><X size={16}/></button></div><div className="between settings-row"><span>题目字号</span><div className="font-buttons"><button aria-label="减小字号" disabled={font<=16} onClick={()=>{setFont(font-1);localStorage.setItem('ads-font',String(font-1))}}>A−</button><span>{font}px</span><button aria-label="增大字号" disabled={font>=23} onClick={()=>{setFont(font+1);localStorage.setItem('ads-font',String(font+1))}}>A+</button></div></div><p>英文正文采用宽松行距，代码保持等宽排版。</p></div>}
  <nav className="rail" aria-label="主导航">
   <button className={section==='sets'?'rail-button selected':'rail-button'} onClick={()=>goHome('sets')}><LayoutGrid size={22}/><span>题目集</span></button>
   <button className={section==='history'?'rail-button selected':'rail-button'} onClick={()=>goHome('history')}><History size={22}/><span>提交记录</span></button>
   <button className={section==='wrong'?'rail-button selected':'rail-button'} onClick={()=>goHome('wrong')}><Flag size={22}/><span>错题本</span></button>
   <div className="rail-bottom"><GraduationCap size={23}/><span>ADS</span></div>
  </nav>
  {loading?<main className="loading-view"><Loader2 className="spin" size={28}/><p>正在准备题目…</p></main>:!paper?<main className="dashboard">
   <div className="dashboard-heading"><div><div className="eyebrow">Advanced Data Structures</div><h1>{section==='sets'?'题目集':section==='history'?'作答记录':'错题回顾'}</h1><p>{section==='sets'?'选择一份试卷开始，或继续上次的练习。':section==='history'?'草稿自动保存。已提交的试卷可随时查看评分与解析。':'查看已完成评测的错题，回到原题理解每一步。'}</p></div></div>
   <div className="overview-stats"><div><span className="stat-icon"><BookOpen size={21}/></span><div><strong>{catalog.length}<small>份</small></strong><span>精选题目集</span></div></div><div><span className="stat-icon"><ListChecks size={21}/></span><div><strong>{catalog.reduce((n,p)=>n+p.total,0)}<small>道</small></strong><span>原卷题目</span></div></div><div><span className="stat-icon green"><CheckCircle2 size={21}/></span><div><strong>{session?.authenticated?finished.length:'—'}<small>次</small></strong><span>已提交作答</span></div></div><div><span className="stat-icon orange"><Flag size={21}/></span><div><strong>{session?.authenticated?totalWrong:'—'}<small>道</small></strong><span>待回顾错题</span></div></div></div>
   {section==='sets'?<>
    <div className="catalog-tools"><label className="search"><Search size={17}/><input aria-label="搜索题目集" placeholder="搜索题集" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    <div className="paper-grid">{catalog.filter(p=>(p.title+p.subtitle).toLowerCase().includes(query.toLowerCase())).map(p=>{const draft=history.find(a=>a.paperId===p.id&&a.status==='draft');const previous=history.find(a=>a.paperId===p.id&&a.status==='completed');return <article className="paper-card" key={p.id}>
     <div className="card-top"><span className="paper-label">{p.label||'期中试卷'}</span></div><h3>{p.title.replace(' · ADS 期中','').replace(' · ADS','')}</h3>
     <div className="paper-metrics"><span><ListChecks size={15}/>{p.total} 道题</span><span><Clock3 size={15}/>{p.durationMinutes} 分钟</span><span>{fmt(p.points)} 分</span></div>
     <div className="topic-tags">{p.topics.slice(0,3).map(t=><span key={t}>{t}</span>)}</div>
     {p.excluded>0&&<div className="card-note"><AlertCircle size={14}/>{p.excluded} 道题仅供阅读</div>}
     <div className="card-footer"><span>{!session?.authenticated?'登录后保存个人作答':draft?'有进行中的草稿':previous?`最近得分 ${fmt(previous.score)} / ${previous.maxScore}`:'尚未作答'}</span><div className="card-actions"><button className="outline small" disabled={busy} onClick={()=>previewPaper(p.id)}>浏览试卷</button>{session?.authenticated&&<button className="primary small" disabled={busy} onClick={()=>openPaper(p.id)}>{draft?'继续答题':'开始答题'}</button>}</div></div>
    </article>})}</div>
    <div className="practice-note"><span className="note-icon"><Code2 size={23}/></span><div><strong>交卷，一次完成全部批改</strong><p>客观题自动判分；编程题按难度加权给分；程序填空逐空独立评测，每空全通过才得分。每次运行都有时间与内存限制。</p></div></div>
   </>:section==='history'?<section className="history-panel"><div className="section-heading"><h2>作答记录 <span>{history.length}</span></h2></div>{!session?.authenticated?<SignInPrompt href={session?.signInUrl||'/signin-with-chatgpt?return_to=%2F'}/>:!history.length?<Empty text="还没有作答记录，先选一份题集开始。"/>:<div className="record-table"><div className="record-head"><span>题目集</span><span>开始时间</span><span>状态</span><span>得分</span><span/></div>{history.map(a=><button key={a.id} className="record-row" onClick={()=>loadAttempt(a)}><strong>{(a.paperTitle||catalog.find(p=>p.id===a.paperId)?.title||a.paperId)}</strong><span>{date(a.createdAt)}</span><span className={'record-status '+a.status}>{({draft:'答题中',completed:'已完成',judging:'评测中',error:'评测待重试'} as Record<string,string>)[a.status]}</span><span>{a.status==='draft'?'—':fmt(a.score)+' / '+a.maxScore}</span><ChevronRight size={16}/></button>)}</div>}</section>:<section className="history-panel"><div className="section-heading"><h2>错题回顾 <span>{wrongItems.length}</span></h2></div>{!session?.authenticated?<SignInPrompt href={session?.signInUrl||'/signin-with-chatgpt?return_to=%2F'}/>:!wrongItems.length?<Empty text="完成一份试卷后，答错或未作答的题目会出现在这里。"/>:wrongItems.map(({a,g},i)=><button key={a.id+g.questionId} className="wrong-row" onClick={async()=>{await loadAttempt(a);const p=await api<Paper>('/api/papers/'+a.paperId+'?attempt='+encodeURIComponent(a.id));setActive(p.questions.findIndex(q=>q.id===g.questionId));setReport(false)}}><span className="wrong-number">{String(i+1).padStart(2,'0')}</span><div><strong>{(a.paperTitle||catalog.find(p=>p.id===a.paperId)?.title||a.paperId)}</strong><p>{a.paperId==='laolao-2026'?'原题':'题号'} {g.questionId.split('-').slice(-2).join('-')} · {date(a.submittedAt||a.createdAt)}</p></div><Verdict value={g.verdict}/><ChevronRight size={17}/></button>)}</section>}
   <footer className="dashboard-footer">ADS 练习室 <span>让每一道题，都有清楚的来路。</span></footer>
  </main>:<div className={'workspace '+(collapsed?'sidebar-collapsed':'')}>
   <aside className="question-sidebar">
    <div className="sidebar-heading"><strong>题目总览</strong><span>{isBrowsing?'题数':'作答 / 题数'}</span></div>
    {groupedByWeek?<label className="week-jump"><span>按周浏览 · 全套连续编号</span><select aria-label="跳转到周次" value={question?.group} onChange={e=>jump(paper.questions.findIndex(q=>q.group===e.target.value))}>{navigationGroups.map(group=><option key={group.key} value={group.key}>{group.label} · 第 {group.items[0].q.number}–{group.items.at(-1)!.q.number} 题</option>)}</select></label>:<div className="type-list">{navigationGroups.map(group=><button key={group.key} className={question?.type===group.key&&!report?'type-item active':'type-item'} onClick={()=>jump(group.items[0].i)}><strong>{group.label}</strong><span>{isBrowsing?group.items.length:group.items.filter(({q})=>answered(q,answers[q.id])).length+' / '+group.items.length}</span></button>)}</div>}
    <div className="sidebar-grid-header"><strong>答题卡</strong><button className="plain tiny" onClick={()=>setWrongOnly(!wrongOnly)}>{isSubmitted?(wrongOnly?'显示全部':'只看错题'):isBrowsing?'浏览模式':'自动保存'}</button></div>
    {navigationGroups.map(group=><div className="question-group" key={group.key} aria-label={group.label+'题目'}><div className="group-label"><span>{group.label}</span>{groupedByWeek&&<span className="group-progress">{isBrowsing?group.items.length+' 题':group.items.filter(({q})=>answered(q,answers[q.id])).length+' / '+group.items.length}</span>}</div><div className="number-grid">{group.items.filter(({q})=>!wrongOnly||!isSubmitted||!!gradeFor(q.id)&&!['AC','EXCLUDED'].includes(gradeFor(q.id)!.verdict)).map(({q,i})=>{const g=gradeFor(q.id);return <button key={q.id} title={(q.group?q.group+' · ':'')+q.title} aria-label={'题目 '+q.number} aria-current={i===active&&!report?'step':undefined} onClick={()=>jump(i)} className={'number-tile '+(i===active&&!report?'current ':'')+(q.excluded?'excluded ':g?(g.verdict==='AC'?'correct ':['JUDGING','SYSTEM_ERROR','EXCLUDED'].includes(g.verdict)?'':'incorrect '):answered(q,answers[q.id])?'answered ':'')}>{groupedByWeek?q.number:q.number.split('-').at(-1)}{flags.includes(q.id)&&<i/>}</button>})}</div></div>)}
    {!isBrowsing&&<><div className="tile-legend"><span><i className="lg-correct"/>正确</span><span><i className="lg-incorrect"/>错误 / 部分通过</span><span><i className="lg-answered"/>已作答</span><span><i/>未作答</span><span><i className="lg-flag"/>标记</span></div>
    <div className="sidebar-bottom"><div><span>整体进度</span><strong>{completed} / {gradable}</strong></div><div className="progress"><i style={{width:(completed/Math.max(gradable,1)*100)+'%'}}/></div><p>建议用时 {paper.durationMinutes} 分钟</p></div></>}
   </aside>
   <main className="exam-main">
    <div className="exam-toolbar"><div className="toolbar-left"><button className="icon-button" aria-label={collapsed?'展开答题卡':'收起答题卡'} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}</button><span>{isBrowsing?<span className="muted">只读预览 · 不计时</span>:isDraft?<><Clock3 size={16}/><span className="timer">{timeText}</span></>:<button className={'plain '+(report?'blue':'')} onClick={()=>setReport(true)}><ListChecks size={17}/>答题报告</button>}</span></div><div className="toolbar-right">{isBrowsing?<><button className="outline" onClick={()=>goHome()}>返回题集</button>{session?.authenticated?<button className="primary" disabled={busy} onClick={()=>openPaper(paper.id)}>{history.some(a=>a.paperId===paper.id&&a.status==='draft')?'继续答题':'开始答题'}</button>:<a className="primary" target="_top" href={'/signin-with-chatgpt?return_to='+encodeURIComponent('/?start='+encodeURIComponent(paper.id))}>登录后答题</a>}</>:isDraft?<><span className={'save-indicator '+(saveStatus==='保存失败'?'failed':'')}><Check size={14}/>{saveStatus}</span><button className="outline partial-submit-button" onClick={()=>{setSubmitMode('partial');setSelectedQuestions(partialCandidates.map(q=>q.id));setConfirm(true)}} disabled={busy}><ListChecks size={16}/>部分评测</button><button className="primary" onClick={()=>{setSubmitMode('full');setConfirm(true)}} disabled={busy}><Send size={16}/>提交整份试卷</button></>:<><span className="muted">{attempt?.submittedAt&&date(attempt.submittedAt)} 提交</span><a className="outline report-export" aria-label="导出完整报告（Markdown .md）" title="导出完整报告（Markdown .md）" href={"/api/attempts/"+attempt!.id+"/report"} download><Download size={16}/><span>导出报告 .md</span></a><button className="outline" onClick={()=>{setConfirm(false);goHome()}}>返回题集</button>{partial&&<button className="primary" disabled={busy} onClick={()=>openPaper(paper.id)}>继续答题</button>}</>}</div></div>
    {isBrowsing&&<div className="browse-banner"><ShieldCheck size={16}/><span>本页可查看题干、选项和代码骨架。点「开始答题」后才进入作答。</span></div>}{isDraft&&engineReady===false&&<div className="engine-banner"><AlertCircle size={16}/><span>Judge0 与本地备用评测暂不可用。客观题可正常评测，程序作答会保存，服务恢复后可重试。</span></div>}{attempt?.status==='judging'&&<div className="judge-banner"><Loader2 size={17} className="spin"/><span>客观题已批改，程序正在独立评测{attempt.judgeBackend?'（'+attempt.judgeBackend+'）':''}。你可以继续查看解析。</span><strong>{attempt.results.flatMap(r=>r.cases||[]).filter(c=>!['QUEUED','RUNNING'].includes(c.verdict)).length} / {attempt.results.flatMap(r=>r.cases||[]).length} 测试点</strong></div>}
    {attempt?.error&&<div className="error-banner"><AlertCircle size={18}/><span>{attempt.error} 已保存客观题得分和已完成测试点；总分尚未最终确定。</span><button className="outline small" disabled={busy} onClick={retry}><RotateCcw size={14}/>重试评测</button></div>}
    <div className="question-scroll" ref={scroller}>
    {report?<div className="report-page"><div className="report-heading"><div><div className="eyebrow">PRACTICE REPORT</div><h1>{partial?'部分评测报告':'这一次，学到了什么？'}</h1><p>{paper.title}{partial?' · 仅评测已选作答':''} · {attempt?.status==='completed'?'批改完成':'已提交，评测进行中'}</p></div><div className="score-circle"><strong>{fmt(attempt?.score||0)}</strong><span>/ {attempt?.maxScore} 分{attempt?.status!=='completed'?' · 暂计':''}</span></div></div><div className="report-stats"><div><span>答对题数</span><strong>{attempt?.results.filter(r=>r.verdict==='AC').length}<small> / {gradedTotal}</small></strong></div><div><span>作答用时</span><strong>{Math.floor(elapsed/60)}<small> 分 {elapsed%60} 秒</small></strong></div><div><span>程序得分</span><strong>{fmt(attempt?.results.filter(r=>paper.questions.find(q=>q.id===r.questionId)?.program).reduce((s,r)=>s+r.score,0)||0)}<small> / {attempt?.results.filter(r=>paper.questions.find(q=>q.id===r.questionId)?.program).reduce((s,r)=>s+r.maxScore,0)||0}</small></strong></div></div>
     <div className="section-heading"><h2>逐题回顾</h2><button className="outline small" onClick={()=>setWrongOnly(!wrongOnly)}>{wrongOnly?'查看全部':'只看错题'}</button></div><div className="result-list">{paper.questions.map((q,i)=>({q,i,g:gradeFor(q.id)})).filter(({g})=>!wrongOnly||!!g&&g.verdict!=='AC'&&g.verdict!=='EXCLUDED').map(({q,i,g})=><button className="result-row" key={q.id} onClick={()=>jump(i)}><span className="result-question-number">{q.number}</span><div><strong>{q.title}</strong><span>{typeNames[q.type]}{q.program?' · '+q.program.testCount+' 个独立测试点'+(q.program.blanks?' / 空':''):''}</span></div><Verdict value={g?.verdict||(partial?'NOT_SUBMITTED':'UNANSWERED')}/><span className="row-score">{g?<>{fmt(g.score)}<small> / {g.maxScore}</small></>:'—'}</span><ChevronRight size={17}/></button>)}</div>
     {!partial&&<button className="audit-toggle" onClick={()=>setShowAudit(!showAudit)}><ShieldCheck size={17}/>原卷核验与评分说明<ChevronRight className={showAudit?'rotate':''} size={16}/></button>}{showAudit&&<div className="audit-notes">{attempt?.sourceNotes?.map((n,i)=><Markdown key={i}>{n}</Markdown>)}</div>}
    </div>:question&&<article className="question-content" key={question.id}>
     <div className="question-heading"><div><span className="q-number">{question.group?`第 ${question.number} 题`:question.number}</span>{question.group&&<span className="week-chip">{question.group}</span>}<span className="type-chip">{typeNames[question.type]}</span><span className="points-chip">{question.points?fmt(question.points)+' 分':'不计分'}</span>{question.type==='multiple'&&<span className="muted">多选题 · 漏选、错选不得分</span>}</div>{!isBrowsing&&<button className={'flag-button '+(flags.includes(question.id)?'flagged':'')} disabled={!isDraft} onClick={()=>toggleFlag(question.id)}><Flag size={17}/>{flags.includes(question.id)?'已标记':'标记此题'}</button>}</div>
     <h2 className="question-title">{question.title}</h2>{question.source&&<p className="question-source">来源：{question.source}</p>}
     {question.program&&<div className="limit-row"><span><Clock3 size={14}/>{question.program.timeMs} ms / 测试点</span><span>{question.program.memoryMb} MB / 测试点</span><span>{question.program.testCount} 个独立测试点{question.program.blanks?' / 空':''}</span><span>C11{question.type==='code'?' / C++17':''}</span></div>}
     {isDraft&&questionLocked&&<div className="public-note answer-lock-note" role="status"><ShieldCheck size={16}/>此题已部分评测，作答已锁定；不能修改或清空。请继续完成其他未评测题目。</div>}
     {question.publicNote&&<div className={'public-note '+(question.excluded?'excluded-note':'')}><AlertCircle size={16}/>{question.publicNote}</div>}
     <Markdown>{question.statement}</Markdown>
     {question.program&&<div className="grading-policy"><ShieldCheck size={16}/><div>{question.type==='blanks'?<><strong>逐空全通过计分</strong><p>每个空使用全部测试点独立评测：全部 AC 得该空满分，否则该空为 0 分；其他空的错误不会影响本空。</p></>:<><strong>测试点加权计分</strong><p>各测试点独立运行，分值依次为 {question.program.casePoints?.map(fmt).join(' / ')||'以本次报告为准'} 分。基础点较低，复杂、边界和压力点较高。</p></>}</div></div>}
     {question.type==='code'&&question.program?.driverCode&&<details className="judge-driver" open><summary>评测主程序与调用约定</summary><Markdown>{'```c\n'+question.program.driverCode+'\n```'}</Markdown><p className="muted">上述驱动展示实际参数、变量、输入读取及调用方式；隐藏输入和标准输出不包含在其中。{question.program.submissionMode==='program'?'请提交含 main 的完整程序。':'请提交题目要求的函数及辅助定义。'}</p></details>}

     {question.figures?.map((f,i)=><figure className="question-figure" key={f}><img src={f} alt={'Original diagram '+(i+1)}/></figure>)}
     {question.type==='blanks'&&(question.displayCode||question.program?.starter)&&<div className="code-display"><Markdown>{'```c\n'+(question.displayCode||question.program?.starter)+'\n```'}</Markdown></div>}
     {(question.type==='boolean'||question.type==='single'||question.type==='multiple')&&<fieldset className="options" disabled={!canEdit||question.excluded}><legend className="sr-only">选择答案</legend>{(question.type==='boolean'?[{key:'T',text:'True'},{key:'F',text:'False'}]:question.options||[]).map(o=>{const selected=Array.isArray(answers[question.id])?(answers[question.id] as string[]).includes(o.key):answers[question.id]===o.key;const correct=isReviewed&&(Array.isArray(grade?.answer)?grade?.answer.includes(o.key):grade?.answer===o.key);return <label key={o.key} className={'option '+(selected?'chosen ':'')+(isReviewed?(correct?'right-answer ':selected?'wrong-answer ':''):'')}><input type={question.type==='multiple'?'checkbox':'radio'} name={question.id} value={o.key} checked={selected} onChange={()=>{if(question.type==='multiple'){const old=Array.isArray(answers[question.id])?answers[question.id] as string[]:[];update(question,old.includes(o.key)?old.filter(x=>x!==o.key):[...old,o.key])}else update(question,o.key)}}/><span className="option-letter">{o.key}.</span><Markdown>{o.text}</Markdown>{isReviewed&&correct&&<CheckCircle2 size={18} className="option-correct-icon"/>}</label>})}</fieldset>}
     {!isBrowsing&&question.type==='blanks'&&!question.excluded&&<div className="blank-answer-area"><div className="answer-section-label"><Code2 size={18}/><strong>填写代码</strong><span>每空独立替换标准程序；本空全部测试通过才得满分，否则为 0 分</span></div>{Array.from({length:question.program?.blanks||0},(_,i)=><label className="blank-field" key={i}><div><strong>空 {i+1}</strong><span>{fmt(question.program?.blankPoints[i]||0)} 分</span>{isReviewed&&((isSubmitted&&!partial)||grade?.cases?.some(c=>c.blank===i))&&<span>{fmt(grade?.blankResults?.find(b=>b.blank===i)?.score??grade?.cases?.filter(c=>c.blank===i).reduce((s,c)=>s+c.points,0)??0)} 分已得</span>}</div><textarea aria-label={'空 '+(i+1)} readOnly={!canEdit} spellCheck={false} placeholder="在此输入本空代码" rows={2} value={Array.isArray(answers[question.id])?(answers[question.id] as string[])[i]||'':''} onChange={e=>{const next=Array.from({length:question.program!.blanks},(_,j)=>Array.isArray(answers[question.id])?(answers[question.id] as string[])[j]||'':'');next[i]=e.target.value;update(question,next)}}/></label>)}</div>}
     {isBrowsing&&question.type==='code'&&question.program?.starter&&<div className="code-display"><Markdown>{'```c\n'+question.program.starter+'\n```'}</Markdown></div>}
     {!isBrowsing&&question.type==='code'&&!question.excluded&&<div className="code-editor"><div className="editor-top"><span><Code2 size={17}/>程序代码</span><label>语言<select aria-label="编程语言" disabled={!canEdit} value={((answers[question.id] as {language?:string})?.language)||'c'} onChange={e=>{const a=answers[question.id] as {code?:string};update(question,{code:a?.code||question.program?.starter||'',language:e.target.value as 'c'|'cpp'})}}><option value="c">C · GCC 9.2 / C11</option><option value="cpp">C++ · GCC 9.2 / C++17</option></select></label></div><textarea aria-label="程序代码" spellCheck={false} readOnly={!canEdit} value={(answers[question.id] as {code?:string})?.code??question.program?.starter??''} onChange={e=>update(question,{code:e.target.value,language:((answers[question.id] as {language?:'c'|'cpp'})?.language)||'c'})} onKeyDown={e=>{if(e.key==='Tab'&&canEdit){e.preventDefault();const t=e.currentTarget,p=t.selectionStart;const text=t.value.slice(0,p)+'    '+t.value.slice(t.selectionEnd);update(question,{code:text,language:((answers[question.id] as {language?:'c'|'cpp'})?.language)||'c'});requestAnimationFrame(()=>{t.selectionStart=t.selectionEnd=p+4})}}}/><div className="editor-footer"><span>仅提交所需函数，无需 main</span><span>{new TextEncoder().encode((answers[question.id] as {code?:string})?.code||'').length} / 16384 bytes</span></div></div>}
     {isDraft&&question.type==='code'&&question.program&&!question.excluded&&<div className="single-actions">
      <button className="outline" disabled={singleBusy||busy} onClick={()=>openSingle(question,false)}>查看上次提交</button>
      <button className="primary" disabled={singleBusy||busy||questionLocked||!answered(question,answers[question.id])} onClick={()=>openSingle(question,true)}><Send size={16}/>提交本题作答</button>
     </div>}
     {isDraft&&!question.excluded&&!questionLocked&&<div className="answer-hint"><Check size={15}/>{question.type==='code'?'作答自动保存。单题评测仅反馈本次运行结果。':'作答自动保存，提交整份试卷后统一批改。'}</div>}
     {isSubmitted&&!grade&&partial&&<div className="public-note"><ShieldCheck size={16}/>此题尚未参与本次或此前的部分评测，答案与解析保持隐藏。点击“继续答题”回到原草稿。</div>}{isSubmitted&&grade&&<>{!attempt?.results.some(g=>g.questionId===question.id)&&savedReview&&<div className="public-note">此前部分评测的结果 · 不计入本次得分</div>}<Review question={question} grade={grade} attemptId={attempt?.results.some(g=>g.questionId===question.id)?attempt!.id:savedReview!.attemptId}/></>}
     {isDraft&&questionLocked&&grade&&savedReview&&<div className={'draft-review '+(grade.verdict==='AC'?'review-correct':['JUDGING','SYSTEM_ERROR'].includes(grade.verdict)?'review-pending':'review-incorrect')}><div className="review-heading"><strong>部分评测结果</strong><Verdict value={grade.verdict}/><span>{fmt(grade.score)} / {grade.maxScore} 分</span></div>{savedReview.error&&<p role="alert">{savedReview.error}</p>}<details><summary>展开解析与评测结果</summary><Review question={question} grade={grade} attemptId={savedReview.attemptId}/></details></div>}
    </article>}
    </div>
    {!report&&<footer className="exam-footer"><span>当前第 {active+1} 题，共 {paper.questions.length} 题</span><div><button className="outline" disabled={active===0} onClick={()=>jump(active-1)}>上一题</button><button className="primary" disabled={active===paper.questions.length-1} onClick={()=>jump(active+1)}>下一题</button></div>{isSubmitted&&<button className="plain blue" onClick={()=>setReport(true)}>返回报告</button>}</footer>}
   </main>
  </div>}
  {singleOpen&&single&&singleQuestion&&<SingleResult question={singleQuestion} attempt={single} close={()=>setSingleOpen(false)} retry={retrySingle} busy={singleBusy}/>}
  {notice&&<div className="toast" role="alert"><AlertCircle size={18}/>{notice}<button aria-label="关闭提示" onClick={()=>setNotice('')}><X size={16}/></button></div>}
  {confirm&&paper&&<div className="modal-backdrop"><div className="submit-modal" role="dialog" aria-modal="true" aria-label={submitMode==='partial'?'部分评测':'提交整份试卷'}><button className="modal-close icon-button" aria-label="取消交卷" onClick={()=>setConfirm(false)} disabled={busy}><X size={20}/></button><div className="modal-icon"><Send size={27}/></div><h2>{submitMode==='partial'?'评测已作答的部分':'准备好交卷了吗？'}</h2><p>{paper.title}</p><div className="submit-counts"><div><strong>{submitMode==='partial'?selectedQuestions.length:completed}</strong><span>{submitMode==='partial'?'已选题目':'已作答'}</span></div><div><strong>{submitMode==='partial'?Math.max(0,gradable-lockedQuestionIds.length-selectedQuestions.length):Math.max(0,gradable-completed)}</strong><span>{submitMode==='partial'?'保持未评测':'未完成'}</span></div><div><strong>{submitMode==='partial'?fmt(partialMax):activeCatalog?.points}</strong><span>本次总分</span></div></div>{submitMode==='partial'&&<div className="partial-selection">{partialCandidates.map(q=><label key={q.id}><input type="checkbox" checked={selectedQuestions.includes(q.id)} onChange={()=>setSelectedQuestions(s=>s.includes(q.id)?s.filter(id=>id!==q.id):[...s,q.id])}/><span>{q.number}</span><strong>{q.title}</strong></label>)}{!partialCandidates.length&&<p>没有已作答且未评测的题目。请先完成其他题目再提交部分评测。</p>}</div>}<p className="submit-explainer">{submitMode==='partial'?'仅评测已勾选的作答；程序填空只评测已填写的空。提交后所选题目整题锁定（含全部程序空），不能修改或清空；未选题目仍可继续作答，不公开答案与解析。':'交卷后不能修改本次作答。客观题立即批改，程序逐空、逐测试点评测，完成后汇总成绩。你可以新开一次练习。'}</p><div className="modal-actions"><button className="outline" disabled={busy} onClick={()=>setConfirm(false)}>继续检查</button><button className="primary" disabled={busy||(submitMode==='partial'&&!selectedQuestions.length)} onClick={submit}>{busy?<Loader2 size={17} className="spin"/>:<Send size={16}/ >}{submitMode==='partial'?'开始部分评测':'确认提交'}</button></div></div></div>}
 </div>
}
function Empty({text}:{text:string}){return <div className="empty-state"><BookOpen size={35}/><p>{text}</p></div>}
function Review({question:q,grade:g,attemptId}:{question:Question;grade:Grade;attemptId:string}){
 const [showCode,setShowCode]=useState(false);
 return <section className="review-section">
  <div className="review-heading"><strong>批改结果</strong><Verdict value={g.verdict}/><span>{fmt(g.score)} / {g.maxScore} 分</span></div>
  <CaseDetails question={q} grade={g} attemptId={attemptId}/>
  {g.auditNote&&<div className="audit-box"><ShieldCheck size={18}/><div><strong>原卷核验说明</strong><Markdown>{g.auditNote}</Markdown></div></div>}
  <div className="explanation"><div className="explanation-title"><BookOpen size={19}/><strong>中文解析</strong></div>{g.answer&&!q.program&&<p className="correct-answer">正确答案：<strong>{Array.isArray(g.answer)?g.answer.join(q.type==='single'?' 或 ':'、'):g.answer==='T'?'T · True':g.answer==='F'?'F · False':g.answer}</strong></p>}<Markdown>{g.explanation||'本题暂无解析。'}</Markdown>{q.program&&g.answer&&<><button className="outline small reference-toggle" onClick={()=>setShowCode(!showCode)}>{showCode?'收起参考答案':'查看参考答案'}<ChevronRight size={15} className={showCode?'rotate':''}/></button>{showCode&&<div className="reference-answers">{Array.isArray(g.answer)?g.answer.map((a,i)=>a?<div key={i}><strong>空 {i+1}</strong><Markdown>{'```c\n'+a+'\n```'}</Markdown></div>:null):<Markdown>{'```c\n'+g.answer+'\n```'}</Markdown>}</div>}</>}</div>
 </section>;
}

function CaseDetails({question:q,grade:g,attemptId}:{question:Question;grade:Grade;attemptId:string}){
 if(!g.cases?.length)return null;
 return <div className="case-results">
   {Array.from(new Set(g.cases.map(c=>c.blank))).map(blank=>{
    const total=g.blankResults?.find(b=>b.blank===blank);
    return <div className="case-group" key={blank}>
     {q.type==='blanks'&&<h4>空 {blank+1} · 独立评测 {total&&<><Verdict value={total.verdict}/><span>{fmt(total.score)} / {fmt(total.maxScore)} 分 · 全通过计分</span></>}</h4>}
     <div className="case-table"><div className="case-head"><span>测试点</span><span>结果</span><span>用时</span><span>内存</span><span>{total?'数据':'得分 / 数据'}</span></div>
      {g.cases!.filter(c=>c.blank===blank).map(c=><div className="case-row" key={c.index}><span>#{c.index+1}</span><Verdict value={c.verdict}/><span>{c.timeMs==null?'—':c.timeMs+' ms'}</span><span>{c.memoryKb==null?'—':fmt(c.memoryKb/1024)+' MB'}</span><span className="case-score-action">{!total&&<>{fmt(c.points)} / {fmt(c.maxPoints)}</>}{total&&c.verdict==='AC'&&<span className="muted">通过</span>}{canDownloadCase(c.verdict)&&<a className="download-case" href={'/api/attempts/'+attemptId+'/cases/'+q.id+'/'+c.blank+'/'+c.index} download title={'下载测试点 '+(c.index+1)+' 数据'}><Download size={13}/><span>下载</span></a>}</span></div>)}
     </div>
     {g.cases!.some(c=>c.blank===blank&&c.verdict==='CE')&&<details className="compile-diagnostic" open><summary>编译信息</summary><pre>{g.cases!.find(c=>c.blank===blank&&c.verdict==='CE'&&c.diagnostic)?.diagnostic||'评测服务未返回编译日志。'}</pre></details>}
    </div>;
   })}
   <p className="muted">{g.blankResults?'每空所有测试点均 AC 才得该空满分，否则为 0 分。各空互不影响。':q.type==='blanks'?'此历史记录按提交时的逐测试点规则计分。':'各测试点独立运行，按本次提交保存的分值计分。'}已有评测结果的测试点可下载输入和期望输出。</p>
  </div>;
}

function SingleResult({question,attempt,close,retry,busy}:{question:Question;attempt:Attempt;close:()=>void;retry:()=>void;busy:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 const grade=attempt.results[0];
 const answer=attempt.answers[question.id];
 const code=answer&&typeof answer==='object'&&!Array.isArray(answer)?answer:undefined;
 const time=Math.max(...(grade?.cases||[]).map(c=>c.timeMs??-1),-1);
 const memory=Math.max(...(grade?.cases||[]).map(c=>c.memoryKb??-1),-1);
 return <dialog ref={dialog} className="single-dialog" aria-labelledby="single-result-title" onClose={close}>
  <header><h2 id="single-result-title">单题提交结果</h2><button className="icon-button" aria-label="关闭结果" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
  <div className="single-dialog-content">
   <dl className="single-summary" aria-live="polite">
    <div><dt>题目</dt><dd>{question.number} · {question.title}</dd></div>
    <div><dt>语言</dt><dd>{code?.language==='cpp'?'C++17':'C11'}</dd></div>
    <div><dt>提交时间</dt><dd>{attempt.submittedAt?date(attempt.submittedAt):'—'}</dd></div>
    <div><dt>状态</dt><dd>{attempt.status==='error'?<Verdict value="SYSTEM_ERROR"/>:<Verdict value={grade?.verdict||'JUDGING'}/>}</dd></div>
    <div><dt>得分</dt><dd>{fmt(attempt.score)} / {fmt(attempt.maxScore)}{attempt.status!=='completed'?'（暂计）':''}</dd></div>
    <div><dt>峰值用时</dt><dd>{time<0?'—':time+' ms'}</dd></div>
    <div><dt>峰值内存</dt><dd>{memory<0?'—':fmt(memory/1024)+' MB'}</dd></div>
   </dl>
   {attempt.error&&<div className="error-banner"><AlertCircle size={16}/><span>{attempt.error}</span><button className="outline small" disabled={busy} onClick={retry}>重试评测</button></div>}
   {!!grade?.cases?.length&&<section aria-labelledby="single-cases-title">
    <h3 id="single-cases-title" className="single-cases-title">评测明细</h3>
    <CaseDetails grade={grade} question={question} attemptId={attempt.id}/>
   </section>}
   {code&&<details className="submitted-code"><summary>提交代码</summary><pre>{code.code}</pre></details>}
  </div>
 </dialog>
}

function SignInPrompt({href}:{href:string}){return <div className="sign-in-prompt"><ShieldCheck size={30}/><h3>登录后查看个人记录</h3><p>草稿、成绩和错题仅你本人可见。</p><a href={href} target="_top" className="primary small">使用 ChatGPT 登录</a></div>}
