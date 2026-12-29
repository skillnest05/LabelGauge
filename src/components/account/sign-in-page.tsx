'use client';

import { useWaitingRouter } from '../waiting';
import { SignInForm } from './sign-in-form';

export function SignInPage({ next }: { next: string }) {
  const router = useWaitingRouter();
  return (
    <div className="glass sign-in">
      <SignInForm
        onDone={() => {
          router.replace(next);
          router.refresh();
        }}
      />
    </div>
  );
}
