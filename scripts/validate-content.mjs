import fs from 'node:fs';
import assert from 'node:assert/strict';
const directory=fs.existsSync('content')&&fs.readdirSync('content').some(p=>p.endsWith('.json'))?'content':'demo-content';
const ids=new Set();let papers=0,questions=0;
for(const file of fs.readdirSync(directory).filter(p=>p.endsWith('.json'))){
 const paper=JSON.parse(fs.readFileSync(directory+'/'+file,'utf8'));assert(paper.id&&paper.title&&Array.isArray(paper.questions));papers++;
 for(const q of paper.questions){assert(q.id&&!ids.has(q.id));ids.add(q.id);questions++;assert(q.statement&&q.explanation);assert(Number.isFinite(q.points)&&q.points>=0);
  if(q.judge){assert(q.judge.template&&q.judge.timeMs>0&&q.judge.memoryMb>0);assert(q.judge.tests?.length);assert(q.judge.tests.every(t=>typeof t.input==='string'&&typeof t.output==='string'));}
 }
}
console.log(`Validated ${papers} catalog(s), ${questions} item(s).`);
