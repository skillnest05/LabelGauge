import { withServer } from '../../../../server/server';

export const POST = (request: Request) =>
  withServer(({ accountApi }) => accountApi.resetPassword(request));
