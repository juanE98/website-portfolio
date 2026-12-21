import { test, expect, Page, Route } from '@playwright/test';
import { WEATHER_API_ORIGIN } from './weatherApi';

const TODAY = '2026-12-15';
const TOMORROW = '2026-12-16';

const COURTS = [
  { id: 'the-gap', name: 'The Gap' },
  { id: 'landers-pocket', name: 'Landers Pocket' },
];

const SOURCES = [
  { name: 'Open-Meteo', url: 'https://open-meteo.com/', attribution: 'Weather data by Open-Meteo.com', licence: 'CC BY 4.0' },
  { name: 'Bureau of Meteorology observations', url: 'https://www.bom.gov.au/' },
  { name: 'RainViewer radar', url: 'https://www.rainviewer.com/' },
  { name: 'WeatherNext 3', url: 'https://example.com/terms', notice: 'Experimental data, accessed through BigQuery.' },
];

const date = (i: number) => new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10);

function outlook(location: string) {
  return {
    updatedAt: '2026-12-15T02:00:00Z',
    timezone: 'Australia/Brisbane',
    location: { ...COURTS.find((c) => c.id === location), latitude: -27.4, longitude: 153 },
    locations: COURTS,
    playHours: { start: '07:00', end: '22:00' },
    days: Array.from({ length: 14 }, (_, i) => ({
      date: date(i),
      pending: i === 13,
      quality: i === 13 ? null : i === 1 ? 'POOR' : 'GOOD',
      counts: i === 1 ? { PLAY: 0, CAUTION: 2, CANCEL: 13 } : { PLAY: 12, CAUTION: 0, CANCEL: 3 },
      confidence: i === 13 ? null : 84,
      tier: i === 13 ? null : 'T1_MODEL',
    })),
    sources: SOURCES,
  };
}

const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/**
 * Today at The Gap: earlier hours have passed, so cells start at 12:00; a storm 14:00–17:00.
 * Tomorrow: rain all day. Landers Pocket: gusty all day.
 */
function day(location: string, d: string) {
  const first = d === TODAY ? 12 : 7;
  const hours = [];
  for (let h = first; h < 22; h++) {
    const stormy = d === TOMORROW || (h >= 14 && h < 17);
    const verdict = location === 'landers-pocket' ? 'CAUTION' : stormy ? 'CANCEL' : 'PLAY';
    hours.push({
      start: `${d}T${hh(h)}`,
      end: `${d}T${hh(h + 1)}`,
      verdict,
      score: stormy ? 20 : 92,
      confidence: 84,
      tier: 'T2_OBS_AUGMENTED',
      reasons: location === 'landers-pocket' ? ['WIND_CAUTION'] : stormy ? ['RAIN_RISK', 'WIND_OK'] : ['WIND_OK'],
      rainPct: stormy ? 85 : 5,
      rainMm: stormy ? 4.2 : 0,
      windKmh: 12,
      gustKmh: location === 'landers-pocket' ? 34 : 20,
      tempC: 27,
      feelsLikeC: 29,
      // Only The Gap sends these, so Landers Pocket covers an API without them.
      ...(location === 'the-gap' && { humidityPct: stormy ? 93 : 64, glass: stormy ? 'MOIST' : 'DRY' }),
    });
  }
  return { location: COURTS.find((c) => c.id === location), date: d, pending: false, confidence: 84, hours, sources: SOURCES };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });

async function mockApi(page: Page, requests: string[] = []) {
  await page.route(`${WEATHER_API_ORIGIN}/**`, async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const location = url.searchParams.get('location') ?? 'the-gap';
    if (url.pathname.endsWith('/outlook')) return json(route, 200, outlook(location));
    return json(route, 200, day(location, url.pathname.split('/').pop()!));
  });
}

