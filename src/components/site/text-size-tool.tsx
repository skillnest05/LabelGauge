'use client';

import { useState } from 'react';
import type { Panel } from '../../core/rules';
import { textSizeFor } from '../../site/text-size';
import { Choices, TextField } from '../checker/form-parts';
import styles from './site.module.css';

function readMm(text: string): number | undefined {
  const value = /^\d{1,4}(\.\d{1,2})?$/.test(text.trim()) ? Number(text) : 0;
  return value > 0 ? value : undefined;
}

export function TextSizeTool() {
  const [shape, setShape] = useState('box');
  const [marking, setMarking] = useState('printed');
  const [height, setHeight] = useState('120');
  const [across, setAcross] = useState('80');
  const [heightMm, acrossMm] = [readMm(height), readMm(across)];
  const kind = marking as Panel['marking'];
  const size =
    heightMm && acrossMm
      ? textSizeFor(
          shape === 'box'
            ? { marking: kind, shape: 'box', heightMm, widthMm: acrossMm }
            : { marking: kind, shape: 'cylinder', heightMm, circumferenceMm: acrossMm },
        )
      : undefined;

  return (
    <div className="stack">
      <div className={`glass ${styles.tool}`}>
        <div className="stack">
          <Choices
            legend="Shape of the pack"
            value={shape}
            options={[
              ['box', 'Box or pouch'],
              ['cylinder', 'Can, jar or bottle'],
            ]}
            onChange={setShape}
          />
          <Choices
            legend="How the letters are made"
            value={marking}
            options={[
              ['printed', 'Printed'],
              ['moulded', 'Moulded into the pack'],
            ]}
            onChange={setMarking}
          />
          <div className="grid-2">
            <TextField
              label={shape === 'box' ? 'Height of the main side in mm' : 'Height in mm'}
              value={height}
              numeric
              onChange={setHeight}
            />
            <TextField
              label={shape === 'box' ? 'Width of the main side in mm' : 'Distance around it in mm'}
              value={across}
              numeric
              onChange={setAcross}
            />
          </div>
        </div>
        <div className={styles.result} role="status">
          {size ? (
            <>
              <p>Letters and digits must be at least</p>
              <strong>{size.minimumMm} mm tall</strong>
              <p>
                The main panel is {Number(size.areaCm2.toFixed(1))} cm². Keep {size.minimumMm} mm
                clear above and below the net quantity and {size.minimumMm * 2} mm on each side, or
                more if its digits are taller.
              </p>
            </>
          ) : (
            <p>Enter both sizes in mm, such as 120 and 80.</p>
          )}
        </div>
      </div>
      {size && (
        <div className={styles.scroll} role="region" aria-label="Font sizes" tabIndex={0}>
          <table className={styles.table}>
            <caption className="visually-hidden">Smallest font size for this panel</caption>
            <thead>
              <tr>
                <th scope="col">Font</th>
                <th scope="col">Digits and capitals</th>
                <th scope="col">Small letters too</th>
              </tr>
            </thead>
            <tbody>
              {size.fonts.map(({ name, points, pointsForSmall }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{points.toFixed(1)} pt</td>
                  <td>{pointsForSmall.toFixed(1)} pt</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
