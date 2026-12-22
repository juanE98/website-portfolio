import type {
  CourtLocation,
  CourtState,
  DayOutlook,
  DayQuality,
  GlassState,
  Outlook,
  OutlookDaySummary,
  Verdict,
  WeatherHour,
  WeatherSource,
} from '@/types/padelWeather';

/** Used until the API sends its own `playHours`. */
export const DEFAULT_PLAY_HOURS = { start: 7 * 60, end: 22 * 60 };
const HOUR = 60;

const VERDICTS: Verdict[] = ['PLAY', 'CAUTION', 'CANCEL'];
const QUALITIES: DayQuality[] = ['GOOD', 'MIXED', 'POOR'];
const GLASS_STATES: GlassState[] = ['DRY', 'MOIST', 'WET'];
const COURT_STATES: CourtState[] = ['DRY', 'DAMP', 'WET'];

// ---------------------------------------------------------------------------
// API base URL
// ---------------------------------------------------------------------------

/**
 * The weather API base URL from the build-time env var, without a trailing slash, or null when it
 * is unset or not a plain https URL. Outside production builds, http on this machine is also accepted.
 * The layout adds its origin to CSP connect-src, so both read it here.
 */
export function weatherApiBase(raw = process.env.NEXT_PUBLIC_WEATHER_API_URL): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const localHttp =
      process.env.NODE_ENV !== 'production' && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !localHttp) || url.search || url.hash || url.username || url.password) return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function weatherApiOrigin(raw?: string): string | null {
  const base = weatherApiBase(raw);
  return base ? new URL(base).origin : null;
}

// ---------------------------------------------------------------------------
// Response parsing (trust boundary: the API is a separate service)
// ---------------------------------------------------------------------------

export class OutlookError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'OutlookError';
  }
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isDate = (v: unknown): v is string => isString(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isDateTime = (v: unknown): v is string => isString(v) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v);
const isClock = (v: unknown): v is string => isString(v) && /^\d{2}:\d{2}$/.test(v);
const isPercent = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
const isVerdict = (v: unknown): v is Verdict => VERDICTS.includes(v as Verdict);
const isGlassState = (v: unknown): v is GlassState => GLASS_STATES.includes(v as GlassState);
const isCourtState = (v: unknown): v is CourtState => COURT_STATES.includes(v as CourtState);
const isLocationId = (v: unknown): v is string => isString(v) && /^[a-z0-9-]{1,40}$/.test(v);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown): string | null => (isString(v) && v.trim() ? v : null);

function bad(what: string): never {
  throw new OutlookError(`Unexpected weather data (${what})`);
}

function parseLocation(v: unknown, where: string): CourtLocation {
  if (!isObject(v) || !isLocationId(v.id) || !isString(v.name)) bad(where);
  return { id: v.id, name: v.name };
}

function parseCounts(v: unknown, where: string): Record<Verdict, number> {
  if (!isObject(v)) bad(where);
  const counts = {} as Record<Verdict, number>;
  for (const verdict of VERDICTS) {
    const n = v[verdict];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) bad(where);
    counts[verdict] = n;
  }
  return counts;
}

function parseSources(v: unknown): WeatherSource[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((s) => {
    if (!isObject(s) || !isString(s.name)) return [];
    return [
      {
        name: s.name,
        url: isString(s.url) && s.url.startsWith('https://') ? s.url : null,
        attribution: text(s.attribution),
        licence: text(s.licence),
        notice: text(s.notice),
      },
    ];
  });
}

const minutesOfClock = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function parseOutlook(v: unknown): Outlook {
  if (!isObject(v) || !Array.isArray(v.days) || !isString(v.updatedAt)) bad('outlook');
  const location = parseLocation(v.location, 'location');
  const locations = Array.isArray(v.locations) ? v.locations.map((l, i) => parseLocation(l, `locations ${i}`)) : [];
  const days: OutlookDaySummary[] = v.days.map((d, i) => {
    if (!isObject(d) || !isDate(d.date) || typeof d.pending !== 'boolean') bad(`day ${i}`);
    if (d.quality != null && !QUALITIES.includes(d.quality as DayQuality)) bad(`day ${i}`);
    if (d.confidence != null && !isPercent(d.confidence)) bad(`day ${i}`);
    return {
      date: d.date,
      pending: d.pending,
      quality: (d.quality as DayQuality | null | undefined) ?? null,
      counts: parseCounts(d.counts, `day ${i}`),
      confidence: (d.confidence as number | null | undefined) ?? null,
    };
  });
  if (days.length === 0) bad('no days');

  let playHours = DEFAULT_PLAY_HOURS;
  if (isObject(v.playHours) && isClock(v.playHours.start) && isClock(v.playHours.end)) {
    const start = minutesOfClock(v.playHours.start);
    const end = minutesOfClock(v.playHours.end);
    if (start < end && end <= 24 * 60) playHours = { start, end };
  }

  return {
    updatedAt: v.updatedAt,
    location,
    // The current court is always listed, even if the API's list is missing.
    locations: locations.some((l) => l.id === location.id) ? locations : [location, ...locations],
    playHours,
    days,
    sources: parseSources(v.sources),
  };
}

