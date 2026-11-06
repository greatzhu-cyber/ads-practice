import type { Answer, Attempt, CaseResult, Grade, Paper, Question } from './types';

const names:Record<string,string>={AC:'正确 / 通过',WA:'答案错误',PARTIAL:'部分通过',CE:'编译错误',TLE:'运行超时',MLE:'内存超限',RE:'运行错误',OLE:'输出超限',UNANSWERED:'未作答',EXCLUDED:'不计分',JUDGING:'评测中',QUEUED:'排队中',RUNNING:'运行中',SYSTEM_ERROR:'评测服务异常',NOT_SUBMITTED:'未参与本次提交'};
const types:Record<string,string>={boolean:'判断题',single:'单选题',multiple:'多选题',blanks:'程序填空',code:'函数编程'};
const fmt=(n:number)=>Number.isInteger(n)?String(n):String(Math.round(n*100)/100);
const status=(s:string)=>`${names[s]||s}（${s}）`;
const cell=(s:string)=>s.replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
const date=(n:number)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(n);
function codeBlock(text:string,language='c'){
 const longest=Math.max(0,...(text.match(/`+/g)||[]).map(x=>x.length));const fence='`'.repeat(Math.max(3,longest+1));
 return `${fence}${language}\n${text}\n${fence}`;
}
function selection(q:Question,a:Answer|undefined){
 if(a===undefined||a===''||Array.isArray(a)&&!a.length)return '未作答';
 const values=Array.isArray(a)?a:typeof a==='string'?[a]:[];
 return values.map(v=>q.type==='boolean'?v==='T'?'T. True':v==='F'?'F. False':v:`${v}${q.options?.find(o=>o.key===v)?'. '+q.options.find(o=>o.key===v)!.text:''}`).join('\n\n');
}
function submitted(a:Attempt,q:Question){return a.mode!=='partial'||!!a.scope&&Object.prototype.hasOwnProperty.call(a.scope,q.id);}
function allowedBlanks(a:Attempt,q:Question){
 const count=q.program?.blanks||0;
 if(a.mode!=='partial')return Array.from({length:count},(_,i)=>i);
 const slots=a.scope?.[q.id];return Array.isArray(slots)?slots.filter(i=>Number.isInteger(i)&&i>=0&&i<count):[];
}
function visibleCases(a:Attempt,q:Question,g:Grade|undefined):CaseResult[]{
 if(!submitted(a,q))return [];
 const slots=allowedBlanks(a,q);return (g?.cases||[]).filter(c=>q.type!=='blanks'||slots.includes(c.blank));
}
/** Takes public question DTOs and this owner's submitted result snapshot, never JudgeSpec/jobs. */
export function renderAttemptReport(paper:Paper,attempt:Attempt,origin:string,exportedAt=Date.now()):string{
 const graded=attempt.status!=='draft';
 const getGrade=(q:Question)=>graded&&submitted(attempt,q)?attempt.results.find(g=>g.questionId===q.id):undefined;
 const verdict=(q:Question)=>!submitted(attempt,q)?'NOT_SUBMITTED':getGrade(q)?.verdict||(graded?'UNANSWERED':'NOT_SUBMITTED');
 const score=(q:Question)=>{const g=getGrade(q);return g?`${fmt(g.score)} / ${fmt(g.maxScore)}`:'—';};
 const out=[`# ${paper.title} · 完整做题报告`,'',`- 记录编号：${attempt.id}`,`- 提交方式：${attempt.mode==='partial'?'部分评测':'整卷提交'}`,`- 开始时间：${date(attempt.createdAt)}（北京时间）`,`- 提交时间：${attempt.submittedAt?date(attempt.submittedAt)+'（北京时间）':'未提交'}`,`- 导出时间：${date(exportedAt)}（北京时间）`,`- 批改状态：${attempt.status==='completed'?'已完成':attempt.status==='error'?'评测待重试，以下为暂计结果':attempt.status==='draft'?'草稿，未批改':'评测中，以下为暂计结果'}`,`- 总分：${graded?fmt(attempt.score)+' / '+fmt(attempt.maxScore)+' 分':'未批改'}`,`- 原卷总分：${fmt(attempt.paperMaxScore??paper.questions.reduce((s,q)=>s+q.points,0))} 分`, '', '> 成绩与测试点状态来自本次提交保存的批改结果。报告不包含隐藏测试输入、期望输出或评测服务凭据。题图使用网站的公开图片链接，需要联网查看。'];
 if(attempt.mode==='partial')out.push('> 本次未提交的题目只保留公开题干；未提交的程序空不显示参考答案、得分或测试点状态。');
 out.push('','## 成绩总览','','| 题号 | 题目 | 题型 | 结果 | 得分 / 本次满分 |','| --- | --- | --- | --- | --- |');
 for(const q of paper.questions)out.push(`| ${cell(q.number)} | ${cell(q.title)} | ${types[q.type]} | ${status(verdict(q))} | ${score(q)} |`);
 for(const q of paper.questions){
  const inScope=graded&&submitted(attempt,q),g=getGrade(q),a=inScope?attempt.answers[q.id]:undefined;
  out.push('',`## ${q.number} · ${q.title}`,'',`- 题型：${types[q.type]}`,`- 原题分值：${fmt(q.points)} 分`,`- 结果：${status(verdict(q))}`,`- 得分 / 本次满分：${score(q)}`,'','### 原题','',q.statement);
  if(q.source)out.push('',`来源：${q.source}`);
  if(q.publicNote)out.push('',q.publicNote);
  if(q.figures?.length)q.figures.forEach((url,i)=>out.push('',`![${q.number} 题图 ${i+1}](${new URL(url,origin).href})`));
  if(q.options?.length){out.push('','#### 选项','');for(const o of q.options)out.push(`- ${o.key}. ${o.text}`);}
  if(q.program)out.push('',`评测限制：${q.program.timeMs} ms / 测试点；${q.program.memoryMb} MB / 测试点。`);
  if(q.type==='blanks'&&(q.displayCode||q.program?.starter))out.push('','#### 原题代码骨架','',codeBlock(q.displayCode||q.program!.starter));
  if(q.type==='code'&&q.program?.driverCode)out.push('','#### 公开评测主程序与调用约定','',codeBlock(q.program.driverCode));
  if(!inScope){out.push('','### 我的作答','',attempt.mode==='partial'?'未参与本次提交；答案、解析及评测情况保持隐藏。':'未提交批改。');continue;}
  out.push('','### 我的作答','');
  if(q.type==='code'){
   const value=a&&typeof a==='object'&&!Array.isArray(a)?a:undefined;
   out.push(`语言：${value?.language==='cpp'?'C++17':'C11'}`,'',value?.code?codeBlock(value.code,value.language==='cpp'?'cpp':'c'):'未作答');
  }else if(q.type==='blanks'){
   const slots=allowedBlanks(attempt,q),own=Array.isArray(a)?a:[];
   for(let i=0;i<(q.program?.blanks||0);i++){
    out.push(`#### 空 ${i+1}`,'');
    if(!slots.includes(i)){out.push('未参与本次提交；参考填法与评测情况保持隐藏。','');continue;}
    out.push(own[i]?.trim()?codeBlock(own[i]):'未作答','');
    const b=g?.blankResults?.find(b=>b.blank===i);
    if(b)out.push(`本空结果：${status(b.verdict)}；得分 ${fmt(b.score)} / ${fmt(b.maxScore)} 分（所有测试点通过才得分）。`,'');
    else if(g?.cases?.some(c=>c.blank===i)){
     const group=g.cases.filter(c=>c.blank===i);out.push(`本空得分：${fmt(group.reduce((s,c)=>s+c.points,0))} / ${fmt(group.reduce((s,c)=>s+c.maxPoints,0))} 分（保留提交时的逐点评分规则）。`,'');
    }
    if(Array.isArray(g?.answer)&&g.answer[i])out.push('参考填法：','',codeBlock(g.answer[i]),'');
   }
  }else out.push(selection(q,a));
  if(q.type!=='blanks'&&g?.answer!==undefined){
   out.push('',q.type==='single'&&Array.isArray(g.answer)&&g.answer.length>1?'### 参考答案（以下任选其一均可）':'### 参考答案','',q.type==='code'?codeBlock(Array.isArray(g.answer)?g.answer.join('\n'):g.answer):selection(q,g.answer));
  }
  const cases=visibleCases(attempt,q,g);
  if(cases.length){
   out.push('','### 评测点通过情况','',`通过：${cases.filter(c=>c.verdict==='AC').length} / ${cases.length} 个独立测试点。`,'','| 空 | 测试点 | 状态 | 得分 / 测试点满分 | 用时（ms） | 内存（KB） |','| --- | --- | --- | --- | --- | --- |');
   for(const c of cases)out.push(`| ${q.type==='blanks'?c.blank+1:'—'} | ${c.index+1} | ${status(c.verdict)} | ${q.type==='blanks'&&g?.blankResults?'按空计分':`${fmt(c.points)} / ${fmt(c.maxPoints)}`} | ${c.timeMs==null?'—':fmt(c.timeMs)} | ${c.memoryKb==null?'—':fmt(c.memoryKb)} |`);
  }
  const incompleteBlank=q.type==='blanks'&&attempt.mode==='partial'&&allowedBlanks(attempt,q).length!==(q.program?.blanks||0);
  if(g?.explanation&&!incompleteBlank)out.push('','### 中文解析','',g.explanation);
  if(g?.auditNote&&!incompleteBlank)out.push('','### 题目核验说明','',g.auditNote);
 }
 if(graded&&attempt.mode!=='partial'&&attempt.sourceNotes?.length)out.push('','## 原卷核验与评分说明','',...attempt.sourceNotes.flatMap(s=>[s,'']));
 return out.join('\n').trimEnd()+'\n';
}
export function reportFilename(paper:Paper,attempt:Attempt){return `${paper.title.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'_').slice(0,90)}-做题报告-${attempt.id.slice(0,8)}.md`;}
