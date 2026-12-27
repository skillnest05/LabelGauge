import { withServer } from '../../../../server/server';

export const GET = (request: Request) =>
  withServer(({ teamApi }) => teamApi.exportInspections(request));
