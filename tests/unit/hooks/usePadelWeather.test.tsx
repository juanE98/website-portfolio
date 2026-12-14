import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { usePadelOutlook } from '@/hooks/usePadelOutlook';
import { usePadelDay } from '@/hooks/usePadelDay';

const BASE = 'https://weather.example.com/prod';
const DATE = '2026-12-15';

const outlookBody = {
  updatedAt: '2026-12-15T02:00:00Z',
  location: { id: 'the-gap', name: 'The Gap' },
  locations: [{ id: 'the-gap', name: 'The Gap' }],
  days: [{ date: DATE, pending: false, quality: 'GOOD', counts: { PLAY: 15, CAUTION: 0, CANCEL: 0 }, confidence: 90 }],
  sources: [],
};

const dayBody = {
  location: { id: 'landers-pocket', name: 'Landers Pocket' },
  date: DATE,
  pending: false,
  confidence: 90,
  hours: [{ start: `${DATE}T07:00`, end: `${DATE}T08:00`, verdict: 'PLAY', confidence: 90, reasons: ['WIND_OK'] }],
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, errorRetryCount: 0 }}>{children}</SWRConfig>
);

const respond = (status: number, body: unknown) =>
  (global.fetch as jest.Mock).mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe('padel weather hooks', () => {
  const original = process.env.NEXT_PUBLIC_WEATHER_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_WEATHER_API_URL = `${BASE}/`;
    global.fetch = jest.fn();
  });

  afterAll(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    else process.env.NEXT_PUBLIC_WEATHER_API_URL = original;
  });

  it('reports unavailable and fetches nothing without an API URL', () => {
    delete process.env.NEXT_PUBLIC_WEATHER_API_URL;
    const { result } = renderHook(() => usePadelOutlook('the-gap'), { wrapper });
    expect(result.current.unavailable).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('loads and parses the outlook for a court', async () => {
    respond(200, outlookBody);
    const { result } = renderHook(() => usePadelOutlook('the-gap'), { wrapper });
    await waitFor(() => expect(result.current.outlook).not.toBeNull());
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook?location=the-gap`);
    const byDefault = renderHook(() => usePadelOutlook(null), { wrapper });
    await waitFor(() => expect(byDefault.result.current.loading).toBe(false));
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook`);
    expect(result.current.outlook?.days[0].quality).toBe('GOOD');
    expect(result.current.error).toBeNull();
  });

  it('surfaces a 503 as not ready', async () => {
    respond(503, { error: 'outlook not ready' });
    const { result } = renderHook(() => usePadelOutlook('the-gap'), { wrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.status).toBe(503);
  });

  it('rejects malformed data', async () => {
    respond(200, { days: 'nope' });
    const { result } = renderHook(() => usePadelOutlook('the-gap'), { wrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.outlook).toBeNull();
  });

  it('waits for a date, then loads that day for the court', async () => {
    respond(200, dayBody);
    const { result, rerender } = renderHook(({ date }) => usePadelDay('landers-pocket', date), {
      wrapper,
      initialProps: { date: null as string | null },
    });
    expect(global.fetch).not.toHaveBeenCalled();
    rerender({ date: DATE });
    await waitFor(() => expect(result.current.day).not.toBeNull());
    expect(global.fetch).toHaveBeenCalledWith(`${BASE}/outlook/${DATE}?location=landers-pocket`);
    expect(result.current.day?.hours[0].verdict).toBe('PLAY');
  });
});
