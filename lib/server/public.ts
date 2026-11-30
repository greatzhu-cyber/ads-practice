import type { Question } from '../types';
import { getTests } from './tests';
export function publicQuestion(q:Question):Question {
 const {id,number,group,type,points,title,statement,options,figures,topics,excluded,displayCode,source}=q;
 // Allowlist: answer keys, reference programs, tests and explanations NEVER cross this boundary.
 return {id,number,group,type,points,title,statement,options,figures,topics,excluded,displayCode,source,
 publicNote:excluded?(q.publicNote||'原卷资料不完整或命题条件存在缺失，本题保留供阅读，不计入总分。'):q.auditNote?'本题的原卷笔误或约定已核对。核验说明在交卷后显示。':undefined,
 program:q.judge?{submissionMode:q.judge.template.trim()==='{{USER_CODE}}'?'program':'function',starter:q.judge.starter||'',driverCode:q.type==='code'?q.judge.driverCode:undefined,casePoints:q.type==='code'?q.judge.casePoints:undefined,blankScoring:q.type==='blanks'?'all-or-nothing':undefined,timeMs:q.judge.timeMs,memoryMb:q.judge.memoryMb,blanks:q.type==='blanks'?q.judge.solutions.length:0,blankPoints:q.judge.blankPoints||q.judge.solutions.map(()=>q.points/q.judge!.solutions.length),testCount:getTests(q).length}:undefined};
}