test.describe('Padel weather page', () => {
  test('shows today: best window, past hours and what to watch', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    await expect(page.locator('h2', { hasText: 'Court Weather' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    await expect(page.getByText('Also 12:00–14:00')).toBeVisible();
    await expect(page.getByText('07:00, already past')).toBeAttached();
    await expect(page.getByText('1 thing to watch')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rain', exact: true })).toBeVisible();
    await expect(page.getByText('14:00–17:00')).toBeVisible();
    await expect(page.getByText('85% chance of rain, up to 4.2 mm.')).toBeVisible();
    await expect(page.getByText('84% confidence')).toBeVisible();
  });

  test('shows an hour’s numbers, and a watch card selects its hours', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail).toContainText('17:00–18:00');

    await page.getByRole('button', { name: '14:00, CANCEL' }).click();
    await expect(detail).toContainText('85%');
    await expect(detail).toContainText('gusts 20');

    await page.getByRole('button', { name: '18:00, PLAY' }).click();
    const rain = page.getByRole('button', { name: 'Rain', exact: true });
    await rain.click();
    await expect(rain).toHaveAttribute('aria-pressed', 'true');
    await expect(detail).toContainText('14:00–15:00');
  });

  test('shows humidity and names wet glass as the reason', async ({ page }) => {
    await mockApi(page);
    await page.route(`${WEATHER_API_ORIGIN}/outlook/**`, (route) => {
      const body = day('the-gap', TODAY);
      const wet = { verdict: 'CANCEL', reasons: ['WIND_OK', 'GLASS_WET'], humidityPct: 98, glass: 'WET' };
      return json(route, 200, { ...body, hours: body.hours.map((h, i) => (i === 0 ? { ...h, ...wet } : h)) });
    });
    await page.goto('/website-portfolio/padel');
    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail).toContainText('64%');
    await expect(detail).toContainText('glass dry');

    await page.getByRole('button', { name: 'Glass wet', exact: true }).click();
    await expect(detail).toContainText('98%');
    await expect(detail).toContainText('glass wet');
    await expect(page.getByText('Condensation on the glass.')).toBeVisible();
    await expect(page.getByText('Uncertain forecast')).toHaveCount(0);
  });

  test('leaves humidity out when the API does not send it', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await page.getByRole('button', { name: 'Landers Pocket' }).click();
    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail).toContainText('gusts 34');
    await expect(detail).not.toContainText('Humidity');
  });

  test('switches court', async ({ page }) => {
    const requests: string[] = [];
    await mockApi(page, requests);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();

    await page.getByRole('button', { name: 'Landers Pocket' }).click();
    await expect(page.getByRole('heading', { name: 'Playable with care' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Gusty' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Landers Pocket' })).toHaveAttribute('aria-pressed', 'true');
    expect(requests).toContain('/outlook?location=landers-pocket');
    expect(requests).toContain(`/outlook/${TODAY}?location=landers-pocket`);
  });

  test('picks another day from the calendar popup', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    await page.getByRole('button', { name: /Tue 15 Dec/ }).click();
    const calendar = page.getByRole('dialog', { name: 'Choose a day' });
    await expect(calendar).toBeVisible();
    await expect(calendar.getByRole('button')).toHaveCount(14);
    await expect(calendar.getByRole('button', { name: 'Monday 28 December, not forecast yet' })).toBeVisible();

    await calendar.getByRole('button', { name: 'Wednesday 16 December, poor day' }).click();
    await expect(calendar).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Not a playing day' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Wed 16 Dec/ })).toBeFocused();
  });

  test('closes the calendar with Escape', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    await page.getByRole('button', { name: /Tue 15 Dec/ }).click();
    const calendar = page.getByRole('dialog', { name: 'Choose a day' });
    await expect(calendar).toBeVisible();
    await expect(calendar.getByRole('button', { name: /15 December/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(calendar).toBeHidden();
    await expect(page.getByRole('button', { name: /Tue 15 Dec/ })).toBeFocused();
  });

  test('explains when the outlook is not ready', async ({ page }) => {
    await page.route(`${WEATHER_API_ORIGIN}/**`, (route) => json(route, 503, { error: 'outlook not ready' }));
    await page.goto('/website-portfolio/padel');

    await expect(page.getByText('Check back in a few minutes.')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('credits every data source and says it is experimental', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const credit = page.getByRole('link', { name: 'Weather data by Open-Meteo.com' });
    await expect(credit).toHaveAttribute('href', 'https://open-meteo.com/');
    await expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByRole('link', { name: 'Bureau of Meteorology observations' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'RainViewer radar' })).toBeVisible();
    await expect(page.getByText('(CC BY 4.0)', { exact: false })).toBeVisible();
    await expect(page.getByText('Experimental data, accessed through BigQuery.', { exact: false })).toBeVisible();
    await expect(page.getByText('Experimental guide, not an official forecast.')).toBeVisible();
  });

  test('only links back home from the header', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Desktop navigation test');
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const nav = page.locator('header nav');
    await expect(nav).toContainText('Home');
    await expect(nav).not.toContainText('Experience');
  });
});

test.describe('Padel weather page on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test('has hour buttons big enough to tap', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const buttons = page.getByRole('list', { name: 'Hour by hour' }).getByRole('button');
    await expect(buttons).toHaveCount(15);

    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    }

    await page.getByRole('button', { name: '14:00, CANCEL' }).tap();
    await expect(page.getByRole('group', { name: 'Selected hour' })).toContainText('14:00–15:00');
  });

  test('keeps the bar and the open calendar inside the screen', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    await page.getByRole('button', { name: /Tue 15 Dec/ }).click();
    const calendar = page.getByRole('dialog', { name: 'Choose a day' });
    await expect(calendar).toBeVisible();

    // html and body clip overflow, so check each element's box rather than the page's scroll width.
    for (const locator of [calendar, page.getByRole('list', { name: 'Hour by hour' }), page.getByRole('group', { name: 'Court' })]) {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    }
  });

  test('only shows Home in the mobile menu', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    await page.locator('header i.bi-list').click();
    const panel = page.locator('[class*="mobileMenuPanel"]');
    await expect(panel).toContainText('Home');
    await expect(panel).not.toContainText('Experience');
  });
});

test('the Projects section links to the padel page, above Auto-Haaland', async ({ page }) => {
  await mockApi(page);
  await page.goto('/website-portfolio/');

  await expect(page.locator('#projects h3')).toHaveText(['Court Weather', 'Auto-Haaland']);
  await page.locator('#projects a[href$="/padel"]').click();
  await expect(page).toHaveURL(/\/padel$/);
  await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
});
