import { publishedPapers, summary } from '@/lib/server/catalog';
import { json } from '@/lib/server/store';
export async function GET(){return json(publishedPapers.map(summary));}
