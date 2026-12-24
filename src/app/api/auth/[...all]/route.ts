import { withServer } from '../../../../server/server';

const handle = (request: Request) => withServer(({ auth }) => auth.handler(request));

export { handle as GET, handle as POST };
