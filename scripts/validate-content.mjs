import fs from 'node:fs';
import assert from 'node:assert/strict';
const ids=new Set();let papers=0,questions=0;
for(const name of fs.readdirSync('content').filter(n=>n.endsWith('.json'))){const p=JSON.parse(fs.readFileSync('content/'+name,'utf8'));assert(p.id&&p.title&&Array.isArray(p.questions));papers++;
 for(const q of p.questions){assert(q.id&&!ids.has(q.id),'Duplicate question ID: '+q.id);ids.add(q.id);questions++;assert(q.statement&&q.explanation,'Missing statement/explanation: '+q.id);assert(['boolean','single','multiple','blanks','code'].includes(q.type));assert(q.points>=0);if(q.excluded)assert.equal(q.points,0);else assert(q.answer!==undefined);
  const markdown=[q.statement,...(q.options||[]).map(o=>o.text)].join('\n');
  const inlineFigures=[...markdown.matchAll(/!\[[^\]]*\]\((\/figures\/[^)]+)\)/g)].map(m=>m[1]);
  for(const f of [...(q.figures||[]),...inlineFigures])assert(f.startsWith('/figures/')&&fs.existsSync('public'+f),'Missing figure '+f);
  if(p.id.startsWith('archive-final-'))assert(!/Read the original question below|Read the four printed code groups/.test(q.statement),'Screenshot placeholder: '+q.id);
  if(['single','multiple'].includes(q.type)&&!q.excluded){
   const keys=q.options?.map(o=>o.key)||[];
   assert(keys.length>1&&new Set(keys).size===keys.length,'Invalid options: '+q.id);
   const answers=Array.isArray(q.answer)?q.answer:[q.answer];
   assert(answers.length&&answers.every(a=>keys.includes(a)),'Invalid answer key: '+q.id);
  }
  if(q.judge){assert(q.judge.template&&Array.isArray(q.judge.solutions));assert(q.judge.timeMs>0&&q.judge.memoryMb>0);if(q.type==='blanks')q.judge.solutions.forEach((s,i)=>{assert(typeof s==='string'&&s.trim());assert(q.judge.template.includes('{{BLANK_'+(i+1)+'}}'))});else assert(q.judge.template.includes('{{USER_CODE}}'));if(q.judge.kind==='custom')assert(q.judge.tests?.length&&q.judge.tests.every(t=>typeof t.input==='string'&&typeof t.output==='string'));
   const count=q.judge.tests?.length??({rotation:6,decode:10,lis:8,queens:8,partition:8}[q.judge.kind]);
   assert(count>1,'Need independent cases: '+q.id);
   if(q.type==='code'){
    const weights=q.judge.casePoints;assert(weights?.length===count&&weights.every(v=>Number.isFinite(v)&&v>0),'Invalid case weights '+q.id);
    assert(Math.abs(weights.reduce((a,b)=>a+b,0)-q.points)<.00001,'Case weights must sum to points '+q.id);
    assert(new Set(weights).size>1,'Code points must have unequal weights '+q.id);
    assert(q.judge.driverCode===q.judge.template,'Public driver must match actual driver '+q.id);
    assert(!q.judge.driverCode.includes(q.judge.solutions[0]),'Driver leaks reference program '+q.id);
   }else assert(Math.abs((q.judge.blankPoints||q.judge.solutions.map(()=>q.points/q.judge.solutions.length)).reduce((a,b)=>a+b,0)-q.points)<.00001);
}
 }
}
console.log(`Valid: ${papers} papers, ${questions} unique questions; statements, answer keys, figures and judge scaffolds checked.`);