function parseHour(v: unknown, where: string): WeatherHour {
  if (!isObject(v)) bad(where);
  const { start, end, verdict, confidence } = v;
  if (!isDateTime(start) || !isDateTime(end) || !(end > start) || !isVerdict(verdict) || !isPercent(confidence)) {
    bad(where);
  }
  return {
    start,
    end,
    verdict,
    confidence,
    reasons: Array.isArray(v.reasons) ? v.reasons.filter(isString) : [],
    rainPct: finite(v.rainPct),
    rainMm: finite(v.rainMm),
    windKmh: finite(v.windKmh),
    gustKmh: finite(v.gustKmh),
    tempC: finite(v.tempC),
    feelsLikeC: finite(v.feelsLikeC),
    humidityPct: isPercent(v.humidityPct) && Number.isInteger(v.humidityPct) ? v.humidityPct : null,
    glass: isGlassState(v.glass) ? v.glass : null,
    court: isCourtState(v.court) ? v.court : null,
    courtDryFrom: isClock(v.courtDryFrom) ? v.courtDryFrom : null,
  };
}

export function parseDayOutlook(v: unknown): DayOutlook {
  if (!isObject(v) || !isDate(v.date) || typeof v.pending !== 'boolean' || !Array.isArray(v.hours)) bad('day');
  if (v.confidence != null && !isPercent(v.confidence)) bad('day');
  return {
    locationId: isObject(v.location) && isLocationId(v.location.id) ? v.location.id : '',
    date: v.date,
    pending: v.pending,
    confidence: (v.confidence as number | null | undefined) ?? null,
    hours: v.hours.map((h, i) => parseHour(h, `hour ${i}`)),
  };
}

export async function fetchOutlookJson<T>(url: string, parse: (v: unknown) => T): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new OutlookError(
      response.status === 503 ? 'The outlook is not ready yet' : `Weather service error (${response.status})`,
      response.status,
    );
  }
  return parse(await response.json());
}

// ---------------------------------------------------------------------------
// Times and dates (Brisbane local strings; no time zone maths needed)
// ---------------------------------------------------------------------------

/** Minutes after midnight of a `yyyy-MM-ddTHH:mm` value. */
export const minutesOf = (t: string): number => minutesOfClock(t.slice(11, 16));

