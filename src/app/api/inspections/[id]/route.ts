import { withServer } from '../../../../server/server';

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ teamApi }) => teamApi.deleteInspection(request, id));
}
