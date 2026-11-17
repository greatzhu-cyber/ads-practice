import { getPaper } from '@/lib/server/catalog';
import { checkOrigin, failure, findAttempt, identity, json, latestSingle, publicAttempt, saveSingle } from '@/lib/server/store';

type Context = { params: Promise<{ id: string; questionId: string }> };

async function target(req: Request, { params }: Context) {
  const { id, questionId } = await params;
  const row = await findAttempt(id, identity(req));
  const paper = getPaper(row.paper_id)!;
  const question = paper.questions.find(q => q.id === questionId);
  if (row.mode !== 'full' || question?.type !== 'code' || question.excluded || !question.judge) {
    throw Object.assign(Error('仅函数编程题支持单题提交。'), { status: 404 });
  }
  return { row, paper, question };
}

export async function GET(req: Request, context: Context) {
  try {
    const { row, question } = await target(req, context);
    const previous = await latestSingle(row, question.id);
    return json(previous ? publicAttempt(previous) : null);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(req: Request, context: Context) {
  try {
    checkOrigin(req);
    const { row, paper, question } = await target(req, context);
    return json(publicAttempt(await saveSingle(row, paper, question, await req.json())));
  } catch (error) {
    return failure(error);
  }
}
