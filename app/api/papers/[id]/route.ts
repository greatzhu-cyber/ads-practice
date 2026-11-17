import { getPaper, isPublishedPaper, publicPaper } from '@/lib/server/catalog';
import { failure, findAttempt, identity, json } from '@/lib/server/store';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const paper = getPaper(id);
  if (!paper) return json({ error: '题集不存在。' }, 404);
  if (isPublishedPaper(id)) return json(publicPaper(paper));

  const attemptId = new URL(req.url).searchParams.get('attempt');
  if (!attemptId) return json({ error: '该题集已撤下。' }, 404);
  try {
    const attempt = await findAttempt(attemptId, identity(req));
    if (attempt.paper_id !== id) return json({ error: '题集不存在。' }, 404);
    return json(publicPaper(paper));
  } catch (error) {
    return failure(error);
  }
}
