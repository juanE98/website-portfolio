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

  it('shows today: the best window, the day in order and sources', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Play 16:00–18:00' })).toHaveClass('play');
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook?location=landers-pocket`);
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook/${TODAY}?location=landers-pocket`);
    expect(summaryText()).toEqual(['Today at Landers Pocket', 'Also 19:00–20:00. Forecast confidence 84%.']);
    expect(lines()).toEqual([
      '16:00–18:00|Good to play',
      '18:00–19:00|Take care|Gusts 31 km/h. Keep lobs low.',
      '19:00–20:00|Good to play',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('Play 16:00–18:00');

    const credit = screen.getByRole('link', { name: 'Weather data by Open-Meteo.com' });
    expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
    // An http source is credited as text, never linked.
    expect(screen.queryByRole('link', { name: 'Bureau of Meteorology observations' })).not.toBeInTheDocument();
    expect(screen.getByText(/Bureau of Meteorology observations/)).toBeInTheDocument();
    expect(screen.getByText(/\(CC BY 4\.0\)/)).toBeInTheDocument();
    expect(screen.getByText(/Experimental data, accessed through BigQuery\./)).toBeInTheDocument();
  });

  const summarySection = () => screen.getByRole('region', { name: 'Day summary' });
  /** The paragraphs around the headline. */
  const summaryText = () => [...summarySection().querySelectorAll('p')].map((p) => p.textContent);
  const list = () => screen.getByRole('list', { name: 'The day in order' });
  /** Each stretch as `time|label|note|facts`, leaving out what it does not have. */
  const lines = () =>
    within(list())
      .getAllByRole('listitem')
      .map((li) => [...li.children].map((c) => c.textContent).join('|'));
  const loaded = () => screen.findByRole('heading', { name: /^Play / });

  /** Today at Landers Pocket with the given hours. */
  const todayWith = (hours: ReturnType<typeof cell>[], confidence: number | null = 84) =>
    mockApi((url) =>
      url.pathname.endsWith(TODAY)
        ? { status: 200, body: { ...dayFor('landers-pocket', TODAY), hours, confidence } }
        : api(url),
    );

  it('lists a mixed day in order, with each stretch’s top temperature and rain chance', async () => {
    todayWith([
      cell(TODAY, 16, 'PLAY', [], { tempC: 27, rainPct: 0 }),
      cell(TODAY, 17, 'PLAY', [], { tempC: 29, rainPct: 5 }),
      cell(TODAY, 18, 'CAUTION', ['COURT_DAMP'], { tempC: 26 }),
      cell(TODAY, 19, 'CANCEL', ['RAIN_RISK'], { rainPct: 80, rainMm: 3.1 }),
    ]);
    renderPage();
    await loaded();
    expect(lines()).toEqual([
      '16:00–18:00|Good to play|Up to 29°, 5% rain',
      '18:00–19:00|Take care|Still drying after rain. Check the court first.|Up to 26°',
      '19:00–20:00|Avoid|80% chance of rain, up to 3.1 mm.',
    ]);
    expect(within(list()).getAllByRole('listitem').map((li) => li.className.split(' ')[1])).toEqual([
      'play',
      'caution',
      'cancel',
    ]);
  });

  it('counts hot hours as play, and names a caution beside the heat', async () => {
    todayWith([
      cell(TODAY, 12, 'PLAY', [], { tempC: 29 }),
      cell(TODAY, 13, 'PLAY', ['COMFORT_HOT'], { tempC: 33, feelsLikeC: 36 }),
      cell(TODAY, 14, 'CAUTION', ['WIND_CAUTION', 'COMFORT_HOT'], { tempC: 32, feelsLikeC: 35 }),
    ]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Play 12:00–15:00' })).toHaveClass('play');
    expect(lines()).toEqual([
      '12:00–13:00|Good to play|Up to 29°',
      '13:00–15:00|Hot but playable|Feels like 36°C. Also strong wind. Bring extra water.|Up to 33°',
    ]);
    expect(within(list()).getAllByRole('listitem')[1]).toHaveClass('hot');
  });

  it('shows hours of high heat stress as too hot, outside the play window', async () => {
    todayWith([
      cell(TODAY, 15, 'CAUTION', ['COMFORT_HOT', 'COMFORT_TOO_HOT'], { tempC: 33, feelsLikeC: 36 }),
      cell(TODAY, 16, 'PLAY', ['COMFORT_HOT'], { tempC: 32, feelsLikeC: 34 }),
    ]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Play 16:00–17:00' })).toBeInTheDocument();
    expect(lines()).toEqual([
      '15:00–16:00|Too hot|High heat stress, feels like 36°C. Pick a cooler hour.|Up to 33°',
      '16:00–17:00|Hot but playable|Feels like 34°C. Bring extra water.|Up to 32°',
    ]);
    expect(within(list()).getAllByRole('listitem')[0]).toHaveClass('caution');
  });

  it('says when sun protection is needed, after the confidence', async () => {
    todayWith([
      cell(TODAY, 16, 'PLAY', [], { uvIndex: 6 }),
      cell(TODAY, 17, 'PLAY', [], { uvIndex: 3 }),
      cell(TODAY, 18, 'PLAY', [], { uvIndex: 1 }),
    ]);
    renderPage();
    await loaded();
    expect(summaryText()).toEqual([
      'Today at Landers Pocket',
      'Forecast confidence 84%.',
      'Sun protection 16:00–18:00, UV up to 6.',
    ]);
    // The list comes in after the lines above it.
    expect(within(list()).getAllByRole('listitem')[0].style.getPropertyValue('--i')).toBe('4');
  });

  const todayAt = (sunset: string, hours: ReturnType<typeof cell>[]) =>
    mockApi((url) =>
      url.pathname.endsWith(TODAY)
        ? { status: 200, body: { ...dayFor('landers-pocket', TODAY), sunset, hours } }
        : api(url),
    );

  it('shows the nicest time and sunset, above sun protection', async () => {
    todayAt('18:45', [
      cell(TODAY, 16, 'PLAY', [], { uvIndex: 3 }),
      cell(TODAY, 17, 'PLAY', [], { uvIndex: 1 }),
      cell(TODAY, 18, 'PLAY', [], { uvIndex: 0 }),
    ]);
    renderPage();
    await loaded();
    expect(summaryText()).toEqual([
      'Today at Landers Pocket',
      'Forecast confidence 84%.',
      'Nicest 17:00–18:45: low UV and still light. Sunset at 18:45.',
      'Sun protection 16:00–17:00, UV up to 3.',
    ]);
    expect(within(list()).getAllByRole('listitem')[0].style.getPropertyValue('--i')).toBe('5');
  });

  it('shows the sunset alone when no time is nicest', async () => {
    todayAt('18:45', [cell(TODAY, 18, 'PLAY')]);
    renderPage();
    await loaded();
    expect(summaryText()).toEqual(['Today at Landers Pocket', 'Forecast confidence 84%.', 'Sunset at 18:45.']);
  });

  it('keeps the sunset once no full hour is left before it', async () => {
    todayAt('18:45', [cell(TODAY, 19, 'PLAY', [], { uvIndex: 0 })]);
    renderPage();
    await loaded();
    expect(summaryText()).toEqual(['Today at Landers Pocket', 'Forecast confidence 84%.', 'Sunset at 18:45.']);
  });

  it('names the caution hours on a mostly cancelled day', async () => {
    const wet = Array.from({ length: 14 }, (_, i) => cell(TODAY, 7 + i, 'CANCEL', ['COURT_WET']));
    todayWith([...wet, cell(TODAY, 21, 'CAUTION', ['COURT_DAMP'])]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Take care 21:00–22:00' })).toHaveClass('caution');
    expect(lines()).toEqual([
      '07:00–21:00|Avoid|Recent rain soaked the court.',
      '21:00–22:00|Take care|Still drying after rain. Check the court first.',
    ]);
  });

  it('says a cancel-only day is not a playing day, and lists why', async () => {
    todayWith([
      cell(TODAY, 16, 'CANCEL', ['RAIN_RISK'], { rainPct: 75, rainMm: 1 }),
      cell(TODAY, 17, 'CANCEL', ['RAIN_RISK'], { rainPct: 90, rainMm: 6 }),
    ]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toHaveClass('cancel');
    expect(lines()).toEqual(['16:00–18:00|Avoid|90% chance of rain, up to 6 mm.']);
  });

  it('leaves out the confidence when the API does not send it', async () => {
    todayWith([cell(TODAY, 16, 'PLAY')], null);
    renderPage();
    await loaded();
    // No other window either, so there is no second paragraph.
    expect(summaryText()).toEqual(['Today at Landers Pocket']);
  });

  it('marks the chosen day in the calendar', async () => {
    renderPage();
    await loaded();
    expect(within(dayRow()).getAllByRole('button')).toHaveLength(3);
    expect(rowDay(/15 December/)).toHaveAccessibleName('Today, Tuesday 15 December, good day');
    expect(rowDay(/15 December/)).toHaveTextContent('Today15');
    expect(rowDay(/15 December/)).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(rowDay(/16 December, poor day/));
    expect(rowDay(/16 December/)).toHaveTextContent('16Poor');
    expect(rowDay(/16 December/)).toHaveAttribute('aria-pressed', 'true');
    expect(rowDay(/15 December/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the calendar, and a placeholder for the summary, while another day loads', async () => {
    renderPage();
    await loaded();

    let release: () => void = () => undefined;
    global.fetch = jest.fn(
      (input: string) =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true, status: 200, json: () => Promise.resolve(api(new URL(input)).body) });
        }),
    ) as jest.Mock;
    fireEvent.click(rowDay(/16 December/));

    expect(screen.getByRole('status')).toHaveTextContent('Loading the day…');
    expect(dayRow()).toBeInTheDocument();
    expect(summarySection().firstElementChild).toHaveClass('daySkeleton');
    expect(summarySection().firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(summarySection()).toHaveTextContent('');

    await act(async () => release());
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toBeInTheDocument();
  });

  /** Holds every request from now on; call the result to answer them. */
  function holdApi(handler: Handler = api) {
    const waiting: (() => void)[] = [];
    global.fetch = jest.fn(
      (input: string) =>
        new Promise((resolve) => {
          waiting.push(() => {
            const { status, body } = handler(new URL(input));
            resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
          });
        }),
    ) as jest.Mock;
    return () => waiting.splice(0).forEach((answer) => answer());
  }

  it('keeps the calendar, marked busy, while another court loads', async () => {
    renderPage();
    await loaded();
    const calendar = dayRow().parentElement!;
    const release = holdApi();
    fireEvent.click(screen.getByRole('button', { name: 'The Gap' }));

    expect(dayRow()).toBeInTheDocument();
    expect(calendar).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading the outlook…');
    expect(summarySection()).toHaveTextContent('');
    // The day is asked for alongside the outlook.
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook/${TODAY}?location=the-gap`);
    // A day tapped now is still the one shown when the court arrives.
    fireEvent.click(rowDay(/16 December/));

    await act(async () => release());
    expect(await screen.findByText('Wed 16 Dec at The Gap')).toBeInTheDocument();
    expect(calendar).toHaveAttribute('aria-busy', 'false');
    expect(rowDay(/16 December/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('brings the day in from the side it was picked from', async () => {
    renderPage();
    await loaded();
    const from = async (when: string) =>
      (await screen.findByText(when)).parentElement!.style.getPropertyValue('--from');

    fireEvent.click(rowDay(/16 December/));
    expect(await from('Wed 16 Dec at Landers Pocket')).toBe('translateX(34px)');
    fireEvent.click(rowDay(/15 December/));
    expect(await from('Today at Landers Pocket')).toBe('translateX(-34px)');
    // The Gap is the button on the left.
    fireEvent.click(screen.getByRole('button', { name: 'The Gap' }));
    expect(await from('Today at The Gap')).toBe('translateX(-34px)');
  });

  it('removes it when that court fails', async () => {
    renderPage();
    await loaded();
    const release = holdApi(() => ({ status: 503, body: { error: 'outlook not ready' } }));
    fireEvent.click(screen.getByRole('button', { name: 'The Gap' }));
    expect(dayRow()).toBeInTheDocument();

    await act(async () => release());
    expect(await notice('The outlook is being prepared.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Day' })).not.toBeInTheDocument();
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
    expect(screen.getByText('Today at The Gap')).toBeInTheDocument();
    expect(lines()).toEqual(['07:00–08:00|Take care|Gusts 33 km/h. Keep lobs low.']);
  });

  it('picks another day from the strip, with each day’s quality', async () => {
    renderPage();
    await loaded();
    expect(rowDay(/17 December/)).toHaveAccessibleName('Thursday 17 December, not forecast yet');

    fireEvent.click(rowDay(/16 December, poor day/));
    expect(await screen.findByRole('heading', { name: 'Not a playing day' })).toBeInTheDocument();
    expect(screen.getByText('Wed 16 Dec at Landers Pocket')).toBeInTheDocument();
    expect(lines()).toEqual(['07:00–08:00|Avoid|80% chance of rain, up to 3.1 mm.']);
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
