import { withListings } from '../../../server/server';

export const POST = (request: Request) => withListings((readPage) => readPage(request));
