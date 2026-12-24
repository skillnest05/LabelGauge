import type { Metadata } from 'next';
import { Checker } from '../../components/checker/checker';

export const metadata: Metadata = {
  title: 'Check a label',
  description: 'Add your pack artwork as a PDF and see which label rules it breaks.',
  alternates: { canonical: '/check' },
};

export default function CheckPage() {
  return <Checker />;
}
