export type Verdict = 'PLAY' | 'CAUTION' | 'CANCEL';

export type GlassState = 'DRY' | 'MOIST' | 'WET';

export type CourtState = 'DRY' | 'DAMP' | 'WET';

export type DayQuality = 'GOOD' | 'MIXED' | 'POOR';

/** Brisbane local date-time without an offset, e.g. `2026-12-15T07:00`. */
export type LocalDateTime = string;

export interface CourtLocation {
  id: string;
  name: string;
}

export interface OutlookDaySummary {
  date: string;
  pending: boolean;
  /** Null for a pending day or one with no hours left. */
  quality: DayQuality | null;
  counts: Record<Verdict, number>;
  confidence: number | null;
}

export interface WeatherSource {
  name: string;
  /** Only https links are kept. */
  url: string | null;
  attribution: string | null;
  licence: string | null;
  notice: string | null;
}

/** `GET /outlook?location=` */
export interface Outlook {
  updatedAt: string;
  location: CourtLocation;
  locations: CourtLocation[];
  /** Minutes after midnight, e.g. 420 and 1320 for 07:00 to 22:00. */
  playHours: { start: number; end: number };
  days: OutlookDaySummary[];
  sources: WeatherSource[];
}

/** One hourly cell. Forecast numbers are null when the API leaves them out. */
export interface WeatherHour {
  start: LocalDateTime;
  end: LocalDateTime;
  verdict: Verdict;
  confidence: number;
  reasons: string[];
  rainPct: number | null;
  rainMm: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  tempC: number | null;
  feelsLikeC: number | null;
  humidityPct: number | null;
  glass: GlassState | null;
  court: CourtState | null;
  /** `HH:mm`, the next hour that day with a dry court. */
  courtDryFrom: string | null;
  uvIndex: number | null;
}

/** `GET /outlook/{date}?location=` */
export interface DayOutlook {
  locationId: string;
  date: string;
  pending: boolean;
  confidence: number | null;
  /** `HH:mm`. */
  sunset: string | null;
  hours: WeatherHour[];
}
