import {
  dayLabel,
  dayStretches,
  headline,
  lookLabel,
  lookOf,
  mainReason,
  nicestWindow,
  OutlookError,
  parseDayOutlook,
  parseOutlook,
  sunProtection,
  updatedLabel,
  weatherApiBase,
  weatherApiOrigin,
  windows,
} from '@/lib/padelWeather';
import type { Verdict, WeatherHour } from '@/types/padelWeather';

const DATE = '2026-12-15';
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** An hourly cell starting at hour `h`. */
function hour(h: number, verdict: Verdict, reasons: string[] = [], extra: Partial<WeatherHour> = {}): WeatherHour {
  return {
    start: `${DATE}T${hh(h)}`,
    end: `${DATE}T${hh(h + 1)}`,
    verdict,
    confidence: 80,
    reasons,
    rainPct: null,
    rainMm: null,
    windKmh: null,
    gustKmh: null,
    tempC: null,
    feelsLikeC: null,
    humidityPct: null,
    glass: null,
    court: null,
    courtDryFrom: null,
    uvIndex: null,
    ...extra,
  };
}

describe('weatherApiBase', () => {
  it('accepts an https base and drops trailing slashes', () => {
    expect(weatherApiBase('https://api.example.com/prod/')).toBe('https://api.example.com/prod');
    expect(weatherApiOrigin('https://api.example.com/prod/')).toBe('https://api.example.com');
  });

  it.each(['http://localhost:8787', 'http://127.0.0.1:8787'])('accepts %p outside production only', (raw) => {
    expect(weatherApiBase(raw)).toBe(raw);
    const env = jest.replaceProperty(process.env, 'NODE_ENV', 'production');
    try {
      expect(weatherApiBase(raw)).toBeNull();
      expect(weatherApiOrigin(raw)).toBeNull();
    } finally {
      env.restore();
    }
  });

  it('is null when the env var is unset', () => {
    const saved = process.env.NEXT_PUBLIC_WEATHER_API_URL;
    delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    try {
      expect(weatherApiBase()).toBeNull();
      expect(weatherApiOrigin()).toBeNull();
    } finally {
      if (saved !== undefined) process.env.NEXT_PUBLIC_WEATHER_API_URL = saved;
    }
  });

  it.each(['', 'http://api.example.com', 'http://localhost.example.com', 'not a url', 'https://api.example.com/?x=1', 'https://u:p@api.example.com'])(
    'rejects %p',
    (raw) => {
      expect(weatherApiBase(raw)).toBeNull();
      expect(weatherApiOrigin(raw)).toBeNull();
    },
  );
});

