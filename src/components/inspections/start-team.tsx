'use client';

import { useWaitingRouter } from '../waiting';
import { TeamForm } from './team-form';

/** The first step for someone without a team. */
export function StartTeam() {
  const router = useWaitingRouter();
  return <TeamForm onDone={() => router.refresh()} />;
}
