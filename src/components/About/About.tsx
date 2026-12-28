'use client';

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { INSIDE, useScrollVisibility } from '@/hooks/useScrollVisibility';
import { useTallScene } from '@/hooks/useTallScene';
import layout from '@/app/page.module.scss';
import { CLOSE, FIELD_STARTS, LANDINGS, LINES, VALUE_STARTS } from './response';
import styles from './About.module.scss';

// The same query as the held scene in the stylesheet.
const HELD = '(min-width: 1024px) and (min-height: 640px)';
// Where the stylesheet glides the section in instead of typing it.
const PHONE = '(max-width: 768px)';

const vars = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, +value.toFixed(2)])) as CSSProperties;

function Clause({ at, className = '', children }: { at: number; className?: string; children: ReactNode }) {
  return (
    <span className={`${styles.c} ${className}`} style={vars({ c: at })}>
      {children}
    </span>
  );
}

/** Words that answer a value of the object. */
function Answer({ to, children }: { to: number; children: ReactNode }) {
  return (
    <span className={styles.w} data-w={to} style={vars({ e: LANDINGS[to] })}>
      {children}
    </span>
  );
}

const punctuated = (text: string) =>
  text.split(/([[\]",]+)/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));

function Typed({ order, start, duration, hold, chars, lands, value, indented, children }: {
  /** Its place in the object, for the order lines arrive in on phones. */
  order: number;
  start: number;
  duration: number;
  hold: number;
  chars: number;
  lands?: number;
  /** Set on the line a hairline starts from. */
  value?: number;
  indented?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`${styles.ln} ${indented ? styles.in : ''}`}
      data-v={value}
      style={vars({ i: order, s: start, d: duration, h: hold, n: chars, ...(lands && { e: lands }) })}
    >
      <span className={styles.t}>{children}</span>
      <span className={styles.caret} />
    </span>
  );
}

interface Wire {
  lands: number;
  paths: { lead: string; under: string }[];
}

const px = (n: number) => Math.round(n) + 0.5;

// Hairlines: from the end of a value, through the gutter, along the gap under the line of text, to the words.
function measureWires(stage: HTMLElement): Wire[] {
  const o = stage.getBoundingClientRect();
  const column = stage.querySelector(`.${styles.column}`)!.getBoundingClientRect();
  const json = stage.querySelector(`.${styles.json}`)!.getBoundingClientRect();
  const middle = (json.right + column.left) / 2 - o.left;
  const wires = [...stage.querySelectorAll<HTMLElement>('[data-v]')].map((from, i) => {
    const value = Number(from.dataset.v);
    const a = from.getBoundingClientRect();
    const x0 = px(a.right - o.left + 12);
    const y0 = px(a.top + a.height / 2 - o.top);
    const paths = [...stage.querySelector(`[data-w="${value}"]`)!.getClientRects()].map((r) => {
      const y1 = px(r.bottom - o.top + 1);
      const dir = Math.sign(y1 - y0) || 1;
      const x = px(middle - dir * (((i + 1) % 3) - 1) * 8);
      const c = Math.min(6, Math.abs(y1 - y0) / 2);
      return {
        lead: `M${x0} ${y0}H${x - c}Q${x} ${y0} ${x} ${y0 + dir * c}V${y1 - dir * c}Q${x} ${y1} ${x + c} ${y1}H${r.left - o.left}`,
        under: `M${r.left - o.left} ${y1}H${r.right - o.left}`,
      };
    });
    return { lands: LANDINGS[value], paths };
  });
  return wires.reverse(); // earlier ones on top
}

export default function About() {
  const containerRef = useScrollVisibility();
  const sceneRef = useTallScene();
  const jsonRef = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<Wire[]>([]);

  useEffect(() => {
    const stage = sceneRef.current!;
    const held = window.matchMedia(HELD);
    let live = true;
    const wire = () => live && setWires(held.matches ? measureWires(stage) : []);
    document.fonts.ready.then(wire);
    const observer = new ResizeObserver(wire);
    observer.observe(stage);
    held.addEventListener('change', wire);
    return () => {
      live = false;
      observer.disconnect();
      held.removeEventListener('change', wire);
    };
  }, [sceneRef]);

  // Where the section does not hold, each part plays once when it arrives. The stylesheet decides whether
  // these classes do anything, so turning or resizing the screen hands over by itself.
  useEffect(() => {
    let typing = -1e6;
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target, time }) => {
          if (!isIntersecting) return;
          const part = target as HTMLElement;
          observer.unobserve(part);
          // Read on a phone: turning it must not cover the part and type it over.
          if (window.matchMedia(PHONE).matches) return part.classList.add(styles.read);
          if (part === jsonRef.current) typing = time;
          // A paragraph already in view waits for its own field to be typed.
          else {
            const due = typing + 550 + Number(part.style.getPropertyValue('--p')) * 28;
            part.style.setProperty('--late', `${Math.max(0, due - time)}ms`);
          }
          part.classList.add(styles.play);
        }),
      // On phones, where useScrollVisibility shows them, so that what is shown always counts as read.
      { rootMargin: `0px 0px ${window.matchMedia(PHONE).matches ? `-${INSIDE}px` : '-18%'} 0px` }
    );
    sceneRef.current!.querySelectorAll(`.${styles.part}`).forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, [sceneRef]);

  return (
    <section id="about" className={styles.about} ref={containerRef}>
      <div className={`${layout.section} ${styles.stage}`} ref={sceneRef}>
        <div className={styles.side}>
          <h2 className={`${layout.title} ${styles.title} unmask`}>
            <span>About</span>
          </h2>
          <div className={`${styles.json} ${styles.part} reveal`} aria-hidden="true" ref={jsonRef}>
            <div className={styles.req}>
              <span className={styles.get}>
                <i>GET</i> /about
              </span>
              <span className={styles.ok}>200 OK</span>
            </div>
            <div className={styles.obj}>
              <span className={`${styles.ln} ${styles.open}`} style={vars({ i: 0, n: 1 })}>
                <span className={styles.t}>
                  <i>{'{'}</i>
                </span>
              </span>
              {LINES.map((line, i) => (
                <Typed
                  key={line.start}
                  order={i + 1}
                  start={line.start}
                  duration={line.duration}
                  hold={(LINES[i + 1] ?? CLOSE).start - line.start}
                  chars={line.chars}
                  lands={LANDINGS[line.value]}
                  value={line.first ? line.value : undefined}
                  indented={!line.key}
                >
                  {line.key && (
                    <>
                      {'  '}
                      <i>&quot;</i>
                      <em>{line.key}</em>
                      <i>&quot;:</i>
                      {line.space}
                    </>
                  )}
                  <span className={styles.v}>{punctuated(line.text)}</span>
                </Typed>
              ))}
              <Typed {...CLOSE} order={LINES.length + 1}>
                <i>{'}'}</i>
              </Typed>
            </div>
          </div>
        </div>
        {/* role="text" is WebKit's own: VoiceOver on iPhone would otherwise stop at every span */}
        <div className={`${layout.column} ${styles.column}`}>
          <p className={`${styles.part} reveal`} role="text" style={vars({ p: FIELD_STARTS[0] })}>
            <Clause at={FIELD_STARTS[0]}>
              I&apos;m a <Answer to={0}>software engineer</Answer>
            </Clause>{' '}
            <Clause at={FIELD_STARTS[1]}>
              with <Answer to={1}>over 4 years</Answer> of experience.
            </Clause>{' '}
            <Clause at={FIELD_STARTS[2]}>
              I studied <Answer to={2}>Computer Science</Answer> at the University of Queensland
            </Clause>{' '}
            <Clause at={VALUE_STARTS[3]}>
              after a detour through <Answer to={3}>pharmacy</Answer>, which is probably why I still gravitate toward
              health-related work.
            </Clause>{' '}
            <Clause at={FIELD_STARTS[3]}>
              I picked up my <Answer to={4}>AWS Solutions Architect Associate</Answer> along the way.
            </Clause>
          </p>
          <p className={`${styles.part} reveal`} role="text" style={vars({ p: FIELD_STARTS[4] })}>
            <Clause at={FIELD_STARTS[4]}>
              I&apos;ve worked across <Answer to={5}>healthcare</Answer> and <Answer to={6}>government</Answer> sectors,
              optimising API integrations and automating manual workflows.
            </Clause>{' '}
            <Clause at={LANDINGS[6] + 1}>
              I enjoy taking something messy or painful and making it{' '}
              <Clause at={LANDINGS[6] + 1} className={styles.key}>
                quiet and reliable
              </Clause>
              .
            </Clause>
          </p>
          <p className={`${styles.part} reveal`} role="text" style={vars({ p: FIELD_STARTS[5] })}>
            <Clause at={FIELD_STARTS[5]}>
              Outside of work, you&apos;ll find me on the <Answer to={7}>padel courts</Answer>, tinkering with{' '}
              <Answer to={8}>side projects</Answer>, or diving into <Answer to={9}>football and health analytics</Answer>.
            </Clause>
          </p>
        </div>
        <svg className={styles.wires} aria-hidden="true">
          {wires.map(({ lands, paths }) => (
            <g key={lands} style={vars({ e: lands })}>
              {paths.map(({ lead, under }) => (
                <Fragment key={under}>
                  <path className={styles.lead} pathLength={1} d={lead} />
                  <path className={styles.under} pathLength={1} d={under} />
                </Fragment>
              ))}
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
