'use client';

import useSWR from 'swr';
import type { DayOutlook } from '@/types/padelWeather';
import { fetchOutlookJson, OutlookError, parseDayOutlook, weatherApiBase } from '@/lib/padelWeather';
import { OUTLOOK_SWR_OPTIONS } from './usePadelOutlook';

export interface UsePadelDayResult {
  day: DayOutlook | null;
  loading: boolean;
  error: OutlookError | null;
  retry: () => void;
}

/** `GET /outlook/{date}?location=`: the hourly cells for one day. Idle until both are set. */
export function usePadelDay(location: string | null, date: string | null): UsePadelDayResult {
  const base = weatherApiBase();
  const { data, error, isLoading, mutate } = useSWR<DayOutlook, OutlookError>(
    base && location && date ? `${base}/outlook/${encodeURIComponent(date)}?location=${encodeURIComponent(location)}` : null,
    (url: string) => fetchOutlookJson(url, parseDayOutlook),
    OUTLOOK_SWR_OPTIONS,
  );
  return {
    day: data ?? null,
    loading: isLoading,
    error: error ?? null,
    retry: () => void mutate(),
  };
}
