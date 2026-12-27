import type { Metadata } from 'next';
import { Checker } from '../../components/checker/checker';

export const metadata: Metadata = {
  title: 'Check a label',
  description:
    'Add pack artwork as a PDF, photos of a pack or an online listing, and see which Indian label rules it breaks.',
  alternates: { canonical: '/check' },
};

export default function CheckPage() {
  return <Checker />;
}
