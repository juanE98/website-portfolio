/**
 * Contract check against real weather API responses. The JSON in tests/fixtures/weather-api was
 * produced by the backend's own OutlookApiHandler (padel-platform, services/weather) with a fixed
 * clock of 16:30 Brisbane on 2026-12-14, 13 stored days per court and the 14th pending. Each file
 * is `{ status, body }`. Regenerate them when the backend's response shape changes.
 *
 * They predate `humidityPct` and `glass`, so they also check that the page works without them.
 * `day-glass.json` is written by hand from the documented contract (services/weather/docs/spec.md).
 */
import React from 'react';
import { readFileSync } from 'fs';
import path from 'path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import PadelWeather from '@/components/PadelWeather/PadelWeather';
import { dayStretches, parseDayOutlook, parseOutlook } from '@/lib/padelWeather';
import type { WeatherHour } from '@/types/padelWeather';

const BASE = 'https://weather.example.com';

const fixture = (name: string): { status: number; body: unknown } =>
  JSON.parse(readFileSync(path.join(__dirname, '../../fixtures/weather-api', `${name}.json`), 'utf8'));

/** Routes a request to the fixture the backend produced for it. */
function route(url: URL): { status: number; body: unknown } {
  const location = url.searchParams.get('location') ?? 'the-gap';
  if (url.pathname === '/outlook') return fixture(location === 'landers-pocket' ? 'outlook-landers' : 'outlook-gap');
  const date = url.pathname.split('/').pop();
  if (location === 'landers-pocket') return fixture('day-landers-tomorrow');
  if (date === '2026-12-14') return fixture('day-gap-today');
  if (date === '2026-12-15') return fixture('day-gap-tomorrow');
  if (date === '2026-12-27') return fixture('day-pending');
  return fixture('day-out-of-range');
}

function mockApi(handler: (url: URL) => { status: number; body: unknown } = route) {
  global.fetch = jest.fn((input: string) => {
    const { status, body } = handler(new URL(input));
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  }) as jest.Mock;
}

const renderPage = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, errorRetryCount: 0 }}>
      <PadelWeather />
    </SWRConfig>,
  );

/** Each stretch of a day as look, reason, first hour and last hour. */
const runs = (hours: WeatherHour[]) => dayStretches(hours).map((s) => [s.look, s.reason, s.from / 60, s.to / 60]);

