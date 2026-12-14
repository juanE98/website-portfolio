/**
 * The weather API base URL that e2e builds are made with. It never resolves: padel tests mock
 * every request to it with page.route, and the CSP test checks it is the only extra origin.
 */
export const WEATHER_API_URL = process.env.NEXT_PUBLIC_WEATHER_API_URL || 'https://weather-api.test';
export const WEATHER_API_ORIGIN = new URL(WEATHER_API_URL).origin;
