import { papers, summary } from '@/lib/server/catalog';
import { json } from '@/lib/server/store';
export async function GET(){return json(papers.map(summary));}
