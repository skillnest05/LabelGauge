import { withServer } from '../../../../../server/server';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ teamApi }) => teamApi.changeRole(request, id));
}

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  return withServer(({ teamApi }) => teamApi.removeMember(request, id));
}
