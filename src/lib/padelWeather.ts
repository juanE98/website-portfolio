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
  const uvIndex = finite(v.uvIndex);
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
    uvIndex: uvIndex !== null && uvIndex >= 0 ? uvIndex : null,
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
    sunset: isClock(v.sunset) ? v.sunset : null,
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

// ---------------------------------------------------------------------------
// Day planning
// ---------------------------------------------------------------------------

type PlayHours = Outlook['playHours'];

/** Hours inside the play window, ordered by start. */
export const playableHours = (hours: WeatherHour[], play: PlayHours = DEFAULT_PLAY_HOURS): WeatherHour[] =>
  hours
    .filter((h) => minutesOf(h.start) >= play.start && minutesOf(h.end) <= play.end)
    .sort((a, b) => minutesOf(a.start) - minutesOf(b.start));

export type Look = Verdict | 'HOT' | 'TOO_HOT';

/** How an hour is shown, and the only place that decides heat: it outranks a caution, never a cancel. */
export const lookOf = (hour: WeatherHour): Look => {
  if (hour.verdict === 'CANCEL') return 'CANCEL';
  if (hour.reasons.includes('COMFORT_TOO_HOT')) return 'TOO_HOT';
  return hour.reasons.includes('COMFORT_HOT') ? 'HOT' : hour.verdict;
};

const LOOK_LABELS: Record<Look, string> = {
  PLAY: 'Good to play',
  HOT: 'Hot but playable',
  TOO_HOT: 'Too hot',
  CAUTION: 'Take care',
  CANCEL: 'Avoid',
};
export const lookLabel = (look: Look): string => LOOK_LABELS[look];

export interface TimeWindow {
  verdict: Verdict | 'TOO_HOT';
  /** Minutes after midnight. */
  from: number;
  to: number;
}

