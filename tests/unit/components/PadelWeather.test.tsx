import React, { useEffect } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { SWRConfig, useSWRConfig } from 'swr';
import PadelWeather from '@/components/PadelWeather/PadelWeather';

const BASE = 'https://weather.example.com';
const TODAY = '2026-12-15';
const TOMORROW = '2026-12-16';
const PENDING = '2026-12-17';

const COURTS = [
  { id: 'the-gap', name: 'The Gap' },
  { id: 'landers-pocket', name: 'Landers Pocket' },
];

const summary = (date: string, quality: string | null, pending = false) => ({
  date,
  pending,
  quality,
  counts: { PLAY: 10, CAUTION: 3, CANCEL: 2 },
  confidence: pending ? null : 84,
});

function outlookFor(location: string, firstDay = TODAY) {
  const days = [TODAY, TOMORROW, PENDING].filter((d) => d >= firstDay);
  return {
    updatedAt: '2026-12-15T02:00:00Z',
    location: COURTS.find((c) => c.id === location),
    locations: COURTS,
    playHours: { start: '07:00', end: '22:00' },
    days: days.map((d) => (d === PENDING ? summary(d, null, true) : summary(d, d === TODAY ? 'GOOD' : 'POOR'))),
    sources: [
      { name: 'Open-Meteo', url: 'https://open-meteo.com/', attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0' },
      { name: 'Bureau of Meteorology observations', url: 'http://www.bom.gov.au/' },
      { name: 'WeatherNext', url: 'https://example.com/terms', notice: 'Experimental data, accessed through BigQuery.' },
    ],
  };
}

const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
const cell = (date: string, h: number, verdict: string, reasons: string[] = [], extra = {}) => ({
  start: `${date}T${hh(h)}`,
  end: `${date}T${hh(h + 1)}`,
  verdict,
  score: 70,
  confidence: 84,
  reasons,
  ...extra,
});

/** Today at Landers Pocket starts at 16:00 because earlier hours have passed. */
function dayFor(location: string, date: string) {
  let hours;
  if (location === 'the-gap') hours = [cell(date, 7, 'CAUTION', ['WIND_CAUTION'], { gustKmh: 33 })];
  else if (date === TODAY)
    hours = [cell(date, 16, 'PLAY'), cell(date, 17, 'PLAY'), cell(date, 18, 'CAUTION', ['WIND_CAUTION'], { gustKmh: 31 }), cell(date, 19, 'PLAY')];
  else hours = [cell(date, 7, 'CANCEL', ['RAIN_RISK'], { rainPct: 80, rainMm: 3.1 })];
  return {
    location: COURTS.find((c) => c.id === location),
    date,
    pending: date === PENDING,
    confidence: 84,
    hours: date === PENDING ? [] : hours,
  };
}

type Handler = (url: URL) => { status: number; body: unknown };

const api: Handler = (url) => {
  const location = url.searchParams.get('location') ?? 'the-gap';
  if (url.pathname === '/outlook') return { status: 200, body: outlookFor(location) };
  return { status: 200, body: dayFor(location, url.pathname.split('/').pop()!) };
};

function mockApi(handler: Handler = api) {
  global.fetch = jest.fn((input: string) => {
    const { status, body } = handler(new URL(input));
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  }) as jest.Mock;
}

/** SWR's mutate for the page's cache, to force a background refresh. */
let revalidate: (key: string) => Promise<unknown>;
function GrabMutate() {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    revalidate = (key) => mutate(key).catch(() => undefined);
  }, [mutate]);
  return null;
}

const renderPage = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, errorRetryCount: 0 }}>
      <GrabMutate />
      <PadelWeather />
    </SWRConfig>,
  );

/** Visible notices, not the screen-reader status line that repeats them. */
const notice = (text: string) => screen.findByText(text, { selector: 'p:not([role])' });

const dayRow = () => screen.getByRole('group', { name: 'Day' });
const rowDay = (name: RegExp) => within(dayRow()).getByRole('button', { name });

