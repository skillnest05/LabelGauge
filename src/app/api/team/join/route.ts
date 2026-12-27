import { withServer } from '../../../../server/server';

export const POST = (request: Request) => withServer(({ teamApi }) => teamApi.joinTeam(request));
