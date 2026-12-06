import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {publicQuestion} from '../lib/server/public';
import {getTests,compileSource} from '../lib/server/tests';
import {objectiveGrade,plannedJobs,aggregate} from '../lib/server/judge';
import type {Paper} from '../lib/types';
const paper=JSON.parse(fs.readFileSync('demo-content/demo.json','utf8')) as Paper;
test('demo metadata cannot expose the synthetic server-side answers',()=>{
 for(const q of paper.questions){const out=publicQuestion(q);for(const key of ['answer','explanation','judge','sourceRef'])assert(!(key in out));}
});
test('synthetic objective grading uses the configured key',()=>{assert.equal(objectiveGrade(paper.questions[0],'T').score,1);assert.equal(objectiveGrade(paper.questions[0],'F').score,0);});
test('private grading input is supplied through an explicit adapter contract',()=>{const q=paper.questions[1];assert.equal(getTests(q).length,2);assert(compileSource(q,'int Add(int a,int b){return a+b;}',0).includes('return a+b'));});
test('case scoring preserves independent weighted results',()=>{const q=paper.questions[1],answers={[q.id]:{code:'int Add(int a,int b){return a+b;}',language:'c' as const}};const only={...paper,questions:[q]};const jobs=plannedJobs(only,answers);jobs[0].verdict='AC';jobs[1].verdict='WA';assert.equal(aggregate(only,answers,jobs)[0].score,1);});
