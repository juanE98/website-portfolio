'use client';

import { useState } from 'react';
import Link from 'next/link';
import styles from './Projects.module.scss';

const WEATHER_FILES: Record<string, string> = {
  'padelWeather.ts': `/** Back-to-back hours with the same verdict. */
export function windows(hours: WeatherHour[], play?: PlayHours): TimeWindow[] {
  const out: TimeWindow[] = [];
  for (const h of playableHours(hours, play)) {
    const start = minutesOf(h.start);
    const prev = out[out.length - 1];
    if (prev && prev.verdict === h.verdict && prev.to === start) {
      prev.to = minutesOf(h.end);
    } else {
      out.push({ verdict: h.verdict, from: start, to: minutesOf(h.end) });
    }
  }
  return out;
}
`,
  'hour.json': `{
  "start": "2026-12-23T07:00",
  "end": "2026-12-23T08:00",
  "verdict": "CAUTION",
  "confidence": 77,
  "reasons": ["RAIN_RISK", "DRIER_TREND", "WIND_OK", "COURT_DAMP"],
  "rainPct": 69,
  "rainMm": 0.1,
  "windKmh": 5,
  "gustKmh": 25,
  "tempC": 23,
  "feelsLikeC": 27
}
`,
  'README.md': `# court-weather

When to play padel at The Gap or Landers Pocket, Brisbane,
over the next 14 days. Java 25 on AWS Lambda, deployed with SAM.

## What it does
- Collects Open-Meteo forecasts, BOM observations and rain radar
- Scores every hour from 07:00 to 22:00 as PLAY, CAUTION or CANCEL
- Accounts for rain, wind, heat, and how wet the court still is
- Refreshes every 15 minutes and stores each day in DynamoDB

## Live frontend
The page at /padel turns those hours into play windows.
`,
};

const WEATHER_STACK = ['Java', 'AWS Lambda', 'API Gateway', 'DynamoDB', 'SAM', 'Open-Meteo'];
const HAALAND_STACK = ['Python', 'XGBoost', 'AWS Lambda', 'SageMaker', 'DynamoDB', 'SAM'];

function fileIconLabel(name: string): string {
  const ext = name.split('.').pop() ?? '';
  const map: Record<string, string> = {
    md: 'MD',
    json: '{ }',
    ts: 'TS',
  };
  return map[ext] ?? '·';
}

function languageFor(name: string): string {
  if (name.endsWith('.ts')) return 'TypeScript';
  if (name.endsWith('.json')) return 'JSON';
  return 'Markdown';
}

function LineNumbers({ count }: { count: number }) {
  return (
    <div className={styles.lineNumbers} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>{i + 1}</div>
      ))}
    </div>
  );
}

function StackChips({ stack }: { stack: string[] }) {
  return (
    <div className={styles.stackChips}>
      {stack.map((t) => (
        <span key={t} className={styles.chip}>
          {t}
        </span>
      ))}
    </div>
  );
}

function CourtWeather() {
  const [tab, setTab] = useState<string>(Object.keys(WEATHER_FILES)[0]);
  const [code, setCode] = useState<Record<string, string>>(WEATHER_FILES);
  const tabs = Object.keys(code);

  const update = (val: string) => {
    setCode((c) => ({ ...c, [tab]: val }));
  };

  const activeContent = code[tab] ?? '';
  const lineCount = activeContent.split('\n').length;

  return (
    <div className={styles.projectGrid}>
      <div className={styles.leftCol}>
        <div className={styles.featuredKicker}>Featured</div>
        <h3 className={styles.projectTitle}>Court Weather</h3>
        <p className={styles.projectBody}>
          Tells me when to play padel at two Brisbane courts over the next 14 days. A Java service
          on Lambda pulls in forecasts, station observations and rain radar every 15 minutes, then a
          rules engine marks each hour play, caution or cancel.
        </p>
        <StackChips stack={WEATHER_STACK} />
        <div className={styles.actions}>
          <Link href="/padel" className={styles.primaryBtn}>
            <span aria-hidden="true">↗</span>
            <span>see it live &middot; /PADEL</span>
          </Link>
        </div>
        <div className={styles.hint}>
          {'// '}Edit the code on the right &mdash; it&apos;s a real, focusable
          editor. Switch tabs above.
        </div>
      </div>

      <div className={styles.ide}>
        <div className={styles.titleBar}>
          <span className={`${styles.dot} ${styles.dotRed}`} />
          <span className={`${styles.dot} ${styles.dotAmber}`} />
          <span className={`${styles.dot} ${styles.dotGreen}`} />
          <span className={styles.titleCaption}>~/projects/court-weather</span>
        </div>
        <div className={styles.tabStrip} role="tablist">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`}
            >
              <span className={styles.fileIcon}>{fileIconLabel(t)}</span>
              <span>{t}</span>
            </button>
          ))}
        </div>
        <div className={styles.editor}>
          <LineNumbers count={lineCount} />
          <textarea
            value={activeContent}
            onChange={(e) => update(e.target.value)}
            spellCheck={false}
            className={styles.textarea}
            aria-label={`Editor for ${tab}`}
          />
        </div>
        <div className={styles.statusBar}>
          <span className={styles.statusEditable}>● editable</span>
          <span>UTF-8 &middot; LF &middot; {languageFor(tab)}</span>
        </div>
      </div>
    </div>
  );
}

function AutoHaaland() {
  return (
    <div className={styles.card}>
      <div className={styles.cardText}>
        <h3 className={styles.cardTitle}>Auto-Haaland</h3>
        <p className={styles.cardBody}>
          A Python-based Fantasy Premier League prediction system. XGBoost trained on SageMaker,
          with a Lambda pipeline turning fixtures and form into predictions.
        </p>
        <StackChips stack={HAALAND_STACK} />
      </div>
      <div className={styles.cardActions}>
        <Link href="/fpl" className={styles.secondaryBtn}>
          <span aria-hidden="true">↗</span>
          <span>see it live &middot; /FPL</span>
        </Link>
        <a
          href="https://github.com/juanE98/auto-haaland"
          target="_blank"
          rel="noopener noreferrer"
          className={styles.secondaryBtn}
        >
          <span aria-hidden="true">{'</>'}</span>
          <span>repo on github</span>
        </a>
      </div>
    </div>
  );
}

export default function Projects() {
  return (
    <div className={styles.container}>
      <div className={styles.sectionHeader}>
        <div className={styles.cmdLine}>
          <span className={styles.cmdPrompt}>$</span> systemctl status proj
        </div>
        <div className={styles.titleRow}>
          <span className={styles.indexNum}>04.</span>
          <h2 className={styles.sectionTitle}>Personal Projects</h2>
          <span className={styles.titleRule} aria-hidden="true" />
        </div>
      </div>
      <CourtWeather />
      <AutoHaaland />
    </div>
  );
}
