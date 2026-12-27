import { withServer } from '../../../../../server/server';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ teamApi }) => teamApi.readReport(request, id));
}
