'use client';

import NextLink, { useLinkStatus } from 'next/link';
import type { ComponentProps } from 'react';
import { useWaiting } from './waiting';

/** A link that shows at once that it was pressed, also when its page takes a while. */
export function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <Status />
    </NextLink>
  );
}

function Status() {
  useWaiting(useLinkStatus().pending);
  return null;
}
