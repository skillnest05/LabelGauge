'use client';

import { useState } from 'react';
import type { KnownUnit } from '../../core/rules';
import { unitPriceFor } from '../../site/unit-price';
import { SelectField, TextField } from '../checker/form-parts';
import styles from './site.module.css';

const UNITS = [
  ['g', 'g'],
  ['kg', 'kg'],
  ['ml', 'ml'],
  ['L', 'litres'],
  ['cm', 'cm'],
  ['m', 'metres'],
  ['piece', 'pieces'],
] as const satisfies readonly (readonly [KnownUnit, string])[];

export function UnitPriceTool() {
  const [price, setPrice] = useState('125');
  const [amount, setAmount] = useState('500');
  const [unit, setUnit] = useState<KnownUnit>('g');
  const answer = unitPriceFor(price, amount, unit);

  return (
    <div className={`glass ${styles.tool}`}>
      <div className="stack">
        <TextField label="MRP in rupees" value={price} numeric onChange={setPrice} />
        <TextField label="Net quantity" value={amount} numeric onChange={setAmount} />
        <SelectField
          label="Unit"
          value={unit}
          options={UNITS}
          onChange={(value) => setUnit(value as KnownUnit)}
        />
      </div>
      <div className={styles.result} role="status">
        {!answer ? (
          <p>Enter an MRP such as 125.50 and a net quantity such as 500, both above zero.</p>
        ) : !answer.isNeeded ? (
          <p>No unit price is needed, because it would equal the MRP.</p>
        ) : (
          <>
            <p>Print this unit price</p>
            <strong>{answer.prices.join(' or ')}</strong>
            {answer.prices.length > 1 && (
              <p>
                The rule covers less than and more than this quantity, but not exactly this
                quantity. Choose one and check it with your adviser.
              </p>
            )}
          </>
        )}
        {answer?.writeAs && <p>On the pack, write the net quantity as {answer.writeAs}.</p>}
      </div>
    </div>
  );
}
