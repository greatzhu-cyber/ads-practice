export type QuestionType = 'boolean' | 'single' | 'multiple' | 'blanks' | 'code';
export type Answer = string | string[] | { code: string; language: 'c' | 'cpp' };
export interface Option { key: string; text: string }
export interface JudgeSpec {
  kind: string; template: string; solutions: string[]; starter?: string;
  timeMs: number; memoryMb: number; blankPoints?: number[]; casePoints?: number[]; driverCode?: string;
  tests?: { input: string; output: string }[];
}
export interface Question {
  id: string; number: string; group?: string; type: QuestionType; points: number; title: string; statement: string;
  options?: Option[]; figures?: string[]; topics?: string[]; excluded?: boolean;
  answer?: string | string[]; explanation?: string; blankExplanations?: string[]; auditNote?: string;
  source?: string; sourceRef?: {file:string;number:string}; displayCode?: string; publicNote?: string; judge?: JudgeSpec;
  program?: { submissionMode?: 'function'|'program'; starter: string; timeMs: number; memoryMb: number; blanks: number; blankPoints: number[]; casePoints?: number[]; blankScoring?: 'all-or-nothing'; driverCode?: string; testCount: number };
}
export interface Paper { order?:number; label?:string; id: string; title: string; subtitle: string; sourceName: string; durationMinutes: number; sourceNotes?: string[]; questions: Question[] }
export interface PaperSummary { label?:string; id: string; title: string; subtitle: string; total: number; points: number; objective: number; programs: number; excluded: number; durationMinutes: number; topics: string[] }
export interface CaseResult { index: number; blank: number; verdict: string; points: number; maxPoints: number; timeMs: number | null; memoryKb: number | null; diagnostic?: string }
export interface BlankResult {blank:number;score:number;maxScore:number;verdict:string}
export interface Grade { questionId: string; score: number; maxScore: number; verdict: string; cases?: CaseResult[]; blankResults?: BlankResult[]; answer?: string | string[]; explanation?: string; auditNote?: string }
export type Scope = Record<string,number[] | null>;
export interface Attempt { judgeBackend?:string; partialReviews?:{answers:Record<string,Answer>;attemptId:string;status:string;error:string|null;results:Grade[]}[]; isSummary?:boolean; lockedQuestionIds?:string[]; mode?: 'full'|'partial'|'single'; parentDraftId?:string|null; scope?:Scope; paperMaxScore?:number; id: string; paperId: string; paperTitle?: string; status: string; answers: Record<string, Answer>; flags: string[]; results: Grade[]; createdAt: number; updatedAt: number; submittedAt: number | null; error: string | null; score: number; maxScore: number; sourceNotes?: string[] }

export interface Session {authenticated:boolean;displayName:string|null;initials:string;signInUrl:string;signOutUrl:string|null}
