'use client';

import { useFormStatus } from 'react-dom';
import { useWaiting } from './waiting';

/** Goes inside a search form, and shows at once that it was sent. */
export function FormStatus() {
  useWaiting(useFormStatus().pending);
  return null;
}
