'use client';

import { useRouter } from 'next/navigation';
import { TeamForm } from './team-form';

/** The first step for someone without a team. */
export function StartTeam() {
  const router = useRouter();
  return <TeamForm onDone={() => router.refresh()} />;
}
