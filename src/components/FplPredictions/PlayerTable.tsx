'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { GLIDE_EASE, glides } from '@/lib/glide';
import { FplPlayer } from '@/types/fpl';
import styles from './FplPredictions.module.scss';

interface PlayerTableProps {
  players: FplPlayer[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  // The haul chance that fills a bar.
  scale: number;
}

type SortKey = 'player_name' | 'position' | 'predicted_points' | 'haul_probability';

const COLUMNS: { key: SortKey; label: React.ReactNode }[] = [
  { key: 'player_name', label: 'Player' },
  { key: 'position', label: 'Pos' },
  { key: 'predicted_points', label: 'Points' },
  {
    key: 'haul_probability',
    label: (
      <>
        Haul<span className={styles.wide}> chance</span>
      </>
    ),
  },
];

const FIVE = [0, 1, 2, 3, 4];

export default function PlayerTable({
  players,
  loading,
  error,
  onRetry,
  scale,
}: PlayerTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({
    key: 'haul_probability',
    asc: false,
  });
  const body = useRef<HTMLTableSectionElement>(null);
  // Where each player's row last was, for phones to move it from.
  const places = useRef(new Map<string, number>());

  const rows =
    loading || error
      ? []
      : [...players].sort((a, b) => {
          const x = a[sort.key];
          const y = b[sort.key];
          const order = typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string);
          return sort.asc ? order : -order;
        });
  // The name too: nothing checks that the data carries an id.
  const order = rows.map((player) => `${player.player_id} ${player.player_name}`).join('\n');

  // Only a new order moves anything, so a refresh that changes nothing is still.
  useLayoutEffect(() => {
    const all = Array.from(body.current?.rows ?? []);
    const ids = order ? order.split('\n') : [];
    const before = places.current;
    // Every place is read before anything starts, for one layout pass.
    const tops = ids.map((_, i) => all[i].offsetTop);
    places.current = new Map(ids.map((id, i) => [id, tops[i]]));
    if (!glides()) return;

    // Rows are keyed by place: what an element was doing belongs to another player now.
    const meterOf = (row: Element) => row.querySelector(`.${styles.meter}`);
    all.forEach((row) =>
      [row, meterOf(row)].forEach((el) => el?.getAnimations().forEach((a) => a.cancel()))
    );

    let fresh = 0;
    ids.forEach((id, i) => {
      const from = before.get(id);
      if (from === undefined) {
        const delay = fresh++ * 32;
        const timing = { easing: GLIDE_EASE, fill: 'backwards' as const };
        all[i].animate(
          [{ opacity: 0.15, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }],
          { ...timing, duration: 480, delay }
        );
        meterOf(all[i])?.animate(
          [{ transform: 'scaleX(0)' }, { transform: 'none' }],
          { ...timing, duration: 700, delay: delay + 80 }
        );
      } else if (from !== tops[i]) {
        all[i].animate(
          [
            { opacity: 0.15, transform: `translateY(${from - tops[i]}px)` },
            { opacity: 0.4, offset: 0.25 },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 520, easing: GLIDE_EASE }
        );
      }
    });
  }, [order]);

  if (!loading && error) {
    return (
      <div className={styles.state}>
        <p>{error}</p>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }

  if (!loading && players.length === 0) {
    return (
      <div className={styles.state}>
        <p>No data available</p>
      </div>
    );
  }

  // Names and positions start A to Z, numbers start highest first.
  const sortBy = (key: SortKey) =>
    setSort((current) => ({
      key,
      asc: current.key === key ? !current.asc : key === 'player_name' || key === 'position',
    }));

  return (
    <table className={styles.table} aria-busy={loading}>
      <thead>
        <tr>
          <th scope="col">
            <span className={styles.srOnly}>Rank</span>
          </th>
          {COLUMNS.map(({ key, label }) => {
            const active = sort.key === key;
            return (
              <th
                key={key}
                scope="col"
                aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}
              >
                <button type="button" onClick={() => sortBy(key)}>
                  {label}
                  <span className={styles.arrow} aria-hidden="true">
                    {active && (sort.asc ? '↑' : '↓')}
                  </span>
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody ref={body}>
        {loading
          ? FIVE.map((row) => (
              <tr key={row}>
                {FIVE.map((cell) => (
                  <td key={cell}>
                    <div className={styles.skeleton} />
                  </td>
                ))}
              </tr>
            ))
          : rows.map((player, index) => {
              const chance = player.chance_of_playing;
              return (
                // Keyed by place: rows hold no state, and the bars glide to their new widths on sort.
                <tr key={index}>
                  <td className={styles.rank}>{index + 1}</td>
                  <th scope="row">
                    {player.player_name}
                    {chance < 100 && (
                      <>
                        {' '}
                        <span className={styles.doubt}>
                          {chance <= 0 ? 'Out' : `${chance}% fit`}
                        </span>
                      </>
                    )}
                  </th>
                  <td className={styles.pos}>{player.position}</td>
                  <td className={styles.number}>{player.predicted_points.toFixed(1)}</td>
                  <td>
                    <div className={styles.haul}>
                      {/* Already a 0 to 100 percentage from the API. */}
                      <span className={styles.number}>{player.haul_probability.toFixed(1)}%</span>
                      <span className={styles.track} aria-hidden="true">
                        <span
                          className={styles.meter}
                          style={{ width: `${(player.haul_probability / scale) * 100}%` }}
                        />
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
      </tbody>
    </table>
  );
}
