import { withServer } from '../../../server/server';

export const GET = (request: Request) => withServer(({ api }) => api.listChecks(request));
export const POST = (request: Request) => withServer(({ api }) => api.saveCheck(request));
