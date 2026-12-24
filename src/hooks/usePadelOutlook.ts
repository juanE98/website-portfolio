'use client';

import useSWR from 'swr';
import type { Outlook } from '@/types/padelWeather';
import { fetchOutlookJson, OutlookError, parseOutlook, weatherApiBase } from '@/lib/padelWeather';

export const OUTLOOK_SWR_OPTIONS = {
  refreshInterval: 15 * 60 * 1000, // the backend re-scores every 15 minutes
  dedupingInterval: 5 * 60 * 1000, // the API's Cache-Control max-age
  // A tab left open overnight still lists yesterday; refetch when the visitor comes back.
  revalidateOnFocus: true,
};

export interface UsePadelOutlookResult {
  outlook: Outlook | null;
  loading: boolean;
  /** No API URL was configured at build time. */
  unavailable: boolean;
  error: OutlookError | null;
  retry: () => void;
}

/** `GET /outlook?location=`: the 14-day summary that drives the day strip. A null location asks for the API's default court. */
export function usePadelOutlook(location: string | null): UsePadelOutlookResult {
  const base = weatherApiBase();
  const { data, error, isLoading, mutate } = useSWR<Outlook, OutlookError>(
    base ? `${base}/outlook${location ? `?location=${encodeURIComponent(location)}` : ''}` : null,
    (url: string) => fetchOutlookJson(url, parseOutlook),
    // Keep the previous court's outlook while another loads, so the court list stays on screen.
    { ...OUTLOOK_SWR_OPTIONS, keepPreviousData: true },
  );
  return {
    outlook: data ?? null,
    loading: isLoading,
    unavailable: base === null,
    error: error ?? null,
    retry: () => void mutate(),
  };
}
