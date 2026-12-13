'use client';

import useSWR from 'swr';
import { FplPlayer, FplApiResponse, Position } from '@/types/fpl';

interface FetcherResult {
  predictions: FplPlayer[];
  gameweek: number;
}

interface UseFplPredictionsResult {
  players: FplPlayer[];
  gameweek: number | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

async function fetcher(url: string): Promise<FetcherResult> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data: FplApiResponse = await response.json();
  return { predictions: data.predictions, gameweek: data.gameweek };
}

export function useFplPredictions(
  gameweek: number | null,
  position: Position
): UseFplPredictionsResult {
  const url =
    gameweek !== null
      ? `/website-portfolio/data/fpl/top-${position}.json`
      : null;

  const { data, error, isLoading, mutate } = useSWR(url, fetcher, {
    dedupingInterval: 5 * 60 * 1000, // 5 minutes - predictions don't change often
    revalidateIfStale: false, // Don't auto-revalidate stale data
  });

  return {
    players: data?.predictions ?? [],
    gameweek: data?.gameweek ?? null,
    loading: gameweek === null || isLoading,
    error: error?.message ?? null,
    refetch: () => mutate(),
  };
}