describe('parseOutlook', () => {
  const day = (date: string, extra = {}) => ({
    date,
    pending: false,
    quality: 'GOOD',
    counts: { PLAY: 11, CAUTION: 3, CANCEL: 1 },
    confidence: 84,
    tier: 'T2_OBS_AUGMENTED',
    ...extra,
  });
  const valid = {
    updatedAt: '2026-12-15T02:15:03Z',
    timezone: 'Australia/Brisbane',
    location: { id: 'the-gap', name: 'The Gap', latitude: -27.444, longitude: 152.941 },
    locations: [
      { id: 'the-gap', name: 'The Gap' },
      { id: 'landers-pocket', name: 'Landers Pocket' },
    ],
    playHours: { start: '07:00', end: '22:00' },
    days: [day(DATE), day('2026-12-16', { pending: true, quality: null, confidence: null, counts: { PLAY: 0, CAUTION: 0, CANCEL: 0 } })],
    sources: [
      { name: 'Open-Meteo', url: 'https://open-meteo.com/', attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0' },
      { name: 'Bureau of Meteorology observations', url: 'http://www.bom.gov.au/' },
      { name: 'Evil', url: 'javascript:alert(1)' },
      { name: 'WeatherNext', url: 'https://example.com/terms', notice: 'Experimental data.' },
    ],
  };

  it('keeps locations, days and play hours', () => {
    const outlook = parseOutlook(valid);
    expect(outlook.location).toEqual({ id: 'the-gap', name: 'The Gap' });
    expect(outlook.locations.map((l) => l.id)).toEqual(['the-gap', 'landers-pocket']);
    expect(outlook.playHours).toEqual({ start: 420, end: 1320 });
    expect(outlook.days[0]).toEqual({ date: DATE, pending: false, quality: 'GOOD', counts: { PLAY: 11, CAUTION: 3, CANCEL: 1 }, confidence: 84 });
    expect(outlook.days[1].quality).toBeNull();
  });

  it('links only https sources and keeps notices as text', () => {
    expect(parseOutlook(valid).sources).toEqual([
      { name: 'Open-Meteo', url: 'https://open-meteo.com/', attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0', notice: null },
      { name: 'Bureau of Meteorology observations', url: null, attribution: null, licence: null, notice: null },
      { name: 'Evil', url: null, attribution: null, licence: null, notice: null },
      { name: 'WeatherNext', url: 'https://example.com/terms', attribution: null, licence: null, notice: 'Experimental data.' },
    ]);
  });

  it('lists the current court even if the court list is missing', () => {
    const { locations, ...rest } = valid;
    expect(locations).toBeDefined();
    expect(parseOutlook(rest).locations).toEqual([{ id: 'the-gap', name: 'The Gap' }]);
  });

  it('falls back to 07:00–22:00 for unusable play hours', () => {
    expect(parseOutlook({ ...valid, playHours: { start: '22:00', end: '07:00' } }).playHours).toEqual({ start: 420, end: 1320 });
  });

  it.each([
    ['not an object', 'oops'],
    ['no days', { ...valid, days: [] }],
    ['a bad date', { ...valid, days: [day('15/12/2026')] }],
    ['an unknown quality', { ...valid, days: [day(DATE, { quality: 'GREAT' })] }],
    ['fractional counts', { ...valid, days: [day(DATE, { counts: { PLAY: 1.5, CAUTION: 0, CANCEL: 0 } })] }],
    ['a confidence over 100', { ...valid, days: [day(DATE, { confidence: 140 })] }],
    ['an unsafe location id', { ...valid, location: { id: '../x', name: 'X' } }],
  ])('rejects %s', (_, input) => {
    expect(() => parseOutlook(input)).toThrow(OutlookError);
  });
});

describe('parseDayOutlook', () => {
  const body = {
    location: { id: 'the-gap', name: 'The Gap' },
    date: DATE,
    pending: false,
    confidence: 84,
    hours: [
      {
        start: `${DATE}T16:00`,
        end: `${DATE}T17:00`,
        verdict: 'CAUTION',
        score: 71,
        confidence: 88,
        tier: 'T2_OBS_AUGMENTED',
        reasons: ['RAIN_RISK', 7, 'WIND_OK'],
        rainPct: 35,
        rainMm: 0.8,
        windKmh: 12,
        gustKmh: 24,
        tempC: 27,
        feelsLikeC: 29,
      },
    ],
  };

  it('keeps hours with their numbers and drops non-string reasons', () => {
    const day = parseDayOutlook(body);
    expect(day.locationId).toBe('the-gap');
    expect(day.confidence).toBe(84);
    expect(day.hours[0]).toMatchObject({ verdict: 'CAUTION', reasons: ['RAIN_RISK', 'WIND_OK'], rainPct: 35, rainMm: 0.8, gustKmh: 24, feelsLikeC: 29 });
  });

  it('treats missing or non-numeric numbers as null', () => {
    const { rainPct, ...rest } = body.hours[0];
    expect(rainPct).toBe(35);
    const day = parseDayOutlook({ ...body, hours: [{ ...rest, gustKmh: 'windy' }] });
    expect(day.hours[0].rainPct).toBeNull();
    expect(day.hours[0].gustKmh).toBeNull();
  });

  const parse = (extra: object) => parseDayOutlook({ ...body, hours: [{ ...body.hours[0], ...extra }] }).hours[0];

  it.each(['DRY', 'DAMP', 'WET'])('keeps court state %s and when it dries', (court) => {
    expect(parse({ court, courtDryFrom: '17:00' })).toMatchObject({ court, courtDryFrom: '17:00' });
  });

  it.each([
    ['missing', {}],
    ['unknown', { court: 'SOAKED', courtDryFrom: '5pm' }],
    ['the wrong type', { court: 1, courtDryFrom: 1700 }],
    ['null', { court: null, courtDryFrom: null }],
  ])('treats court and dry time as null when %s', (_, extra) => {
    expect(parse(extra)).toMatchObject({ verdict: 'CAUTION', court: null, courtDryFrom: null });
  });

  it('keeps humidity and the glass state', () => {
    expect(parse({ humidityPct: 0, glass: 'DRY' })).toMatchObject({ humidityPct: 0, glass: 'DRY' });
    expect(parse({ humidityPct: 100, glass: 'MOIST' })).toMatchObject({ humidityPct: 100, glass: 'MOIST' });
    expect(parse({ humidityPct: null, glass: 'WET' })).toMatchObject({ humidityPct: null, glass: 'WET' });
  });

  it.each([
    ['missing', {}],
    ['out of range or unknown', { humidityPct: 101, glass: 'FROZEN' }],
    ['a negative or lower-case value', { humidityPct: -1, glass: 'wet' }],
    ['a fraction or a non-string', { humidityPct: 64.5, glass: 1 }],
    ['a numeric string or null', { humidityPct: '64', glass: null }],
  ])('treats humidity and glass as null when %s', (_, extra) => {
    const [parsed] = parseDayOutlook({ ...body, hours: [{ ...body.hours[0], ...extra }] }).hours;
    expect(parsed).toMatchObject({ verdict: 'CAUTION', humidityPct: null, glass: null });
  });

  it.each([
    ['an unknown verdict', { verdict: 'MAYBE' }],
    ['an end before its start', { end: `${DATE}T15:00` }],
    ['a confidence over 100', { confidence: 140 }],
  ])('rejects an hour with %s', (_, change) => {
    expect(() => parseDayOutlook({ ...body, hours: [{ ...body.hours[0], ...change }] })).toThrow(OutlookError);
  });
});

describe('dates', () => {
  it('formats day labels', () => {
    expect(dayLabel('2026-12-17')).toBe('Thu 17 Dec');
  });
});

describe('windows and headline', () => {
  const day = [hour(7, 'PLAY'), hour(8, 'PLAY'), hour(9, 'PLAY'), hour(10, 'CAUTION', ['RAIN_RISK']), hour(11, 'PLAY')];

  it('merges back-to-back hours with the same verdict', () => {
    expect(windows(day)).toEqual([
      { verdict: 'PLAY', from: 420, to: 600 },
      { verdict: 'CAUTION', from: 600, to: 660 },
      { verdict: 'PLAY', from: 660, to: 720 },
    ]);
  });

  it('does not merge across a missing hour, and sorts its input', () => {
    expect(windows([hour(9, 'PLAY'), hour(7, 'PLAY')])).toEqual([
      { verdict: 'PLAY', from: 420, to: 480 },
      { verdict: 'PLAY', from: 540, to: 600 },
    ]);
  });

  it('leads with the longest play window', () => {
    expect(headline(windows(day))).toEqual({ verdict: 'PLAY', word: 'Play', range: '07:00–10:00', also: 'Also 11:00–12:00' });
  });

  it('names the longest caution window when nothing is clear to play', () => {
    const ws = windows([hour(7, 'CAUTION'), hour(9, 'CANCEL'), hour(12, 'CAUTION'), hour(13, 'CAUTION'), hour(20, 'CAUTION')]);
    expect(headline(ws)).toEqual({ verdict: 'CAUTION', word: 'Take care', range: '12:00–14:00', also: 'Also 07:00–08:00, 20:00–21:00' });
  });

  it('falls back when nothing is playable', () => {
    expect(headline(windows([hour(7, 'CANCEL')])).word).toBe('Not a playing day');
    expect(headline([]).word).toBe('Not a playing day');
  });
});

describe('dayStretches', () => {
  it('lists every hour once, in order, with the highest temperature and rain chance', () => {
    const stretches = dayStretches([
      hour(9, 'CAUTION', ['COURT_DAMP'], { tempC: 24, rainPct: 10 }),
      hour(7, 'PLAY', ['WIND_OK'], { tempC: 21, rainPct: 5 }),
      hour(8, 'PLAY', ['RADAR_CLEAR'], { tempC: 23, rainPct: 0 }),
      hour(10, 'PLAY', ['COMFORT_HOT'], { tempC: 33, feelsLikeC: 36, rainPct: 5 }),
      hour(11, 'CANCEL', ['RAIN_RISK'], { rainPct: 80 }),
      hour(13, 'PLAY'),
    ]);
    expect(stretches.map((s) => [s.look, s.from / 60, s.to / 60, s.tempC, s.rainPct])).toEqual([
      ['PLAY', 7, 9, 23, 5],
      ['CAUTION', 9, 10, 24, 10],
      ['HOT', 10, 11, 33, 5],
      ['CANCEL', 11, 12, null, 80],
      // A missing hour splits the day.
      ['PLAY', 13, 14, null, null],
    ]);
  });

  it('gives good hours no reason', () => {
    expect(dayStretches([hour(7, 'PLAY', ['MODEL_DISAGREEMENT'])])).toMatchObject([{ why: '', todo: '' }]);
  });

  it('is empty without hours', () => {
    expect(dayStretches([])).toEqual([]);
  });

  it('ignores hours outside the play window', () => {
    expect(dayStretches([hour(6, 'CANCEL'), hour(22, 'CANCEL')])).toEqual([]);
  });
});

/** The stretches that carry a reason. */
const flagged = (hours: WeatherHour[]) => dayStretches(hours).filter((s) => s.look !== 'PLAY');

describe('stretch reasons', () => {
  it('groups runs by verdict and main reason, with the worst numbers', () => {
    const items = flagged([
      hour(13, 'CAUTION', ['RAIN_RISK'], { rainPct: 35, rainMm: 0.4 }),
      hour(14, 'CANCEL', ['RAIN_RISK', 'WIND_OK'], { rainPct: 80, rainMm: 4.2 }),
      hour(15, 'CANCEL', ['RAIN_RISK'], { rainPct: 70, rainMm: 2 }),
      // Caution-level rain on a cancel hour: the wet court decided it.
      hour(16, 'CANCEL', ['RAIN_RISK', 'WIND_OK', 'COURT_WET'], { rainPct: 40 }),
      hour(17, 'CAUTION', ['COURT_DAMP']),
      hour(18, 'PLAY'),
      hour(19, 'CAUTION', ['WIND_CAUTION'], { windKmh: 14, gustKmh: 32 }),
      hour(20, 'CAUTION', ['COMFORT_HOT'], { tempC: 31, feelsLikeC: 35 }),
    ]);
    expect(items.map((i) => [i.look, i.reason, i.from / 60, i.to / 60, i.why, i.todo])).toEqual([
      ['CAUTION', 'RAIN_RISK', 13, 14, '35% chance of rain, up to 0.4 mm.', 'Have a backup time.'],
      ['CANCEL', 'RAIN_RISK', 14, 16, '80% chance of rain, up to 4.2 mm.', ''],
      ['CANCEL', 'COURT_WET', 16, 17, 'Recent rain soaked the court.', ''],
      ['CAUTION', 'COURT_DAMP', 17, 18, 'Still drying after rain.', 'Check the court first.'],
      ['CAUTION', 'WIND_CAUTION', 19, 20, 'Wind 14 km/h, gusts 32 km/h.', 'Keep lobs low.'],
      ['HOT', 'COMFORT_HOT', 20, 21, 'Feels like 35°C.', 'Bring extra water.'],
    ]);
  });

  it('says when models disagree beside a low rain chance', () => {
    const [item] = flagged([hour(9, 'CAUTION', ['RAIN_RISK', 'MODEL_DISAGREEMENT'], { rainPct: 15 })]);
    expect(item.why).toBe('15% chance of rain. Models disagree.');
  });

  it('shows average wind, which can cancel on its own, beside gusts under their limit', () => {
    expect(flagged([hour(9, 'CANCEL', ['WIND_CANCEL'], { windKmh: 32, gustKmh: 40 })])[0].why).toBe('Wind 32 km/h, gusts 40 km/h.');
    expect(flagged([hour(9, 'CANCEL', ['WIND_CANCEL'], { gustKmh: 50 })])[0].why).toBe('Gusts 50 km/h.');
  });

  it('says why the engine raised a low raw rain chance', () => {
    const [line] = flagged([hour(9, 'CAUTION', ['RAIN_RISK', 'ONSHORE_FLOW', 'WETTER_TREND'], { rainPct: 28 })]);
    expect(line.why).toBe('28% chance of rain. Onshore showers likely. Trending wetter.');
  });

  it('names rain on the glass, after a wet or damp court', () => {
    const [line] = flagged([hour(7, 'CAUTION', ['GLASS_RAIN', 'WIND_OK'])]);
    expect(line).toMatchObject({ reason: 'GLASS_RAIN', todo: 'Wipe the glass first.' });
    expect(mainReason(hour(7, 'CAUTION', ['GLASS_RAIN', 'COURT_DAMP']))).toBe('COURT_DAMP');
  });

  it('shows wet glass under its own title, ahead of caution-level reasons', () => {
    const [line] = flagged([hour(7, 'CANCEL', ['RAIN_RISK', 'COURT_DAMP', 'WIND_OK', 'GLASS_WET'], { rainPct: 35 })]);
    expect(line).toMatchObject({ reason: 'GLASS_WET', why: 'Condensation on the glass.', todo: '' });
  });

  it('uses plain text when the numbers are missing', () => {
    expect(flagged([hour(9, 'CANCEL', ['WIND_CANCEL'])])[0].why).toBe('Strong wind.');
  });

  it('falls back to an uncertain forecast for unknown reasons', () => {
    const h = hour(10, 'CAUTION', ['ENSEMBLE_UNAVAILABLE', 'SOMETHING_NEW']);
    expect(mainReason(h)).toBe('UNCERTAIN');
    expect(flagged([h])[0]).toMatchObject({ reason: 'UNCERTAIN', why: 'Forecasts disagree.' });
  });
});

describe('hot but playable', () => {
  const HEAT = ['WIND_OK', 'COMFORT_HOT'];
  const hot = (h: number, feelsLikeC = 35, reasons = HEAT) => hour(h, 'PLAY', reasons, { feelsLikeC });

  it.each<[Verdict, string[], string]>([
    ['PLAY', HEAT, 'HOT'],
    ['PLAY', ['WIND_OK'], 'PLAY'],
    ['CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], 'HOT'],
    ['CAUTION', ['WIND_CAUTION'], 'CAUTION'],
    ['CANCEL', ['RAIN_RISK', 'COMFORT_HOT'], 'CANCEL'],
  ])('shows a %s hour with %p as %s', (verdict, reasons, look) => {
    expect(lookOf(hour(12, verdict, reasons))).toBe(look);
  });

  it('makes one stretch of back-to-back hot hours, with the highest feels-like', () => {
    const items = flagged([hot(12, 34), hot(13, 36), hot(14, 35), hour(15, 'PLAY'), hot(16, 34)]);
    const line = { look: 'HOT', reason: 'COMFORT_HOT', todo: 'Bring extra water.' };
    expect(items).toMatchObject([
      { ...line, from: 720, to: 900, why: 'Feels like 36°C.' },
      { ...line, from: 960, to: 1020, why: 'Feels like 34°C.' },
    ]);
  });

  it('uses only the heat copy, whatever else a playable hour lists', () => {
    const [line, ...rest] = flagged([hot(12, 35, ['RAIN_RISK', 'COMFORT_HOT', 'MODEL_DISAGREEMENT'])]);
    expect(rest).toEqual([]);
    expect(line).toMatchObject({ reason: 'COMFORT_HOT', why: 'Feels like 35°C.' });
  });

  it('names a caution beside the heat', () => {
    const [line] = flagged([hour(12, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { feelsLikeC: 36 })]);
    expect(line).toMatchObject({ look: 'HOT', why: 'Feels like 36°C. Also strong wind.', todo: 'Bring extra water.' });
  });

  it('calls a rain caution beside the heat a risk, not rain', () => {
    const [line] = flagged([hour(12, 'CAUTION', ['RAIN_RISK', 'COMFORT_HOT'], { feelsLikeC: 36 })]);
    expect(line.why).toBe('Feels like 36°C. Also rain risk.');
  });

  it('keeps one stretch across hot hours, naming each caution once', () => {
    const items = flagged([
      hot(12, 34),
      hour(13, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { feelsLikeC: 36 }),
      hour(14, 'CAUTION', ['COURT_DAMP', 'COMFORT_HOT'], { feelsLikeC: 35 }),
      hour(15, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { feelsLikeC: 35 }),
      hour(16, 'CANCEL', ['RAIN_RISK', 'COMFORT_HOT'], { rainPct: 80 }),
    ]);
    expect(items.map((i) => [i.look, i.from / 60, i.to / 60, i.why])).toEqual([
      ['HOT', 12, 16, 'Feels like 36°C. Also strong wind, court damp.'],
      ['CANCEL', 16, 17, '80% chance of rain.'],
    ]);
  });

  it('blames neither the models nor a forecast trend for a heat-only CAUTION from an older service', () => {
    const [line] = flagged([hour(13, 'CAUTION', [...HEAT, 'WETTER_TREND', 'MODEL_DISAGREEMENT'], { feelsLikeC: 35 })]);
    expect(line).toMatchObject({ look: 'HOT', why: 'Feels like 35°C.' });
  });

  it('counts hot hours as play in the headline', () => {
    const ws = windows([hour(12, 'PLAY'), hot(13), hour(14, 'PLAY')]);
    expect(headline(ws)).toEqual({ verdict: 'PLAY', word: 'Play', range: '12:00–15:00', also: null });
  });
});

describe('a hot day is not a cancel day', () => {
  const CAUTIONS = [[], ['WIND_CAUTION'], ['COURT_DAMP'], ['GLASS_FOG'], ['RAIN_RISK']];
  const hotHour = (h: number) => {
    const caution = CAUTIONS[h % CAUTIONS.length];
    return hour(h, caution.length ? 'CAUTION' : 'PLAY', [...caution, 'COMFORT_HOT'], { feelsLikeC: 40 });
  };
  const PLAY_STARTS = Array.from({ length: 15 }, (_, i) => 7 + i);

  it('has no cancelled hour and says when to play, cautions or not', () => {
    const hours = PLAY_STARTS.map(hotHour);
    expect(dayStretches(hours)).toMatchObject([{ look: 'HOT', from: 420, to: 1320 }]);
    expect(headline(windows(hours))).toEqual({ verdict: 'PLAY', word: 'Play', range: '07:00–22:00', also: null });
  });

  it('turns red only for the hour rain cancels, and says rain', () => {
    const hours = PLAY_STARTS.map((h) =>
      h === 14 ? hour(h, 'CANCEL', ['RAIN_RISK', 'COMFORT_HOT'], { rainPct: 85 }) : hotHour(h),
    );
    expect(dayStretches(hours).filter((i) => i.look === 'CANCEL')).toMatchObject([{ reason: 'RAIN_RISK', from: 840, to: 900 }]);
    expect(headline(windows(hours))).toEqual({ verdict: 'PLAY', word: 'Play', range: '07:00–14:00', also: 'Also 15:00–22:00' });
  });
});

describe('too hot', () => {
  const BOTH = ['WIND_OK', 'COMFORT_HOT', 'COMFORT_TOO_HOT'];
  const tooHot = (h: number, feelsLikeC = 35, reasons = BOTH) => hour(h, 'CAUTION', reasons, { feelsLikeC });

  it.each<[Verdict, string[], string]>([
    ['CAUTION', BOTH, 'TOO_HOT'],
    ['CAUTION', ['WIND_CAUTION', ...BOTH], 'TOO_HOT'],
    ['CANCEL', ['RAIN_RISK', ...BOTH], 'CANCEL'],
  ])('shows a %s hour with %p as %s', (verdict, reasons, look) => {
    expect(lookOf(hour(12, verdict, reasons))).toBe(look);
  });

  it('is labelled Too hot', () => {
    expect(lookLabel('TOO_HOT')).toBe('Too hot');
  });

  it('splits the Play window and does not count as play', () => {
    const ws = windows([hour(12, 'PLAY'), tooHot(13), hour(14, 'PLAY', ['COMFORT_HOT']), hour(15, 'PLAY')]);
    expect(headline(ws)).toEqual({ verdict: 'PLAY', word: 'Play', range: '14:00–16:00', also: 'Also 12:00–13:00' });
  });

  it.each([
    ['too hot is longest', [12, 13, 14], [18], 'TOO_HOT', 'Too hot', '12:00–15:00', 'Take care 18:00–19:00'],
    ['care is longest', [12], [17, 18], 'CAUTION', 'Take care', '17:00–19:00', 'Too hot 12:00–13:00'],
    ['they touch', [12, 13], [14], 'TOO_HOT', 'Too hot', '12:00–14:00', 'Take care 14:00–15:00'],
    ['too hot twice', [8, 12, 13], [18], 'TOO_HOT', 'Too hot', '12:00–14:00', 'Also 08:00–09:00. Take care 18:00–19:00'],
    ['only too hot', [12, 13], [], 'TOO_HOT', 'Too hot', '12:00–14:00', null],
  ])('names the heat in the headline of a day with nothing to play in: %s', (_, heat, care, verdict, word, range, also) => {
    const ws = windows([...heat.map((h) => tooHot(h)), ...care.map((h) => hour(h, 'CAUTION', ['COURT_DAMP'])), hour(21, 'CANCEL')]);
    expect(headline(ws)).toEqual({ verdict, word, range, also });
  });

  it('says why, apart from the merely hot hours beside it', () => {
    const items = dayStretches([tooHot(12, 34), tooHot(13, 36), hour(14, 'PLAY', ['COMFORT_HOT'], { feelsLikeC: 35 })]);
    expect(items.map((i) => [i.look, i.from / 60, i.to / 60, i.why, i.todo])).toEqual([
      ['TOO_HOT', 12, 14, 'High heat stress, feels like 36°C.', 'Pick a cooler hour.'],
      ['HOT', 14, 15, 'Feels like 35°C.', 'Bring extra water.'],
    ]);
  });

  it('copes without a feels-like', () => {
    expect(dayStretches([hour(12, 'CAUTION', BOTH)])[0].why).toBe('High heat stress.');
  });

  it('names other cautions beside it, and says nothing about the models', () => {
    const [line] = dayStretches([tooHot(12, 35, ['WIND_CAUTION', 'MODEL_DISAGREEMENT', ...BOTH])]);
    expect(line.why).toBe('High heat stress, feels like 35°C. Also strong wind.');
  });

  it('leaves a cancelled hour blamed on what cancelled it', () => {
    const [line] = dayStretches([hour(12, 'CANCEL', [...BOTH, 'COURT_WET'])]);
    expect(line).toMatchObject({ look: 'CANCEL', reason: 'COURT_WET', why: 'Recent rain soaked the court.', todo: '' });
  });
});

describe('UV index', () => {
  const parse = (extra: object) =>
    parseDayOutlook({
      date: DATE,
      pending: false,
      hours: [{ start: `${DATE}T07:00`, end: `${DATE}T08:00`, verdict: 'PLAY', confidence: 90, ...extra }],
    }).hours[0].uvIndex;

  it.each<[string, object, number | null]>([
    ['a number', { uvIndex: 7 }, 7],
    ['zero', { uvIndex: 0 }, 0],
    ['missing', {}, null],
    ['null', { uvIndex: null }, null],
    ['the wrong type', { uvIndex: '7' }, null],
    ['negative', { uvIndex: -1 }, null],
  ])('reads %s', (_, extra, uv) => {
    expect(parse(extra)).toBe(uv);
  });

  const uv = (h: number, uvIndex: number | null) => hour(h, 'PLAY', [], { uvIndex });

  it('spans the hours of UV 3 or more, with the highest', () => {
    const hours = [uv(17, 2), uv(8, 3), uv(7, 2), uv(12, 10), uv(16, 3), uv(13, null)];
    expect(sunProtection(hours)).toEqual({ from: 480, to: 1020, uv: 10 });
  });

  it('is null without an hour of UV 3 or more', () => {
    expect(sunProtection([uv(7, 0), uv(8, 2), uv(9, null)])).toBeNull();
    expect(sunProtection([])).toBeNull();
  });

  it('ignores hours outside the play window', () => {
    expect(sunProtection([uv(6, 5), uv(7, 4)])).toEqual({ from: 420, to: 480, uv: 4 });
  });
});

describe('sunset', () => {
  const parse = (extra: object) => parseDayOutlook({ date: DATE, pending: false, hours: [], ...extra }).sunset;

  it.each<[string, object, string | null]>([
    ['a time', { sunset: '18:45' }, '18:45'],
    ['missing', {}, null],
    ['null', { sunset: null }, null],
    ['not a time', { sunset: '6.45pm' }, null],
    ['the wrong type', { sunset: 1845 }, null],
  ])('reads %s', (_, extra, sunset) => {
    expect(parse(extra)).toBe(sunset);
  });
});

describe('nicestWindow', () => {
  const low = (h: number, extra: Partial<WeatherHour> = {}, reasons: string[] = []) =>
    hour(h, 'PLAY', reasons, { uvIndex: 1, ...extra });
  const late = [low(15, { uvIndex: 4 }), low(16), low(17), low(18), low(19)];

  it('is the hours of low UV from midday, clipped at sunset', () => {
    expect(nicestWindow(late, '18:45')).toEqual({ from: 960, to: 1125 });
  });

  it('takes the last unbroken run', () => {
    const hours = [low(12), low(13), low(14, { uvIndex: 3 }), low(16), low(17), low(18)];
    expect(nicestWindow(hours, '18:45')).toEqual({ from: 960, to: 1125 });
  });

  it('is never before an hour that needs sun protection', () => {
    expect(nicestWindow([low(12), low(13), low(14, { uvIndex: 3 }), low(15, { verdict: 'CANCEL' })], '18:45')).toBeNull();
  });

  it('ignores the morning', () => {
    expect(nicestWindow([low(7), low(8)], '18:45')).toBeNull();
    expect(nicestWindow([low(11), low(12)], '18:45')).toEqual({ from: 720, to: 780 });
  });

  it.each([
    ['wet', low(17, { verdict: 'CANCEL' })],
    ['hot', low(17, {}, ['COMFORT_HOT'])],
    ['missing its UV', low(17, { uvIndex: null })],
  ])('is split by an hour that is %s', (_, broken) => {
    expect(nicestWindow([low(16), broken, low(18), low(19)], '19:30')).toEqual({ from: 1080, to: 1170 });
  });

  it('is split by a gap in the hours', () => {
    expect(nicestWindow([low(14), low(16)], '18:45')).toEqual({ from: 960, to: 1020 });
  });

  it('is null under 60 minutes', () => {
    expect(nicestWindow([low(18)], '18:45')).toBeNull();
  });

  it('is null without a sunset or any UV', () => {
    expect(nicestWindow(late, null)).toBeNull();
    expect(nicestWindow([hour(16, 'PLAY'), hour(17, 'PLAY')], '18:45')).toBeNull();
  });

  it('is null when only hours after sunset are left', () => {
    expect(nicestWindow([low(19), low(20)], '18:45')).toBeNull();
  });
});

describe('updatedLabel', () => {
  const at = '2026-12-14T06:15:03Z'; // 16:15 in Brisbane
  it('shows the Brisbane time, and flags it after an hour', () => {
    expect(updatedLabel(at, Date.parse('2026-12-14T06:40:00Z'))).toBe('Updated 16:15');
    expect(updatedLabel(at, Date.parse('2026-12-14T07:20:00Z'))).toBe('Updated 16:15, may be out of date');
    expect(updatedLabel('soon')).toBeNull();
  });
});
