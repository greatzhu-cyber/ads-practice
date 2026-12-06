import type {Question} from '../types';
export type TestCase={input:string;output:string};
export function getTests(q:Question):TestCase[]{
 if(q.judge?.tests?.length)return q.judge.tests;
 throw Error('This item has no privately configured grading fixtures.');
}
export function compileSource(q:Question,code:string,blank:number){
 if(!q.judge)throw Error('Missing judge configuration');
 let source=q.judge.template;
 if(q.type==='blanks')q.judge.solutions.forEach((answer,i)=>{source=source.replaceAll('{{BLANK_'+(i+1)+'}}',i===blank?code:answer);});
 else source=source.replaceAll('{{USER_CODE}}',code);
 return source;
}
