import type { Answer, Grade, Paper, Question, Scope } from '../types';
export function answeredScope(paper:Paper,answers:Record<string,Answer>,selected?:string[]):Scope{
 const scope:Scope={};
 for(const q of paper.questions){if(q.excluded||selected&&!selected.includes(q.id))continue;const a=answers[q.id];
  if(q.type==='blanks'&&Array.isArray(a)){const indices=a.map((v,i)=>v.trim()?i:-1).filter(i=>i>=0);if(indices.length)scope[q.id]=indices;}
  else if(q.type==='code'){if(a&&typeof a==='object'&&!Array.isArray(a)&&a.code.trim()&&a.code!==q.judge?.starter)scope[q.id]=null;}
  else if(typeof a==='string'&&a||Array.isArray(a)&&a.length)scope[q.id]=null;
 }
 return scope;
}
export function scopeScore(paper:Paper,scope:Scope){return paper.questions.reduce((sum,q)=>{if(!(q.id in scope))return sum;const indices=scope[q.id];return sum+(Array.isArray(indices)?indices.reduce((s,i)=>s+(q.judge?.blankPoints?.[i]??q.points/q.judge!.solutions.length),0):q.points)},0)}
function blankExplanation(q:Question,i:number){
 if(q.blankExplanations?.[i])return q.blankExplanations[i];
 const kind=q.judge?.kind,solution=q.judge?.solutions[i]||'';
 if(kind==='lis')return i===0?'固定右端点 i 后，只能从位置 0 到 i−1 寻找前驱，因此 j 依次枚举这些下标。':'当 nums[j] < nums[i] 时，nums[i] 可以接在以 j 结尾的子序列后面。用 dp[j]+1 更新 dp[i]，并保留当前最大值。';
 if(kind==='queens')return ['右上方向的行号递减、列号递增，边界为 i≥0 且 j<N。','放置当前行的皇后后，递归处理下一行；棋盘 board 作为同一个状态传入。','递归返回后，将本次放置的位置清零，恢复进入分支之前的棋盘状态。'][i]||'';
 if(kind==='partition')return i===0?'sum 表示分给一个孩子的总营养值，另一个孩子获得 total−sum，因此差值的绝对值为 |total−2·sum|。注意本空需要分号。':'进入“选择 a[p]”分支前给 sum 加上了 a[p]。回溯时先减去同一个值，再探索“不选择 a[p]”的分支。注意本空需要分号。';
 if(kind==='rotation')return solution.includes('maxh')?'旋转后的节点高度等于左右子树高度的最大值加一；应读取已经更新完成的子树高度。':'RR 失衡通过一次左旋修复。本空负责重新连接对应的子树指针，确保所有原节点仍在树中并保持二叉搜索树的次序。';
 return '本空通过替换到标准程序中，使用独立的输入输出测试进行验证。';
}
export function limitGrade(q:Question,g:Grade,scope:Scope|undefined):Grade{
 if(!scope||q.type!=='blanks')return g;const indices=scope[q.id];if(!Array.isArray(indices))return g;
 g.maxScore=indices.reduce((s,i)=>s+(q.judge?.blankPoints?.[i]??q.points/q.judge!.solutions.length),0);
 if(indices.length!==q.judge?.solutions.length){
  g.answer=(Array.isArray(q.answer)?q.answer:[]).map((a,i)=>indices.includes(i)?a:'');
  g.explanation=indices.map(i=>`**空 ${i+1}**\n\n${blankExplanation(q,i)}`).join('\n\n');
  delete g.auditNote;
 }
 return g;
}
export function selectedAnswers(answers:Record<string,Answer>,scope:Scope){return Object.fromEntries(Object.keys(scope).map(id=>[id,answers[id]]));}