export const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** `2026-12-17` → `Thu 17 Dec` */
export function dayLabel(date: string): string {
  const d = utc(date);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Spoken form for screen readers, e.g. `Thursday 17 December`. */
export function longDayLabel(date: string): string {
  const d = utc(date);
  return `${WEEKDAYS_LONG[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}`;
}

export function relativeDay(index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  return `In ${index} days`;
}

export interface CalendarCell {
  date: string;
  day: number;
  inRange: boolean;
}

/** Monday-first weeks covering every date in `dates` (consecutive, ascending). */
export function calendarWeeks(dates: string[]): CalendarCell[][] {
  if (dates.length === 0) return [];
  const inRange = new Set(dates);
  const first = dates[0];
  const last = dates[dates.length - 1];
  const mondayOffset = (utc(first).getUTCDay() + 6) % 7;
  const sundayOffset = (7 - utc(last).getUTCDay()) % 7;
  const weeks: CalendarCell[][] = [];
  for (let date = addDays(first, -mondayOffset), end = addDays(last, sundayOffset); date <= end; date = addDays(date, 1)) {
    if (weeks.length === 0 || weeks[weeks.length - 1].length === 7) weeks.push([]);
    weeks[weeks.length - 1].push({ date, day: utc(date).getUTCDate(), inRange: inRange.has(date) });
  }
  return weeks;
}

/** `December 2026`, or `Dec 2026 – Jan 2027` when the range crosses a month. */
export function monthLabel(dates: string[]): string {
  if (dates.length === 0) return '';
  const a = utc(dates[0]);
  const b = utc(dates[dates.length - 1]);
  if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
    return `${MONTHS_LONG[a.getUTCMonth()]} ${a.getUTCFullYear()}`;
  }
  return `${MONTHS[a.getUTCMonth()]} ${a.getUTCFullYear()} – ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------
// Day planning
// ---------------------------------------------------------------------------

type PlayHours = Outlook['playHours'];

/** Hours inside the play window, ordered by start. */
export const playableHours = (hours: WeatherHour[], play: PlayHours = DEFAULT_PLAY_HOURS): WeatherHour[] =>
  hours
    .filter((h) => minutesOf(h.start) >= play.start && minutesOf(h.end) <= play.end)
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start));

export type Look = Verdict | 'HOT';

/** How an hour is shown, and the only place that decides HOT: heat outranks a caution, never a cancel. */
export const lookOf = (hour: WeatherHour): Look =>
  hour.verdict !== 'CANCEL' && hour.reasons.includes('COMFORT_HOT') ? 'HOT' : hour.verdict;

export const lookLabel = (look: Look): string => (look === 'HOT' ? 'HOT · PLAYABLE' : look);

export interface TimelineSlot {
  start: number;
  verdict: Verdict | null;
  look: Look | null;
  /** Today only: the hour has started, so the API no longer returns it. */
  past: boolean;
}

/** One slot per hour of the play window. */
export function timeline(hours: WeatherHour[], isToday: boolean, play: PlayHours = DEFAULT_PLAY_HOURS): TimelineSlot[] {
  const byStart = new Map(playableHours(hours, play).map((h) => [minutesOf(h.start), h]));
  const firstReturned = byStart.size ? Math.min(...byStart.keys()) : Infinity;
  const slots: TimelineSlot[] = [];
  for (let start = play.start; start + HOUR <= play.end; start += HOUR) {
    const hour = byStart.get(start);
    slots.push({
      start,
      verdict: hour?.verdict ?? null,
      look: hour ? lookOf(hour) : null,
      past: isToday && !hour && start < firstReturned,
    });
  }
  return slots;
}

export interface TimeWindow {
  verdict: Verdict;
  /** Minutes after midnight. */
  from: number;
  to: number;
}

/** Back-to-back hours with the same verdict; a hot hour counts as PLAY. */
export function windows(hours: WeatherHour[], play?: PlayHours): TimeWindow[] {
  const out: TimeWindow[] = [];
  for (const h of playableHours(hours, play)) {
    const start = minutesOf(h.start);
    const verdict = lookOf(h) === 'HOT' ? 'PLAY' : h.verdict;
    const prev = out[out.length - 1];
    if (prev && prev.verdict === verdict && prev.to === start) {
      prev.to = minutesOf(h.end);
    } else {
      out.push({ verdict, from: start, to: minutesOf(h.end) });
    }
  }
  return out;
}

export const span = (w: { from: number; to: number }): string => `${clock(w.from)}–${clock(w.to)}`;

export interface Headline {
  verdict: Verdict;
  text: string;
  also: string | null;
}

/** Names the longest window to play in, or failing that the longest to take care in. */
export function headline(ws: TimeWindow[]): Headline {
  for (const [verdict, word] of [['PLAY', 'Play'], ['CAUTION', 'Caution']] as const) {
    const [longest, ...others] = ws
      .filter((w) => w.verdict === verdict)
      .sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
    if (!longest) continue;
    others.sort((a, b) => a.from - b.from);
    return {
      verdict,
      text: `${word} ${span(longest)}`,
      also: others.length ? `Also ${others.map(span).join(', ')}` : null,
    };
  }
  return { verdict: 'CANCEL', text: 'Not a playing day', also: null };
}

/**
 * Start of the hour to show first: the window the headline names, else the longest CAUTION window
 * (earliest on ties), else the first hour. Null without hours.
 */
export function defaultHour(ws: TimeWindow[]): number | null {
  const length = (w: TimeWindow) => (w.verdict === 'CANCEL' ? 0 : w.to - w.from);
  const [best] = [...ws].sort(
    (a, b) => VERDICTS.indexOf(a.verdict) - VERDICTS.indexOf(b.verdict) || length(b) - length(a) || a.from - b.from,
  );
  return best?.from ?? null;
}

// ---------------------------------------------------------------------------
// What to watch: hot, caution and cancel stretches with a plain reason
// ---------------------------------------------------------------------------

/** Worst values across a stretch of hours; null when the API gave none. */
interface Stretch {
  rainPct: number | null;
  rainMm: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  hottest: number | null;
  coldest: number | null;
}

interface ReasonCopy {
  title: string;
  why: (s: Stretch) => string;
  todo: { CAUTION: string; CANCEL?: string; HOT?: string };
}

const fixed = (s: string) => () => s;

/** The engine limits average wind and gusts separately, so show both when known. */
const windText = (s: Stretch, fallback: string) => {
  const parts = [s.windKmh != null && `Wind ${s.windKmh} km/h`, s.gustKmh != null && `gusts ${s.gustKmh} km/h`].filter(Boolean);
  if (!parts.length) return fallback;
  const sentence = (parts as string[]).join(', ');
  return `${sentence[0].toUpperCase()}${sentence.slice(1)}.`;
};

const UNCERTAIN: ReasonCopy = {
  title: 'Uncertain forecast',
  why: fixed('Forecasts disagree.'),
  todo: { CAUTION: 'Check again closer to the day.' },
};

/**
 * Ordered by how decisive a reason is. ponytail: the API lists reasons but not which one set the
 * verdict, so a stretch is shown under the first listed reason in this order. COURT_WET and
 * GLASS_WET only appear on CANCEL hours (as did WIND_CANCEL, from an older service), so they lead;
 * rain can be caution-level on a cancel hour. Every caution a hot hour can carry is ahead of COMFORT_HOT.
 */
const REASONS: Record<string, ReasonCopy> = {
  WIND_CANCEL: {
    title: 'Too windy',
    why: (s) => windText(s, 'Strong wind.'),
    todo: { CAUTION: 'Keep lobs low.', CANCEL: 'Don’t play.' },
  },
  COURT_WET: {
    title: 'Court wet',
    why: fixed('Recent rain soaked the court.'),
    todo: { CAUTION: 'Check the court first.', CANCEL: 'Don’t play.' },
  },
  GLASS_WET: {
    title: 'Glass wet',
    why: fixed('Condensation on the glass.'),
    todo: { CAUTION: 'Wipe the glass first.', CANCEL: 'Don’t play.' },
  },
  RADAR_RAIN_INCOMING: {
    title: 'Rain on radar',
    why: fixed('Rain is heading this way.'),
    todo: { CAUTION: 'Watch the radar.', CANCEL: 'Don’t start a game.' },
  },
  RAIN_RISK: {
    title: 'Rain',
    why: (s) =>
      s.rainPct != null ? `${s.rainPct}% chance of rain${s.rainMm ? `, up to ${s.rainMm} mm` : ''}.` : 'Rain is likely.',
    todo: { CAUTION: 'Have a backup time.', CANCEL: 'Don’t play.' },
  },
  WIND_CAUTION: {
    title: 'Strong wind',
    why: (s) => windText(s, 'Gusts push the ball around.'),
    todo: { CAUTION: 'Take care, and keep lobs low.' },
  },
  COURT_DAMP: { title: 'Court damp', why: fixed('Still drying after rain.'), todo: { CAUTION: 'Check the court first.' } },
  GLASS_RAIN: { title: 'Glass damp from rain', why: fixed('Rain on the glass.'), todo: { CAUTION: 'Wipe the glass first.' } },
  GLASS_FOG: { title: 'Glass may fog', why: fixed('Humid air.'), todo: { CAUTION: 'Wipe the glass first.' } },
  COMFORT_HOT: {
    title: 'Hot',
    why: (s) => (s.hottest != null ? `Feels like ${s.hottest}°C.` : 'High heat on court.'),
    todo: { CAUTION: 'Bring extra water.', HOT: 'Playable. Bring extra water.' },
  },
  COMFORT_COLD: {
    title: 'Cold',
    why: (s) => (s.coldest != null ? `Feels like ${s.coldest}°C.` : 'Chilly on court.'),
    todo: { CAUTION: 'Warm up well.' },
  },
  WETTER_TREND: { title: 'Turning wetter', why: fixed('Forecasts are trending wetter.'), todo: { CAUTION: 'Check again later.' } },
  MODEL_DISAGREEMENT: { ...UNCERTAIN, why: fixed('Forecast models disagree.') },
  ENSEMBLE_WIDE: { ...UNCERTAIN, why: fixed('Forecasts vary widely.') },
  WEATHERNEXT_WIDE: { ...UNCERTAIN, why: fixed('Forecasts vary widely.') },
};

const REASON_ORDER = Object.keys(REASONS);
const CAUTIONS = REASON_ORDER.slice(0, REASON_ORDER.indexOf('COMFORT_HOT'));

export function mainReason(hour: WeatherHour): string {
  return REASON_ORDER.find((code) => hour.reasons.includes(code)) ?? 'UNCERTAIN';
}

export interface WatchItem {
  look: Exclude<Look, 'PLAY'>;
  reason: string;
  from: number;
  to: number;
  title: string;
  why: string;
  todo: string;
}

const brisbaneClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Australia/Brisbane',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "Updated 16:15", flagged when the backend (every 15 minutes) has missed a few refreshes. */
export function updatedLabel(updatedAt: string, now = Date.now()): string | null {
  const at = Date.parse(updatedAt);
  if (Number.isNaN(at)) return null;
  const label = `Updated ${brisbaneClock.format(at)}`;
  return now - at > 60 * 60 * 1000 ? `${label}, may be out of date` : label;
}

const maxOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));
const minOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));
const feels = (h: WeatherHour) => h.feelsLikeC ?? h.tempC;

/** Every hour not shown as PLAY, grouped into back-to-back runs with the same look and reason. */
export function watchList(hours: WeatherHour[], play?: PlayHours): WatchItem[] {
  const runs: {
    look: WatchItem['look'];
    reason: string;
    from: number;
    to: number;
    stretch: Stretch;
    seen: Set<string>;
    /** Cautions in hot hours, which the hot card has to name. */
    beside: Set<string>;
  }[] = [];
  for (const h of playableHours(hours, play)) {
    const look = lookOf(h);
    if (look === 'PLAY') continue;
    const reason = look === 'HOT' ? 'COMFORT_HOT' : mainReason(h);
    const start = minutesOf(h.start);
    let run = runs[runs.length - 1];
    if (!run || run.look !== look || run.reason !== reason || run.to !== start) {
      run = {
        look,
        reason,
        from: start,
        to: start,
        stretch: { rainPct: null, rainMm: null, windKmh: null, gustKmh: null, hottest: null, coldest: null },
        seen: new Set(),
        beside: new Set(),
      };
      runs.push(run);
    }
    run.to = minutesOf(h.end);
    run.stretch = {
      rainPct: maxOf(run.stretch.rainPct, h.rainPct),
      rainMm: maxOf(run.stretch.rainMm, h.rainMm),
      windKmh: maxOf(run.stretch.windKmh, h.windKmh),
      gustKmh: maxOf(run.stretch.gustKmh, h.gustKmh),
      hottest: maxOf(run.stretch.hottest, feels(h)),
      coldest: minOf(run.stretch.coldest, feels(h)),
    };
    h.reasons.forEach((r) => run.seen.add(r));
    const caution = look === 'HOT' && h.verdict === 'CAUTION' && CAUTIONS.find((code) => h.reasons.includes(code));
    if (caution) run.beside.add(caution);
  }

  return runs.map(({ look, reason, from, to, stretch, seen, beside }) => {
    const copy = REASONS[reason] ?? UNCERTAIN;
    // The engine raises the rain chance for these, so a card can show a low raw chance; say why.
    let extra = '';
    if (reason === 'RAIN_RISK' && seen.has('ONSHORE_FLOW')) extra += ' Onshore showers likely.';
    if (reason === 'RAIN_RISK' && seen.has('WETTER_TREND')) extra += ' Trending wetter.';
    // Playable hours, hot ones included, say nothing about the models.
    if (look !== 'HOT' && seen.has('MODEL_DISAGREEMENT') && reason !== 'MODEL_DISAGREEMENT') extra += ' Models disagree.';
    // "Also rain." would read as if it were raining.
    const names = [...beside].map((code) => (code === 'RAIN_RISK' ? 'rain risk' : REASONS[code].title.toLowerCase()));
    if (names.length) extra += ` Also ${names.join(', ')}.`;
    return {
      look,
      reason,
      from,
      to,
      title: copy.title,
      why: copy.why(stretch) + extra,
      todo: copy.todo[look] ?? copy.todo.CAUTION,
    };
  });
}
