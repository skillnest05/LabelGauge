'use client';

import { Link } from './link';
import { useState, type ComponentProps } from 'react';

/**
 * A link for long lists of pages that the server makes, such as saved checks. It loads its page when
 * someone points at it. A plain link would ask the server for every page in the list.
 */
export function PageLink(props: Omit<ComponentProps<typeof Link>, 'prefetch'>) {
  const [isLikely, setIsLikely] = useState(false);
  const load = () => setIsLikely(true);
  return (
    <Link
      {...props}
      prefetch={isLikely ? null : false}
      onPointerEnter={load}
      onTouchStart={load}
      onFocus={load}
    />
  );
}
