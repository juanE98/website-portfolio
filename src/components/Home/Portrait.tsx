import Image from 'next/image';
import styles from './Portrait.module.scss';

/** The ring around the portrait: a soft glow, three dashed circles, and dots and ticks on the rim. */
function Ring() {
  const onRim = (index: number, count: number, radius: number, offset = 0) => {
    const angle = (index / count) * Math.PI * 2 + offset;
    return [200 + Math.cos(angle) * radius, 200 + Math.sin(angle) * radius].map((n) => n.toFixed(3));
  };

  return (
    <svg viewBox="0 0 400 400" className={styles.ring} aria-hidden="true">
      <defs>
        <radialGradient id="ringGlow">
          <stop offset="60%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.3" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="198" fill="url(#ringGlow)" />
      <g fill="none" stroke="currentColor" strokeWidth="0.5">
        {[197, 193, 189].map((r, i) => (
          <circle key={r} cx="200" cy="200" r={r} opacity={0.6 - i * 0.12} strokeDasharray={`${4 + i * 8} ${20 + i * 4}`} />
        ))}
        {Array.from({ length: 10 }, (_, i) => {
          const [x1, y1] = onRim(i, 10, 191, 0.2);
          const [x2, y2] = onRim(i, 10, 200, 0.2);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} opacity="0.6" />;
        })}
      </g>
      {Array.from({ length: 18 }, (_, i) => {
        const [cx, cy] = onRim(i, 18, 197);
        return <circle key={i} cx={cx} cy={cy} r="1.1" fill="currentColor" fillOpacity="0.85" />;
      })}
    </svg>
  );
}

export default function Portrait() {
  return (
    <div className={`${styles.badge} enter d2`}>
      <Ring />
      <div className={styles.disc} />
      <div className={styles.figure}>
        <Image
          src="/website-portfolio/assets/juan-cutout.webp"
          alt="Juan Espares, smiling, in a navy quarter-zip jumper"
          className={styles.portrait}
          width={557}
          height={1012}
          preload
        />
      </div>
    </div>
  );
}
