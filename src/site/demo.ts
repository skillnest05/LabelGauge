import { checkLabel, type Finding } from '../core/rules';
import { EXAMPLE_PACKED_ON, exampleLabel } from './example-label';

/** The panel in the demo on the home page. It needs letters of 1.5 mm. */
export const DEMO_PANEL = {
  marking: 'printed',
  shape: 'box',
  heightMm: 120,
  widthMm: 80,
} as const;

/** What the checker says about an MRP with letters of this height. */
export function demoFinding(letterMm: number): Finding {
  const label = exampleLabel(
    {},
    { panel: DEMO_PANEL, letters: { state: 'measured', digitsMm: letterMm } },
  );
  const result = checkLabel(label, EXAMPLE_PACKED_ON);
  const finding =
    result.status === 'checked' &&
    result.findings.find(({ ruleId, field }) => ruleId === 'LG-12' && field === 'mrp');
  if (!finding) throw new Error('The demo label has no letter height result');
  return finding;
}
