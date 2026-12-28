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
import { parseDayOutlook, parseOutlook, playableHours, timeline, watchList } from '@/lib/padelWeather';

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
    const slots = timeline(playableHours(today.hours), true);
    expect(slots.filter((s) => s.past).map((s) => s.start / 60)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);

    const tomorrow = parseDayOutlook(fixture('day-gap-tomorrow').body);
    expect(tomorrow.hours).toHaveLength(15);
    expect(watchList(tomorrow.hours).map((w) => w.title)).toEqual(['Rain', 'Court wet', 'Glass may fog']);

    expect(parseDayOutlook(fixture('day-pending').body)).toMatchObject({ pending: true, hours: [], confidence: null });
  });

  it('parses humidity and glass when sent, and leaves them null when not', () => {
    const { hours } = parseDayOutlook(fixture('day-glass').body);
    expect(hours.map((h) => [h.humidityPct, h.glass])).toEqual([[98, 'WET'], [91, 'MOIST'], [64, 'DRY'], [null, 'DRY']]);
    expect(hours.map((h) => [h.court, h.courtDryFrom])).toEqual(Array(4).fill(['DRY', null]));
    expect(watchList(hours).map((w) => w.title)).toEqual(['Glass wet', 'Glass may fog']);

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

  it('shows today, then tomorrow, then the other court', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'The Gap' }));
    expect(await screen.findByRole('heading', { name: 'Play 17:00–19:00' })).toBeInTheDocument();
    expect(screen.getByText('Also 20:00–22:00')).toBeInTheDocument();
    expect(screen.getByText('16:00, already past')).toBeInTheDocument();
    expect(screen.getByText('Humid air. Models disagree.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/\(CC BY 4\.0\)/)).toBeInTheDocument();
    expect(screen.getByText(/Updated 16:15/)).toBeInTheDocument();

    const strip = screen.getByRole('group', { name: 'Day' });
    expect(within(strip).getAllByRole('button')).toHaveLength(14);
    fireEvent.click(within(strip).getByRole('button', { name: 'Tuesday 15 December, good day' }));
    expect(await screen.findByRole('heading', { name: 'Play 07:00–14:00' })).toBeInTheDocument();
    // Only the foggy glass gets a card; the rained-out hours say why when picked.
    expect(within(screen.getByRole('region', { name: 'Things to watch' })).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '14:00, CANCEL' }));
    expect(screen.getByText('82% chance of rain, up to 4.2 mm.', { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Landers Pocket' }));
    expect(await screen.findByRole('heading', { name: 'Play 07:00–12:00' })).toBeInTheDocument();
    expect(screen.getByText('Wind 22 km/h, gusts 34 km/h.', { exact: false })).toBeInTheDocument();
  });

  it('names wet glass as the reason for a cancelled hour', async () => {
    mockApi((url) => (url.pathname === '/outlook' ? route(url) : fixture('day-glass')));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'The Gap' }));
    fireEvent.click(await screen.findByRole('button', { name: '17:00, CANCEL' }));
    expect(screen.getByText('Condensation on the glass.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Uncertain forecast')).not.toBeInTheDocument();
  });

  it('handles the backend’s 503 and 400 bodies', async () => {
    mockApi(() => fixture('not-ready'));
    const { unmount } = renderPage();
    expect(await screen.findByText('Check back in a few minutes.')).toBeInTheDocument();
    unmount();

    mockApi((url) => (url.pathname === '/outlook' ? route(url) : fixture('day-out-of-range')));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'The Gap' }));
    expect(await screen.findByText('Couldn’t load this day.', { selector: 'p:not([role])' })).toBeInTheDocument();
  });
});