/** Back-to-back hours with the same verdict; a hot hour counts as PLAY, a too hot one stands apart. */
export function windows(hours: WeatherHour[], play?: PlayHours): TimeWindow[] {
  const out: TimeWindow[] = [];
  for (const h of playableHours(hours, play)) {
    const start = minutesOf(h.start);
    const look = lookOf(h);
    const verdict = look === 'HOT' ? 'PLAY' : look;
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

/** BOM and ARPANSA advise sun protection from this UV index up. */
const UV_PROTECT = 3;

/** From the first hour that needs sun protection to the last, with the highest UV; null when none does. */
export function sunProtection(hours: WeatherHour[], play?: PlayHours) {
  const sunny = playableHours(hours, play).filter((h) => h.uvIndex !== null && h.uvIndex >= UV_PROTECT);
  if (!sunny.length) return null;
  return {
    from: minutesOf(sunny[0].start),
    to: minutesOf(sunny[sunny.length - 1].end),
    uv: Math.max(...sunny.map((h) => h.uvIndex!)),
  };
}

/**
 * The last unbroken run of good hours from midday with the UV below that, up to sunset; null when it
 * is under an hour, or the sunset or UV is unknown.
 */
export function nicestWindow(hours: WeatherHour[], sunset: string | null, play?: PlayHours) {
  if (!sunset) return null;
  const dusk = minutesOfClock(sunset);
  let run: { from: number; to: number } | null = null;
  for (const h of playableHours(hours, play)) {
    const from = minutesOf(h.start);
    // Never inside the hours that need sun protection.
    if (h.uvIndex !== null && h.uvIndex >= UV_PROTECT) run = null;
    if (lookOf(h) !== 'PLAY' || h.uvIndex === null || h.uvIndex >= UV_PROTECT || from < 12 * 60 || from >= dusk) continue;
    const to = Math.min(minutesOf(h.end), dusk);
    run = { from: run && run.to === from ? run.from : from, to };
  }
  return run && run.to - run.from >= 60 ? run : null;
}

export interface Headline {
  verdict: TimeWindow['verdict'];
  word: string;
  /** The window the word applies to; null when there is none to play in. */
  range: string | null;
  also: string | null;
}

const HEADLINE_WORDS = { PLAY: 'Play', CAUTION: 'Take care', TOO_HOT: 'Too hot', CANCEL: 'Not a playing day' };

/** Names the longest window to play in, or failing that the longest that is not cancelled. */
export function headline(ws: TimeWindow[]): Headline {
  const play = ws.filter((w) => w.verdict === 'PLAY');
  const pool = play.length ? play : ws.filter((w) => w.verdict !== 'CANCEL');
  const [longest] = [...pool].sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
  if (!longest) return { verdict: 'CANCEL', word: HEADLINE_WORDS.CANCEL, range: null, also: null };
  const same = pool.filter((w) => w !== longest && w.verdict === longest.verdict);
  // With nothing to play in, care and heat are named apart: "Too hot 10:00–15:00", then "Take care 18:00–19:00".
  const other = pool.filter((w) => w.verdict !== longest.verdict);
  const also = [
    same.length && `Also ${same.map(span).join(', ')}`,
    other.length && `${HEADLINE_WORDS[other[0].verdict]} ${other.map(span).join(', ')}`,
  ].filter(Boolean);
  return {
    verdict: longest.verdict,
    word: HEADLINE_WORDS[longest.verdict],
    range: span(longest),
    also: also.join('. ') || null,
  };
}

// ---------------------------------------------------------------------------
// The day in stretches, with a plain reason for any that is not simply good
// ---------------------------------------------------------------------------

/** Worst values across a stretch of hours; null when the API gave none. */
interface Extremes {
  rainPct: number | null;
  rainMm: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  tempC: number | null;
  hottest: number | null;
  coldest: number | null;
}

interface ReasonCopy {
  /** How a caution is named beside the heat; only the cautions have one. */
  name?: string;
  why: (s: Extremes) => string;
  /** A CANCEL stretch shows none: its label already says to avoid it. */
  todo: string;
}

const fixed = (s: string) => () => s;

/** The engine limits average wind and gusts separately, so show both when known. */
const windText = (s: Extremes, fallback: string) => {
  const parts = [s.windKmh != null && `Wind ${s.windKmh} km/h`, s.gustKmh != null && `gusts ${s.gustKmh} km/h`].filter(Boolean);
  if (!parts.length) return fallback;
  const sentence = (parts as string[]).join(', ');
  return `${sentence[0].toUpperCase()}${sentence.slice(1)}.`;
};

const UNCERTAIN: ReasonCopy = {
  why: fixed('Forecasts disagree.'),
  todo: 'Check again closer to the day.',
};

/**
 * Ordered by how decisive a reason is. ponytail: the API lists reasons but not which one set the
 * verdict, so a stretch is shown under the first listed reason in this order. COURT_WET and
 * GLASS_WET only appear on CANCEL hours (as did WIND_CANCEL, from an older service), so they lead;
 * rain can be caution-level on a cancel hour. Every caution a hot hour can carry is ahead of COMFORT_HOT.
 * A too hot hour is also a hot one; its copy is picked by look, not by this order.
 */
const REASONS: Record<string, ReasonCopy> = {
  WIND_CANCEL: {
    name: 'too windy',
    why: (s) => windText(s, 'Strong wind.'),
    todo: 'Keep lobs low.',
  },
  COURT_WET: {
    name: 'court wet',
    why: fixed('Recent rain soaked the court.'),
    todo: 'Check the court first.',
  },
  GLASS_WET: {
    name: 'glass wet',
    why: fixed('Condensation on the glass.'),
    todo: 'Wipe the glass first.',
  },
  RADAR_RAIN_INCOMING: {
    name: 'rain on radar',
    why: fixed('Rain is heading this way.'),
    todo: 'Watch the radar.',
  },
  RAIN_RISK: {
    name: 'rain risk',
    why: (s) =>
      s.rainPct != null ? `${s.rainPct}% chance of rain${s.rainMm ? `, up to ${s.rainMm} mm` : ''}.` : 'Rain is likely.',
    todo: 'Have a backup time.',
  },
  WIND_CAUTION: {
    name: 'strong wind',
    why: (s) => windText(s, 'Gusts push the ball around.'),
    todo: 'Keep lobs low.',
  },
  COURT_DAMP: { name: 'court damp', why: fixed('Still drying after rain.'), todo: 'Check the court first.' },
  GLASS_RAIN: { name: 'glass damp from rain', why: fixed('Rain on the glass.'), todo: 'Wipe the glass first.' },
  GLASS_FOG: { name: 'glass may fog', why: fixed('Humid air.'), todo: 'Wipe the glass first.' },
  COMFORT_HOT: {
    why: (s) => (s.hottest != null ? `Feels like ${s.hottest}°C.` : 'High heat on court.'),
    todo: 'Bring extra water.',
  },
  COMFORT_TOO_HOT: {
    why: (s) => (s.hottest != null ? `High heat stress, feels like ${s.hottest}°C.` : 'High heat stress.'),
    todo: 'Pick a cooler hour.',
  },
  COMFORT_COLD: {
    why: (s) => (s.coldest != null ? `Feels like ${s.coldest}°C.` : 'Chilly on court.'),
    todo: 'Warm up well.',
  },
  WETTER_TREND: { why: fixed('Forecasts are trending wetter.'), todo: 'Check again later.' },
  MODEL_DISAGREEMENT: { ...UNCERTAIN, why: fixed('Forecast models disagree.') },
  ENSEMBLE_WIDE: { ...UNCERTAIN, why: fixed('Forecasts vary widely.') },
  WEATHERNEXT_WIDE: { ...UNCERTAIN, why: fixed('Forecasts vary widely.') },
};

const REASON_ORDER = Object.keys(REASONS);
const CAUTIONS = REASON_ORDER.slice(0, REASON_ORDER.indexOf('COMFORT_HOT'));

export function mainReason(hour: WeatherHour): string {
  return REASON_ORDER.find((code) => hour.reasons.includes(code)) ?? 'UNCERTAIN';
}

/** Back-to-back hours with the same look and main reason. Good hours have no reason, so no copy. */
export interface DayStretch {
  look: Look;
  reason: string;
  /** Minutes after midnight. */
  from: number;
  to: number;
  why: string;
  todo: string;
  /** The highest across the stretch; null when the API gave none. */
  tempC: number | null;
  rainPct: number | null;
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

/** The day in order: every hour, grouped into back-to-back runs with the same look and reason. */
export function dayStretches(hours: WeatherHour[], play?: PlayHours): DayStretch[] {
  const runs: {
    look: Look;
    reason: string;
    from: number;
    to: number;
    stretch: Extremes;
    seen: Set<string>;
    /** Cautions in hot hours, which the hot line has to name. */
    beside: Set<string>;
  }[] = [];
  for (const h of playableHours(hours, play)) {
    const look = lookOf(h);
    const heat = look === 'HOT' || look === 'TOO_HOT';
    const reason = look === 'PLAY' ? '' : heat ? `COMFORT_${look}` : mainReason(h);
    const start = minutesOf(h.start);
    let run = runs[runs.length - 1];
    if (!run || run.look !== look || run.reason !== reason || run.to !== start) {
      run = {
        look,
        reason,
        from: start,
        to: start,
        stretch: { rainPct: null, rainMm: null, windKmh: null, gustKmh: null, tempC: null, hottest: null, coldest: null },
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
      tempC: maxOf(run.stretch.tempC, h.tempC),
      hottest: maxOf(run.stretch.hottest, feels(h)),
      coldest: minOf(run.stretch.coldest, feels(h)),
    };
    h.reasons.forEach((r) => run.seen.add(r));
    const caution = heat && h.verdict === 'CAUTION' && CAUTIONS.find((code) => h.reasons.includes(code));
    if (caution) run.beside.add(caution);
  }

  return runs.map(({ look, reason, from, to, stretch, seen, beside }) => {
    const { tempC, rainPct } = stretch;
    if (look === 'PLAY') return { look, reason, from, to, why: '', todo: '', tempC, rainPct };
    const copy = REASONS[reason] ?? UNCERTAIN;
    // The engine raises the rain chance for these, so a line can show a low raw chance; say why.
    let extra = '';
    if (reason === 'RAIN_RISK' && seen.has('ONSHORE_FLOW')) extra += ' Onshore showers likely.';
    if (reason === 'RAIN_RISK' && seen.has('WETTER_TREND')) extra += ' Trending wetter.';
    // Playable and heat lines say nothing about the models.
    if (look !== 'HOT' && look !== 'TOO_HOT' && seen.has('MODEL_DISAGREEMENT') && reason !== 'MODEL_DISAGREEMENT') extra += ' Models disagree.';
    // A rain caution is a "rain risk": "Also rain." would read as if it were raining.
    const names = [...beside].map((code) => REASONS[code].name);
    if (names.length) extra += ` Also ${names.join(', ')}.`;
    return {
      look,
      reason,
      from,
      to,
      why: copy.why(stretch) + extra,
      todo: look === 'CANCEL' ? '' : copy.todo,
      tempC,
      rainPct,
    };
  });
}
