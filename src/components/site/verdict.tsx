import type { Verdict as VerdictName } from '../../core/rules';
import { VERDICT_WORDS } from '../checker/wording';
import styles from './site.module.css';

/** A verdict as a word on its ink colour. */
export function Verdict({ verdict }: { verdict: VerdictName }) {
  return (
    <strong className={styles.verdict} data-tone={verdict}>
      {VERDICT_WORDS[verdict]}
    </strong>
  );
}
