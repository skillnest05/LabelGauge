import { withServer } from '../../../../server/server';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ api }) => api.readCheck(request, id));
}

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ api }) => api.deleteCheck(request, id));
}
