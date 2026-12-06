import type {Paper,PaperSummary} from '../types';
import {publicQuestion} from './public';
export {publicQuestion} from './public';
const privateModules=import.meta.glob('../../content/*.json',{eager:true,import:'default'}) as Record<string,Paper>;
const demoModules=import.meta.glob('../../demo-content/*.json',{eager:true,import:'default'}) as Record<string,Paper>;
const modules=Object.keys(privateModules).length?privateModules:demoModules;
export const papers=Object.values(modules).sort((a,b)=>(a.order??0)-(b.order??0)||a.id.localeCompare(b.id));
export const publishedPapers=papers;
export function isPublishedPaper(id:string){return publishedPapers.some(p=>p.id===id);}
export function getPaper(id:string){return papers.find(p=>p.id===id);}
export function summary(p:Paper):PaperSummary{return {id:p.id,label:p.label||'Practice',title:p.title,subtitle:p.subtitle,total:p.questions.length,points:p.questions.reduce((s,q)=>s+q.points,0),objective:p.questions.filter(q=>!q.judge).length,programs:p.questions.filter(q=>q.judge).length,excluded:p.questions.filter(q=>q.excluded).length,durationMinutes:p.durationMinutes,topics:[...new Set(p.questions.flatMap(q=>q.topics||[]))].slice(0,5)};}
export function publicPaper(p:Paper){return {id:p.id,label:p.label||'Practice',title:p.title,subtitle:p.subtitle,sourceName:p.sourceName,durationMinutes:p.durationMinutes,questions:p.questions.map(publicQuestion)};}
