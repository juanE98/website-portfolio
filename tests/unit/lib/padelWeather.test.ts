import {
  dayLabel,
  dayStretches,
  defaultHour,
  headline,
  lookOf,
  mainReason,
  OutlookError,
  parseDayOutlook,
  parseOutlook,
  timeline,
  updatedLabel,
  watchList,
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

describe('timeline', () => {
  it('has one slot per hour from 07:00 to 21:00', () => {
    const slots = timeline([], false);
    expect(slots).toHaveLength(15);
    expect(slots[0].start).toBe(7 * 60);
    expect(slots[14].start).toBe(21 * 60);
  });

  it('marks hours before the first returned one as past, only today', () => {
    const hours = [hour(16, 'PLAY'), hour(17, 'CAUTION')];
    const today = timeline(hours, true);
    expect(today.find((s) => s.start === 15 * 60)).toEqual({ start: 900, verdict: null, look: null, past: true });
    expect(today.find((s) => s.start === 17 * 60)?.verdict).toBe('CAUTION');
    expect(today.find((s) => s.start === 18 * 60)?.past).toBe(false);
    expect(timeline(hours, false).some((s) => s.past)).toBe(false);
    expect(timeline([], true).every((s) => s.past)).toBe(true);
  });

  it('ignores hours outside the play window', () => {
    expect(timeline([hour(6, 'CANCEL'), hour(22, 'CANCEL')], false).every((s) => s.verdict === null)).toBe(true);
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
    expect(headline(windows(day))).toEqual({ verdict: 'PLAY', text: 'Play 07:00–10:00', also: 'Also 11:00–12:00' });
  });

  it('names the longest caution window when nothing is clear to play', () => {
    const ws = windows([hour(7, 'CAUTION'), hour(9, 'CANCEL'), hour(12, 'CAUTION'), hour(13, 'CAUTION'), hour(20, 'CAUTION')]);
    expect(headline(ws)).toEqual({ verdict: 'CAUTION', text: 'Caution 12:00–14:00', also: 'Also 07:00–08:00, 20:00–21:00' });
  });

  it('falls back when nothing is playable', () => {
    expect(headline(windows([hour(7, 'CANCEL')])).text).toBe('Not a playing day');
    expect(headline([]).text).toBe('Not a playing day');
  });
});

describe('defaultHour', () => {
  const at = (...hours: WeatherHour[]) => defaultHour(windows(hours));

  it('starts the play window the headline names', () => {
    expect(at(hour(7, 'CAUTION'), hour(8, 'CAUTION'), hour(9, 'CAUTION'), hour(10, 'PLAY'), hour(12, 'PLAY'), hour(13, 'PLAY'))).toBe(720);
  });

  it('takes the longest caution window on a caution-only day, earliest on ties', () => {
    expect(at(hour(7, 'CANCEL'), hour(8, 'CAUTION'), hour(10, 'CAUTION'), hour(11, 'CAUTION'))).toBe(600);
    expect(at(hour(9, 'CAUTION'), hour(7, 'CAUTION'))).toBe(420);
  });

  it('takes the first hour on a cancel-only day, and nothing without hours', () => {
    expect(at(hour(9, 'CANCEL'), hour(12, 'CANCEL'), hour(13, 'CANCEL'))).toBe(540);
    expect(at()).toBeNull();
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
    expect(dayStretches([hour(7, 'PLAY', ['MODEL_DISAGREEMENT'])])).toMatchObject([{ title: '', why: '', todo: '' }]);
  });

  it('is empty without hours', () => {
    expect(dayStretches([])).toEqual([]);
  });
});

describe('watchList', () => {
  it('groups runs by verdict and main reason, with the worst numbers', () => {
    const items = watchList([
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
    expect(items.map((i) => [i.look, i.title, i.from / 60, i.to / 60, i.why, i.todo])).toEqual([
      ['CAUTION', 'Rain', 13, 14, '35% chance of rain, up to 0.4 mm.', 'Have a backup time.'],
      ['CANCEL', 'Rain', 14, 16, '80% chance of rain, up to 4.2 mm.', 'Don’t play.'],
      ['CANCEL', 'Court wet', 16, 17, 'Recent rain soaked the court.', 'Don’t play.'],
      ['CAUTION', 'Court damp', 17, 18, 'Still drying after rain.', 'Check the court first.'],
      ['CAUTION', 'Strong wind', 19, 20, 'Wind 14 km/h, gusts 32 km/h.', 'Take care, and keep lobs low.'],
      ['HOT', 'Hot', 20, 21, 'Feels like 35°C.', 'Playable. Bring extra water.'],
    ]);
  });

  it('says when models disagree beside a low rain chance', () => {
    const [item] = watchList([hour(9, 'CAUTION', ['RAIN_RISK', 'MODEL_DISAGREEMENT'], { rainPct: 15 })]);
    expect(item.why).toBe('15% chance of rain. Models disagree.');
  });

  it('shows average wind, which can cancel on its own, beside gusts under their limit', () => {
    expect(watchList([hour(9, 'CANCEL', ['WIND_CANCEL'], { windKmh: 32, gustKmh: 40 })])[0].why).toBe('Wind 32 km/h, gusts 40 km/h.');
    expect(watchList([hour(9, 'CANCEL', ['WIND_CANCEL'], { gustKmh: 50 })])[0].why).toBe('Gusts 50 km/h.');
  });

  it('says why the engine raised a low raw rain chance', () => {
    const [card] = watchList([hour(9, 'CAUTION', ['RAIN_RISK', 'ONSHORE_FLOW', 'WETTER_TREND'], { rainPct: 28 })]);
    expect(card.why).toBe('28% chance of rain. Onshore showers likely. Trending wetter.');
  });

  it('names rain on the glass, after a wet or damp court', () => {
    const [card] = watchList([hour(7, 'CAUTION', ['GLASS_RAIN', 'WIND_OK'])]);
    expect(card).toMatchObject({ title: 'Glass damp from rain', todo: 'Wipe the glass first.' });
    expect(mainReason(hour(7, 'CAUTION', ['GLASS_RAIN', 'COURT_DAMP']))).toBe('COURT_DAMP');
  });

  it('shows wet glass under its own title, ahead of caution-level reasons', () => {
    const [card] = watchList([hour(7, 'CANCEL', ['RAIN_RISK', 'COURT_DAMP', 'WIND_OK', 'GLASS_WET'], { rainPct: 35 })]);
    expect(card).toMatchObject({ title: 'Glass wet', why: 'Condensation on the glass.', todo: 'Don’t play.' });
  });

  it('uses plain text when the numbers are missing', () => {
    expect(watchList([hour(9, 'CANCEL', ['WIND_CANCEL'])])[0].why).toBe('Strong wind.');
  });

  it('falls back to an uncertain forecast for unknown reasons', () => {
    const h = hour(10, 'CAUTION', ['ENSEMBLE_UNAVAILABLE', 'SOMETHING_NEW']);
    expect(mainReason(h)).toBe('UNCERTAIN');
    expect(watchList([h])[0]).toMatchObject({ title: 'Uncertain forecast', why: 'Forecasts disagree.' });
  });

  it('is empty on a clear day', () => {
    expect(watchList([hour(7, 'PLAY')])).toEqual([]);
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

  it('puts the look on the hour bar beside the verdict', () => {
    const slots = timeline([hour(7, 'PLAY'), hot(8), hour(9, 'CAUTION', HEAT)], false);
    expect(slots.slice(0, 4).map((s) => [s.verdict, s.look])).toEqual([
      ['PLAY', 'PLAY'],
      ['PLAY', 'HOT'],
      ['CAUTION', 'HOT'],
      [null, null],
    ]);
  });

  it('makes one card for back-to-back hot hours, with the highest feels-like', () => {
    const items = watchList([hot(12, 34), hot(13, 36), hot(14, 35), hour(15, 'PLAY'), hot(16, 34)]);
    const card = { look: 'HOT', reason: 'COMFORT_HOT', title: 'Hot', todo: 'Playable. Bring extra water.' };
    expect(items).toMatchObject([
      { ...card, from: 720, to: 900, why: 'Feels like 36°C.' },
      { ...card, from: 960, to: 1020, why: 'Feels like 34°C.' },
    ]);
  });

  it('uses only the heat copy, whatever else a playable hour lists', () => {
    const [card, ...rest] = watchList([hot(12, 35, ['RAIN_RISK', 'COMFORT_HOT', 'MODEL_DISAGREEMENT'])]);
    expect(rest).toEqual([]);
    expect(card).toMatchObject({ reason: 'COMFORT_HOT', title: 'Hot', why: 'Feels like 35°C.' });
  });

  it('names a caution beside the heat', () => {
    const [card] = watchList([hour(12, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { feelsLikeC: 36 })]);
    expect(card).toMatchObject({ look: 'HOT', title: 'Hot', why: 'Feels like 36°C. Also strong wind.', todo: 'Playable. Bring extra water.' });
  });

  it('calls a rain caution beside the heat a risk, not rain', () => {
    const [card] = watchList([hour(12, 'CAUTION', ['RAIN_RISK', 'COMFORT_HOT'], { feelsLikeC: 36 })]);
    expect(card.why).toBe('Feels like 36°C. Also rain risk.');
  });

  it('keeps one card across hot hours, naming each caution once', () => {
    const items = watchList([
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
    const [card] = watchList([hour(13, 'CAUTION', [...HEAT, 'WETTER_TREND', 'MODEL_DISAGREEMENT'], { feelsLikeC: 35 })]);
    expect(card).toMatchObject({ look: 'HOT', why: 'Feels like 35°C.' });
  });

  it('counts hot hours as play, in the headline and the first hour shown', () => {
    const ws = windows([hour(12, 'PLAY'), hot(13), hour(14, 'PLAY')]);
    expect(headline(ws)).toEqual({ verdict: 'PLAY', text: 'Play 12:00–15:00', also: null });
    expect(defaultHour(ws)).toBe(720);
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
    expect(timeline(hours, false).map((s) => s.look)).toEqual(Array(15).fill('HOT'));
    expect(headline(windows(hours))).toEqual({ verdict: 'PLAY', text: 'Play 07:00–22:00', also: null });
  });

  it('turns red only for the hour rain cancels, and says rain', () => {
    const hours = PLAY_STARTS.map((h) =>
      h === 14 ? hour(h, 'CANCEL', ['RAIN_RISK', 'COMFORT_HOT'], { rainPct: 85 }) : hotHour(h),
    );
    expect(timeline(hours, false).filter((s) => s.look === 'CANCEL').map((s) => s.start)).toEqual([14 * 60]);
    expect(watchList(hours).filter((i) => i.look === 'CANCEL')).toMatchObject([{ title: 'Rain', from: 840, to: 900 }]);
    expect(headline(windows(hours))).toEqual({ verdict: 'PLAY', text: 'Play 07:00–14:00', also: 'Also 15:00–22:00' });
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
