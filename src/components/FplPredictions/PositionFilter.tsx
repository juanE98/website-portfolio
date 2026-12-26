'use client';

import { Position } from '@/types/fpl';
import styles from './FplPredictions.module.scss';

interface PositionFilterProps {
  position: Position;
  onChange: (pos: Position) => void;
}

const POSITIONS: [Position, string][] = [
  ['ALL', 'All'],
  ['GKP', 'Goalkeepers'],
  ['DEF', 'Defenders'],
  ['MID', 'Midfielders'],
  ['FWD', 'Forwards'],
];

export default function PositionFilter({
  position,
  onChange,
}: PositionFilterProps) {
  return (
    <div className={`${styles.filter} enter d3`} role="group" aria-label="Position">
      {POSITIONS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={position === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