describe('PadelWeather', () => {
  const original = process.env.NEXT_PUBLIC_WEATHER_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_WEATHER_API_URL = BASE;
    mockApi();
  });

  afterAll(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    else process.env.NEXT_PUBLIC_WEATHER_API_URL = original;
  });

  it('says so when no API is configured', async () => {
    delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    renderPage();
    expect(await notice('Court weather isn’t connected yet.')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('shows today: the best window, past hours, things to watch and sources', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Play 16:00–18:00' })).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook?location=landers-pocket`);
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook/${TODAY}?location=landers-pocket`);
    expect(screen.getByText('Also 19:00–20:00')).toBeInTheDocument();
    expect(screen.getByText('07:00, already past')).toBeInTheDocument();
    expect(screen.getByText('16:00, PLAY')).toBeInTheDocument();
    expect(screen.getByText('20:00, no forecast')).toBeInTheDocument();
    expect(cards()).toHaveLength(1);
    expect(screen.getByText(/Today at Landers Pocket/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Strong wind' })).toBeInTheDocument();
    expect(screen.getByText('18:00–19:00')).toBeInTheDocument();
    expect(screen.getByText('Gusts 31 km/h.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('84% confidence')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Play 16:00–18:00');

    const credit = screen.getByRole('link', { name: 'Weather data by Open-Meteo.com' });
    expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
    // An http source is credited as text, never linked.
    expect(screen.queryByRole('link', { name: 'Bureau of Meteorology observations' })).not.toBeInTheDocument();
    expect(screen.getByText(/Bureau of Meteorology observations/)).toBeInTheDocument();
    expect(screen.getByText(/\(CC BY 4\.0\)/)).toBeInTheDocument();
    expect(screen.getByText(/Experimental data, accessed through BigQuery\./)).toBeInTheDocument();
  });

  const hourButton = (name: string) => screen.getByRole('button', { name });
  const cards = () => within(screen.getByRole('region', { name: 'Things to watch' })).getAllByRole('listitem');
  const detail = () => screen.getByRole('group', { name: 'Selected hour' });
  const loaded = () => screen.findByRole('heading', { name: /^Play / });

  /** Today at Landers Pocket with the given hours. */
  const todayWith = (hours: ReturnType<typeof cell>[]) =>
    mockApi((url) =>
      url.pathname.endsWith(TODAY) ? { status: 200, body: { ...dayFor('landers-pocket', TODAY), hours } } : api(url),
    );

  it('shows the headline window’s first hour, then the numbers of a clicked one', async () => {
    const numbers = { rainPct: 5, rainMm: 0, windKmh: 12, gustKmh: 20, tempC: 27, feelsLikeC: 29 };
    todayWith([cell(TODAY, 16, 'PLAY'), cell(TODAY, 17, 'PLAY', [], numbers)]);
    renderPage();
    await loaded();
    expect(hourButton('16:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
    expect(hourButton('07:00, already past')).toBeDisabled();
    expect(hourButton('20:00, no forecast')).toBeDisabled();

    fireEvent.click(hourButton('17:00, PLAY'));
    expect(hourButton('17:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
    for (const text of ['17:00–18:00', 'Good to play', 'Rain5%none expected', 'Temp27°feels 29°']) {
      expect(detail()).toHaveTextContent(text);
    }
  });

  const tiles = () => within(detail()).getAllByRole('term').map((t) => t.textContent);

  it('shows glass, court, rain and temperature tiles', async () => {
    const extra = { humidityPct: 64, rainPct: 5, rainMm: 4.2, tempC: 27 };
    todayWith([
      cell(TODAY, 16, 'PLAY', [], { ...extra, glass: 'DRY', court: 'DRY' }),
      cell(TODAY, 17, 'CAUTION', ['COURT_DAMP'], { ...extra, glass: 'MOIST', court: 'DAMP', courtDryFrom: '19:00' }),
      cell(TODAY, 18, 'CANCEL', ['COURT_WET'], { glass: 'WET', court: 'WET' }),
    ]);
    renderPage();
    await loaded();
    expect(tiles()).toEqual(['Glass', 'Court', 'Rain', 'Temp']);
    expect(detail()).toHaveTextContent('GlassDry64% humidityCourtDrygood to play onRain5%up to 4.2 mm');
    expect(detail()).not.toHaveTextContent(/dry by|still drying/);

    fireEvent.click(hourButton('17:00, CAUTION'));
    expect(detail()).toHaveTextContent('GlassMoist64% humidityCourtDampdry by about 19:00');

    fireEvent.click(hourButton('18:00, CANCEL'));
    // No dry time, so no estimate; no humidity, so no second line on the glass.
    expect(detail()).toHaveTextContent('GlassWetCourtWetstill drying');
    expect(detail()).not.toHaveTextContent(/about|humidity/);
  });

  it('leaves Glass and Court out when the API does not send them', async () => {
    renderPage();
    await loaded();
    expect(tiles()).toEqual(['Rain', 'Temp']);
  });

  it('gives the reason under the time for caution and cancel hours only', async () => {
    renderPage();
    await loaded();
    expect(detail()).not.toHaveTextContent('Gusts 31 km/h.');
    fireEvent.click(hourButton('18:00, CAUTION'));
    expect(within(detail()).getByText('Gusts 31 km/h.')).toBeInTheDocument();
    fireEvent.click(hourButton('19:00, PLAY'));
    expect(detail()).not.toHaveTextContent('Gusts 31 km/h.');
    expect(within(detail()).getByText('Nothing to watch.')).toBeInTheDocument();
  });

  it('marks the chosen day in the strip', async () => {
    renderPage();
    await loaded();
    expect(within(dayRow()).getAllByRole('button')).toHaveLength(3);
    expect(rowDay(/15 December/)).toHaveAccessibleName('Today, Tuesday 15 December, good day');
    expect(rowDay(/15 December/)).toHaveTextContent('Today15');
    expect(rowDay(/15 December/)).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(rowDay(/16 December, poor day/));
    expect(rowDay(/16 December/)).toHaveTextContent('Wed16');
    expect(rowDay(/16 December/)).toHaveAttribute('aria-pressed', 'true');
    expect(rowDay(/15 December/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('moves between hours with the arrow keys, skipping missing ones', async () => {
    todayWith([cell(TODAY, 16, 'PLAY'), cell(TODAY, 18, 'PLAY')]);
    renderPage();
    await loaded();
    fireEvent.keyDown(hourButton('16:00, PLAY'), { key: 'ArrowRight' });
    expect(hourButton('18:00, PLAY')).toHaveFocus();
    expect(hourButton('18:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(hourButton('18:00, PLAY'), { key: 'ArrowLeft' });
    expect(hourButton('16:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
  });

  it('highlights a watch card’s hours until it is toggled off or an hour is picked', async () => {
    renderPage();
    await loaded();
    const card = screen.getByRole('button', { name: 'Strong wind' });

    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(hourButton('18:00, CAUTION')).toHaveAttribute('aria-pressed', 'true');
    expect(hourButton('18:00, CAUTION')).not.toHaveClass('dim');
    expect(hourButton('16:00, PLAY')).toHaveClass('dim');

    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'false');
    expect(hourButton('16:00, PLAY')).not.toHaveClass('dim');

    fireEvent.click(card);
    fireEvent.click(hourButton('17:00, PLAY'));
    expect(card).toHaveAttribute('aria-pressed', 'false');
    expect(hourButton('16:00, PLAY')).not.toHaveClass('dim');
  });

  it('forgets the selected hour and highlighted card when the day changes', async () => {
    renderPage();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Strong wind' }));
    fireEvent.click(rowDay(/16 December/));
    await screen.findByRole('heading', { name: 'Not a playing day' });
    fireEvent.click(rowDay(/15 December/));
    await loaded();
    expect(screen.getByRole('button', { name: 'Strong wind' })).toHaveAttribute('aria-pressed', 'false');
    expect(hourButton('16:00, PLAY')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(hourButton('17:00, PLAY'));
    fireEvent.click(rowDay(/16 December/));
    fireEvent.click(rowDay(/15 December/));
    expect(hourButton('16:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the hour bar in place, flat, while another day loads', async () => {
    renderPage();
    await loaded();
    const bar = screen.getByRole('list', { name: 'Hour by hour' });
    const seven = hourButton('07:00, already past');

    let release: () => void = () => undefined;
    global.fetch = jest.fn(
      (input: string) =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true, status: 200, json: () => Promise.resolve(api(new URL(input)).body) });
        }),
    ) as jest.Mock;
    fireEvent.click(rowDay(/16 December/));

    expect(screen.getByRole('status')).toHaveTextContent('Loading the day…');
    expect(screen.getByRole('list', { name: 'Hour by hour' })).toBe(bar);
    expect(within(bar).getAllByRole('button')).toHaveLength(15);
    for (const button of within(bar).getAllByRole('button')) expect(button).toBeDisabled();
    expect(hourButton('07:00, loading')).toBe(seven);
    expect(screen.queryByRole('group', { name: 'Selected hour' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Things to watch' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^Play / })).not.toBeInTheDocument();

    await act(async () => release());
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toBeInTheDocument();
    expect(hourButton('07:00, CANCEL')).toBe(seven);
  });

  it('does not mark today as past while it loads', async () => {
    const answer = global.fetch;
    global.fetch = jest.fn((input: string) =>
      new URL(input).pathname === '/outlook' ? answer(input) : new Promise(() => {}),
    ) as jest.Mock;
    renderPage();
    expect(await screen.findByRole('button', { name: '07:00, loading' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /already past/ })).not.toBeInTheDocument();
  });

  it('falls back to the default hour when a refresh removes the selected one', async () => {
    renderPage();
    await loaded();
    fireEvent.click(hourButton('19:00, PLAY'));

    todayWith([cell(TODAY, 16, 'PLAY'), cell(TODAY, 17, 'PLAY')]);
    await act(async () => {
      await revalidate(`${BASE}/outlook/${TODAY}?location=landers-pocket`);
    });
    expect(detail()).toHaveTextContent('16:00–17:00');
    expect(hourButton('16:00, PLAY')).toHaveAttribute('aria-pressed', 'true');
  });

  it('says when today has no playing hours left', async () => {
    mockApi((url) => {
      const location = url.searchParams.get('location') ?? 'the-gap';
      if (url.pathname === '/outlook') {
        const body = outlookFor(location);
        body.days[0] = { ...body.days[0], quality: null, confidence: null, counts: { PLAY: 0, CAUTION: 0, CANCEL: 0 } };
        return { status: 200, body };
      }
      const date = url.pathname.split('/').pop()!;
      return { status: 200, body: date === TODAY ? { ...dayFor(location, date), confidence: null, hours: [] } : dayFor(location, date) };
    });
    renderPage();
    expect(await notice('No playing hours left today.')).toBeInTheDocument();
    expect(within(dayRow()).getByRole('button', { name: 'Today, Tuesday 15 December, no hours left' })).toBeInTheDocument();
  });

  it('shows a hot but playable hour with its own label, icon and wording', async () => {
    todayWith([
      cell(TODAY, 12, 'PLAY', [], { tempC: 29, feelsLikeC: 31 }),
      cell(TODAY, 13, 'PLAY', ['WIND_OK', 'COMFORT_HOT'], { tempC: 33, feelsLikeC: 36 }),
    ]);
    renderPage();
    // The headline counts it as play.
    expect(await screen.findByRole('heading', { name: 'Play 12:00–14:00' })).toHaveClass('play');

    expect(hourButton('12:00, PLAY').querySelector('svg')).toBeNull();
    expect(within(detail()).getByText('29')).not.toHaveClass('hot');
    const hot = hourButton('13:00, hot but playable');
    expect(hot).toHaveClass('hot');
    expect(hot.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(hot);
    expect(detail()).toHaveClass('hot');
    expect(within(detail()).getByText('Hot but playable')).toBeInTheDocument();
    expect(within(detail()).getByText('Feels like 36°C.')).toBeInTheDocument();
    expect(within(detail()).getByText('33')).toHaveClass('value', 'hot');

    expect(cards()).toHaveLength(1);
    const [card] = cards();
    expect(card).toHaveClass('hot');
    expect(card).toHaveTextContent('HotHot but playable13:00–14:00Feels like 36°C. Bring extra water.');
  });

  it('quotes a hot hour’s own feels-like under its time, and the run’s highest on the card', async () => {
    todayWith([
      cell(TODAY, 12, 'PLAY', ['COMFORT_HOT'], { tempC: 33, feelsLikeC: 36 }),
      cell(TODAY, 13, 'PLAY', ['COMFORT_HOT'], { tempC: 35, feelsLikeC: 38 }),
    ]);
    renderPage();
    await screen.findByRole('heading', { name: 'Play 12:00–14:00' });
    expect(within(detail()).getByText('Feels like 36°C.')).toBeInTheDocument();
    expect(cards()[0]).toHaveTextContent('HotHot but playable12:00–14:00Feels like 38°C.');

    fireEvent.click(hourButton('13:00, hot but playable'));
    expect(within(detail()).getByText('Feels like 38°C.')).toBeInTheDocument();
  });

  it('lists HOT second in the legend, with the sun icon', async () => {
    renderPage();
    await loaded();
    const entry = screen.getByText('Hot but playable');
    expect(entry.querySelector('svg')).toBeInTheDocument();
    expect(entry.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(entry.parentElement).toHaveTextContent('Good to play Hot but playable Take care Avoid');
  });

  it('shows a hot hour with a caution as hot and playable, and names the caution', async () => {
    todayWith([cell(TODAY, 16, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { gustKmh: 50, tempC: 32, feelsLikeC: 35 })]);
    renderPage();
    await screen.findByRole('heading', { name: 'Play 16:00–17:00' });

    expect(hourButton('16:00, hot but playable')).toHaveClass('hot');
    expect(within(detail()).getByText('Hot but playable')).toBeInTheDocument();
    expect(within(detail()).getByText('Feels like 35°C. Also strong wind.')).toBeInTheDocument();
    const [card] = cards();
    expect(card).toHaveClass('hot');
    expect(card).toHaveTextContent('HotHot but playable16:00–17:00Feels like 35°C. Also strong wind. Bring extra water.');
  });

  it('names the caution hours, and cards only those, on a mostly cancelled day', async () => {
    const wet = Array.from({ length: 14 }, (_, i) => cell(TODAY, 7 + i, 'CANCEL', ['COURT_WET']));
    todayWith([...wet, cell(TODAY, 21, 'CAUTION', ['COURT_DAMP'])]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Take care 21:00–22:00' })).toHaveClass('caution');
    expect(cards()).toHaveLength(1);
    expect(cards()[0]).toHaveTextContent('Court dampTake care21:00–22:00');

    // A red hour has no card, but still says why when picked.
    fireEvent.click(hourButton('07:00, CANCEL'));
    expect(within(detail()).getByText('Recent rain soaked the court.')).toBeInTheDocument();
  });

  it('leaves the cards out, rather than saying all clear, when only cancelled hours are flagged', async () => {
    todayWith([cell(TODAY, 16, 'CANCEL', ['RAIN_RISK'], { rainPct: 80 })]);
    renderPage();
    await screen.findByRole('heading', { name: 'Not a playing day' });
    expect(screen.queryByRole('region', { name: 'Things to watch' })).not.toBeInTheDocument();
    expect(screen.queryByText('Clear all day.')).not.toBeInTheDocument();
    expect(within(detail()).getByText('80% chance of rain.')).toBeInTheDocument();
  });

  it('quotes a red hour’s own figures, not the worst of its neighbours', async () => {
    todayWith([
      cell(TODAY, 16, 'CANCEL', ['RAIN_RISK'], { rainPct: 75, rainMm: 1 }),
      cell(TODAY, 17, 'CANCEL', ['RAIN_RISK'], { rainPct: 90, rainMm: 6 }),
    ]);
    renderPage();
    await screen.findByRole('heading', { name: 'Not a playing day' });
    expect(within(detail()).getByText('75% chance of rain, up to 1 mm.')).toBeInTheDocument();
    fireEvent.click(hourButton('17:00, CANCEL'));
    expect(within(detail()).getByText('90% chance of rain, up to 6 mm.')).toBeInTheDocument();
  });

  it('says a clear day is clear', async () => {
    todayWith([cell(TODAY, 16, 'PLAY')]);
    renderPage();
    await loaded();
    expect(screen.getByText('Clear all day.')).toBeInTheDocument();
  });

  it('falls back to the court the API picks when it no longer has the default one', async () => {
    mockApi((url) => (url.searchParams.get('location') === 'landers-pocket' ? { status: 400, body: { error: 'unknown location' } } : api(url)));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Take care 07:00–08:00' })).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook`);
    expect(screen.getByRole('button', { name: 'The Gap' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches court', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Play 16:00–18:00' });
    fireEvent.click(screen.getByRole('button', { name: 'The Gap' }));
    expect(screen.getByRole('button', { name: 'The Gap' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('heading', { name: 'Take care 07:00–08:00' })).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook?location=the-gap`);
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook/${TODAY}?location=the-gap`);
    expect(screen.getByText(/Today at The Gap/)).toBeInTheDocument();
  });

  it('picks another day from the strip, with each day’s quality', async () => {
    renderPage();
    await loaded();
    expect(rowDay(/17 December/)).toHaveAccessibleName('Thursday 17 December, not forecast yet');

    fireEvent.click(rowDay(/16 December, poor day/));
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toBeInTheDocument();
    expect(screen.getByText(/Wed 16 Dec at Landers Pocket/)).toBeInTheDocument();
    // In the selected hour only: cancelled hours get no card.
    expect(screen.getAllByText('80% chance of rain, up to 3.1 mm.')).toHaveLength(1);
    // Only today has past hours.
    expect(screen.queryByText(/already past/)).not.toBeInTheDocument();
  });

  it('shows a pending day as not forecast yet', async () => {
    renderPage();
    await loaded();
    fireEvent.click(rowDay(/17 December, not forecast yet/));
    expect(await notice('Not forecast yet.')).toBeInTheDocument();
  });

  it('explains a 503 and recovers on retry', async () => {
    mockApi(() => ({ status: 503, body: { error: 'outlook not ready' } }));
    renderPage();
    expect(await notice('The outlook is being prepared.')).toBeInTheDocument();
    // While the retry is in flight the notice, and its focused button, stay put.
    let release: () => void = () => undefined;
    const ok = api;
    global.fetch = jest.fn(
      (input: string) =>
        new Promise((resolve) => {
          release = () => {
            const { status, body } = ok(new URL(input));
            resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
          };
        }),
    ) as jest.Mock;
    const retry = screen.getByRole('button', { name: 'Try again' });
    retry.focus();
    fireEvent.click(retry);
    await act(() => Promise.resolve());
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();

    mockApi();
    await act(async () => release());
    expect(await screen.findByRole('heading', { name: 'Play 16:00–18:00' })).toBeInTheDocument();
  });

  it('keeps showing cached data when a background refresh fails', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Play 16:00–18:00' });
    mockApi(() => ({ status: 500, body: { error: 'internal error' } }));

    await act(async () => {
      await revalidate(`${BASE}/outlook?location=landers-pocket`);
      await revalidate(`${BASE}/outlook/${TODAY}?location=landers-pocket`);
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: 'Play 16:00–18:00' })).toBeInTheDocument();
    expect(screen.queryByText(/Couldn’t load/)).not.toBeInTheDocument();
  });

  it('retries the outlook too when a day request fails, e.g. a stale day after midnight', async () => {
    let afterMidnight = false;
    mockApi((url) => {
      const location = url.searchParams.get('location') ?? 'the-gap';
      if (url.pathname === '/outlook') return { status: 200, body: outlookFor(location, afterMidnight ? TOMORROW : TODAY) };
      // The cached outlook still says today is the 15th, which the API now rejects.
      if (url.pathname.endsWith(TODAY)) return { status: 400, body: { error: 'date out of range' } };
      return { status: 200, body: dayFor(location, url.pathname.split('/').pop()!) };
    });
    renderPage();
    expect(await notice('Couldn’t load this day.')).toBeInTheDocument();

    afterMidnight = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    // The fresh outlook starts on the 16th, so the page falls back to it.
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toBeInTheDocument();
    expect(rowDay(/16 December/)).toHaveAttribute('aria-pressed', 'true');
  });
});