describe('parsers accept real backend responses', () => {
  it('parses the outlook for each court, including its default', () => {
    for (const name of ['outlook-default', 'outlook-gap', 'outlook-landers']) {
      const outlook = parseOutlook(fixture(name).body);
      expect(outlook.locations.map((l) => l.id)).toEqual(['the-gap', 'landers-pocket']);
      expect(outlook.playHours).toEqual({ start: 420, end: 1320 });
      expect(outlook.days).toHaveLength(14);
      expect(outlook.days[13]).toMatchObject({ pending: true, quality: null, confidence: null });
      expect(outlook.sources[0]).toMatchObject({ attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0' });
      expect(outlook.sources.every((s) => s.url?.startsWith('https://'))).toBe(true);
    }
    expect(parseOutlook(fixture('outlook-default').body).location.id).toBe('the-gap');
    expect(parseOutlook(fixture('outlook-landers').body).location).toEqual({ id: 'landers-pocket', name: 'Landers Pocket' });
  });

  it('parses day responses, and today starts after the current hour', () => {
    const today = parseDayOutlook(fixture('day-gap-today').body);
    expect(today.hours[0].start).toBe('2026-12-14T17:00');
    expect(runs(today.hours)).toEqual([
      ['PLAY', '', 17, 19],
      ['CAUTION', 'GLASS_FOG', 19, 20],
      ['PLAY', '', 20, 22],
    ]);

    const tomorrow = parseDayOutlook(fixture('day-gap-tomorrow').body);
    expect(tomorrow.hours).toHaveLength(15);
    expect(runs(tomorrow.hours)).toEqual([
      ['PLAY', '', 7, 14],
      ['CANCEL', 'RAIN_RISK', 14, 16],
      ['CANCEL', 'COURT_WET', 16, 17],
      ['PLAY', '', 17, 19],
      ['CAUTION', 'GLASS_FOG', 19, 20],
      ['PLAY', '', 20, 22],
    ]);

    expect(parseDayOutlook(fixture('day-pending').body)).toMatchObject({ pending: true, hours: [], confidence: null });
  });

  it('parses humidity and glass when sent, and leaves them null when not', () => {
    const { hours } = parseDayOutlook(fixture('day-glass').body);
    expect(hours.map((h) => [h.humidityPct, h.glass])).toEqual([[98, 'WET'], [91, 'MOIST'], [64, 'DRY'], [null, 'DRY']]);
    expect(hours.map((h) => [h.court, h.courtDryFrom])).toEqual(Array(4).fill(['DRY', null]));
    expect(runs(hours)).toEqual([
      ['CANCEL', 'GLASS_WET', 17, 18],
      ['CAUTION', 'GLASS_FOG', 18, 19],
      ['PLAY', '', 19, 21],
    ]);

    const older = parseDayOutlook(fixture('day-gap-tomorrow').body);
    expect(older.hours.every((h) => h.humidityPct === null && h.glass === null && h.court === null)).toBe(true);
  });
});

describe('the page against real backend responses', () => {
  const original = process.env.NEXT_PUBLIC_WEATHER_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_WEATHER_API_URL = BASE;
    mockApi();
  });

  afterAll(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    else process.env.NEXT_PUBLIC_WEATHER_API_URL = original;
  });

  const headline = (name: string) => screen.findByRole('heading', { level: 2, name });
  const stretches = () => within(screen.getByRole('list', { name: 'The day in order' })).getAllByRole('listitem');
  const pick = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));

  it('shows Landers Pocket, then the other court, then today', async () => {
    renderPage();
    // The Landers Pocket day sample is dated tomorrow.
    await pick('Tuesday 15 December, mixed day');
    expect(await headline('Play 07:00–12:00')).toBeInTheDocument();
    expect(screen.getByText('Tue 15 Dec at Landers Pocket')).toBeInTheDocument();
    expect(stretches()).toHaveLength(2);
    expect(stretches()[0]).toHaveTextContent(/^07:00–12:00\s*Good to play\s*Up to 31°, 5% rain$/);
    expect(stretches()[1]).toHaveTextContent(/^12:00–22:00\s*Take care\s*Wind 22 km\/h, gusts 34 km\/h\./);

    expect(within(screen.getByRole('group', { name: 'Day' })).getAllByRole('button')).toHaveLength(14);
    expect(screen.getByText(/\(CC BY 4\.0\)/)).toBeInTheDocument();
    expect(screen.getByText(/Updated 16:15/)).toBeInTheDocument();

    await pick('The Gap');
    expect(await headline('Play 07:00–14:00')).toBeInTheDocument();
    expect(stretches()).toHaveLength(6);
    expect(stretches()[1]).toHaveTextContent(/^14:00–16:00\s*Avoid\s*82% chance of rain, up to 4\.2 mm\./);
    expect(stretches()[4]).toHaveTextContent(/^19:00–20:00\s*Take care\s*Humid air\. Models disagree\./);

    await pick('Today, Monday 14 December, good day');
    expect(await headline('Play 17:00–19:00')).toBeInTheDocument();
    expect(screen.getByText('Today at The Gap')).toBeInTheDocument();
    expect(screen.getByText(/^Also 20:00–22:00\. Forecast confidence \d+%\.$/)).toBeInTheDocument();
  });

  it('names wet glass as the reason for a cancelled hour', async () => {
    mockApi((url) => (url.pathname === '/outlook' ? route(url) : fixture('day-glass')));
    renderPage();
    await pick('The Gap');
    await screen.findByText('Today at The Gap');
    expect((await screen.findAllByRole('listitem'))[0]).toHaveTextContent(/^17:00–18:00\s*Avoid\s*Condensation on the glass\./);
    expect(screen.queryByText(/Forecast models disagree|Uncertain forecast/)).not.toBeInTheDocument();
  });

  it('handles the backend’s 503 and 400 bodies', async () => {
    mockApi(() => fixture('not-ready'));
    const { unmount } = renderPage();
    expect(await screen.findByText('Check back in a few minutes.')).toBeInTheDocument();
    unmount();

    mockApi((url) => (url.pathname === '/outlook' ? route(url) : fixture('day-out-of-range')));
    renderPage();
    expect(await screen.findByText('Couldn’t load this day.', { selector: 'p:not([role])' })).toBeInTheDocument();
  });
});
