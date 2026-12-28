'use client';

import { useState } from 'react';
import { Position } from '@/types/fpl';
import { useFplPredictions } from '@/hooks/useFplPredictions';
import { useLatestGameweek } from '@/hooks/useLatestGameweek';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import PositionFilter from './PositionFilter';
import PlayerTable from './PlayerTable';
import styles from './FplPredictions.module.scss';

function getCurrentSeason(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const startYear = month >= 7 ? year : year - 1; // FPL season starts in August
  return `${startYear}/${(startYear + 1).toString().slice(-2)}`;
}

export default function FplPredictions() {
  const [position, setPosition] = useState<Position>('ALL');
  const { latestGameweek } = useLatestGameweek();
  const containerRef = useScrollVisibility();

  const { players, gameweek, loading, error, refetch } = useFplPredictions(
    latestGameweek,
    position
  );

  // Bars are measured against the best haul chance of any position, so a keeper's stays short.
  const { players: everyone } = useFplPredictions(latestGameweek, 'ALL');
  const scale = Math.max(1, ...[...everyone, ...players].map((p) => p.haul_probability));

  return (
    <div ref={containerRef} className={styles.container}>
      <section className={styles.hero}>
        <h1 className={`${styles.title} enter`}>FPL Predictions</h1>
        <p className={`${styles.lede} enter d1`}>
          Top predicted players for the upcoming round, scored by{' '}
          <a
            href="https://github.com/juanE98/auto-haaland"
            target="_blank"
            rel="noopener noreferrer"
          >
            auto-haaland
          </a>
          . It ranks players on fixtures, form and xG before each gameweek.
        </p>
        <p className={`${styles.gameweek} enter d2`}>
          Gameweek {gameweek ?? latestGameweek ?? '—'}, {getCurrentSeason()}
        </p>
      </section>

      <section className={styles.players} aria-label="Predicted players">
        <PositionFilter position={position} onChange={setPosition} />
        {/* The entrance sits on a wrapper so it does not replay when the data arrives. */}
        <div className={`${styles.list} enter d3`}>
          <PlayerTable
            players={players}
            loading={loading}
            error={error}
            onRetry={refetch}
            scale={scale}
          />
        </div>
      </section>

      <footer className={styles.footer}>
        <p className="reveal">Model output for entertainment. Not financial advice for your wildcard.</p>
      </footer>
    </div>
  );
}
