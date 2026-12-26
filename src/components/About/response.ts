// The object typed out beside the About text, and when each part of it happens.
// Times are percent of the hold on desktop, and the same numbers times 28ms where it plays once.
const RATE = 0.18; // per character
const GAP = 5.4; // between fields
const VALUE_COLUMN = 16;

// Each string is a line, and a new value unless `~` says it carries on the one above.
const FIELDS: [string, string[]][] = [
  ['role', ['"software engineer",']],
  ['experience', ['"4+ years",']],
  ['studied', ['["Computer Science",', ' "pharmacy"],']],
  ['certified', ['"AWS Solutions', '~Architect Associate",']],
  ['sectors', ['["healthcare",', ' "government"],']],
  ['off_duty', ['["padel",', ' "side projects",', ' "football and health', '~ analytics"]']],
];

export interface Line {
  /** Only on the first line of a field, with the spaces that follow its colon. */
  key?: string;
  space: string;
  text: string;
  start: number;
  duration: number;
  chars: number;
  /** Which value it belongs to, and whether it is that value's first line. */
  value: number;
  first: boolean;
}

export const LINES: Line[] = [];
export const FIELD_STARTS: number[] = [];
export const VALUE_STARTS: number[] = [];
/** When each value has been typed to its end, which is when the text answers it. */
export const LANDINGS: number[] = [];

let time = 2.6;
for (const [key, values] of FIELDS) {
  FIELD_STARTS.push(time);
  values.forEach((raw, i) => {
    const first = !raw.startsWith('~');
    const text = first ? raw : raw.slice(1).replace(/^(?! )/, ' ');
    const head = i === 0 ? `  "${key}":`.padEnd(VALUE_COLUMN) : '';
    const chars = head.length + text.length;
    const start = time;
    time += chars * RATE;
    if (first) {
      VALUE_STARTS.push(start);
      LANDINGS.push(time);
    } else {
      LANDINGS[LANDINGS.length - 1] = time;
    }
    LINES.push({
      key: head ? key : undefined,
      space: head.slice(key.length + 5),
      text,
      start,
      duration: time - start,
      chars,
      value: LANDINGS.length - 1,
      first,
    });
  });
  time += GAP;
}

/** The closing brace. */
export const CLOSE = { start: time - GAP + 1.5, duration: 0.4, chars: 1, hold: 7 };
