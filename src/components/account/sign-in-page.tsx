'use client';

import { useRouter } from 'next/navigation';
import { SignInForm } from './sign-in-form';

export function SignInPage() {
  const router = useRouter();
  return (
    <div className="glass sign-in">
      <SignInForm
        onDone={() => {
          router.replace('/saved');
          router.refresh();
        }}
      />
    </div>
  );
}
