import { test, expect, Locator, Page, Route } from '@playwright/test';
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
 * Today at The Gap: earlier hours have passed, so cells start at 12:00; strong wind that hour and a
 * storm 14:00–17:00. Tomorrow: rain all day. Landers Pocket: strong wind all day.
 */
function day(location: string, d: string) {
  const first = d === TODAY ? 12 : 7;
  const hours = [];
  for (let h = first; h < 22; h++) {
    const stormy = d === TOMORROW || (h >= 14 && h < 17);
    const windy = location === 'landers-pocket' || (d === TODAY && h === 12);
    const verdict = location === 'landers-pocket' ? 'CAUTION' : stormy ? 'CANCEL' : windy ? 'CAUTION' : 'PLAY';
    hours.push({
      start: `${d}T${hh(h)}`,
      end: `${d}T${hh(h + 1)}`,
      verdict,
      score: stormy ? 20 : 92,
      confidence: 84,
      tier: 'T2_OBS_AUGMENTED',
      reasons: location === 'landers-pocket' ? ['WIND_CAUTION'] : stormy ? ['RAIN_RISK', 'WIND_OK'] : windy ? ['WIND_CAUTION'] : ['WIND_OK'],
      rainPct: stormy ? 85 : 5,
      rainMm: stormy ? 4.2 : 0,
      windKmh: 12,
      gustKmh: windy ? 50 : 20,
      tempC: 27,
      feelsLikeC: 29,
      // Only The Gap sends these, so Landers Pocket covers an API without them.
      ...(location === 'the-gap' && {
        humidityPct: stormy ? 93 : 64,
        glass: stormy ? 'MOIST' : 'DRY',
        court: stormy ? 'WET' : 'DRY',
        courtDryFrom: stormy ? '17:00' : null,
      }),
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
  test('shows today: best window, past hours and what to watch', async ({ page, isMobile }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    await expect(page.getByRole('heading', { level: 1, name: 'Court Weather' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    await expect(page.getByText('Also 13:00–14:00')).toBeVisible();
    await expect(page.getByText('07:00, already past')).toBeAttached();
    await expect(page.getByRole('region', { name: 'Things to watch' }).getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Strong wind' })).toBeVisible();
    // The cancelled storm hours get no card.
    await expect(page.getByRole('heading', { name: 'Rain', exact: true })).toHaveCount(0);
    await expect(page.getByText('12:00–13:00')).toBeVisible();
    // Phones show the reason in the selected hour instead of on the card.
    await expect(page.getByText('gusts 50 km/h.')).toBeVisible({ visible: !isMobile });
    await expect(page.getByText('84% confidence')).toBeVisible();
  });

  test('shows an hour’s numbers, and a watch card selects its hours', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail).toContainText('17:00–18:00');

    await page.getByRole('button', { name: '14:00, CANCEL' }).click();
    await expect(detail).toContainText('85%');
    await expect(detail).toContainText('dry by about 17:00');
    await expect(detail.getByText('85% chance of rain, up to 4.2 mm.')).toBeVisible();

    const wind = page.getByRole('button', { name: 'Strong wind', exact: true });
    await wind.click();
    await expect(wind).toHaveAttribute('aria-pressed', 'true');
    await expect(detail).toContainText('12:00–13:00');
  });

  test('shows the glass and court tiles and names wet glass as the reason', async ({ page }) => {
    await mockApi(page);
    await page.route(`${WEATHER_API_ORIGIN}/outlook/**`, (route) => {
      const body = day('the-gap', TODAY);
      const wet = { verdict: 'CANCEL', reasons: ['WIND_OK', 'GLASS_WET'], humidityPct: 98, glass: 'WET' };
      return json(route, 200, { ...body, hours: body.hours.map((h, i) => (i === 0 ? { ...h, ...wet } : h)) });
    });
    await page.goto('/website-portfolio/padel');
    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail.getByRole('term')).toHaveText(['Glass', 'Court', 'Rain', 'Temp']);
    await expect(detail).toContainText('64% humidity');
    await expect(detail).toContainText('good to play on');

    await page.getByRole('button', { name: '12:00, CANCEL' }).click();
    await expect(detail).toContainText('98% humidity');
    await expect(detail.getByText('Condensation on the glass.')).toBeVisible();
    await expect(page.getByText('Uncertain forecast')).toHaveCount(0);
  });

  test('leaves glass and court out when the API does not send them', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await page.getByRole('button', { name: 'Landers Pocket' }).click();
    const card = page.getByRole('list').filter({ has: page.getByRole('heading', { name: 'Strong wind' }) });
    await expect(card).toContainText('gusts 50');
    await expect(page.getByRole('group', { name: 'Selected hour' }).getByRole('term')).toHaveText(['Rain', 'Temp']);
  });

  test('keeps passed hours on desktop, with all 14 days in the strip', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Desktop layout test');
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('button', { name: '07:00, already past' })).toBeVisible();
    const days = page.getByRole('group', { name: 'Day' }).getByRole('button');
    await expect(days).toHaveCount(14);
    await expect(days.last()).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[class*="watchWhy"]')).toBeVisible();
  });

  test('hours show their full time and differ in pattern, not only colour', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    const hour = (name: string) => page.getByRole('button', { name });

    await expect(hour('18:00, PLAY').locator('[class*="slotHour"]')).toHaveText('18:00');
    await expect(hour('18:00, PLAY')).toHaveCSS('border-top-style', 'solid');
    await expect(hour('18:00, PLAY')).toHaveCSS('background-image', 'none');
    await expect(hour('12:00, CAUTION')).toHaveCSS('border-top-style', 'dashed');
    await expect(hour('14:00, CANCEL')).toHaveCSS('background-image', /repeating-linear-gradient/);
  });

  test('switches court', async ({ page }) => {
    const requests: string[] = [];
    await mockApi(page, requests);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();

    await page.getByRole('button', { name: 'Landers Pocket' }).click();
    await expect(page.getByRole('heading', { name: 'Caution 12:00–22:00' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Strong wind' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Landers Pocket' })).toHaveAttribute('aria-pressed', 'true');
    expect(requests).toContain('/outlook?location=landers-pocket');
    expect(requests).toContain(`/outlook/${TODAY}?location=landers-pocket`);
  });

  test('picks another day from the strip', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const days = page.getByRole('group', { name: 'Day' });
    await expect(days.getByRole('button')).toHaveCount(14);
    await expect(days.getByRole('button', { name: 'Monday 28 December, not forecast yet' })).toBeVisible();

    const wednesday = days.getByRole('button', { name: 'Wednesday 16 December, poor day' });
    await wednesday.click();
    await expect(wednesday).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Not a playing day' })).toBeVisible();
    await expect(page.getByText('Wed 16 Dec at The Gap')).toBeVisible();
  });

  test('reaches every day of an overflowing strip by keyboard or mouse', async ({ page }) => {
    await page.setViewportSize({ width: 500, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const strip = page.getByRole('group', { name: 'Day' });
    const days = strip.getByRole('button');
    await expect(days).toHaveCount(14);

    // Keyboard: each day is wholly on screen as it takes focus.
    await days.first().focus();
    for (let i = 1; i < 14; i++) {
      await page.keyboard.press('Tab');
      await expect(days.nth(i)).toBeFocused();
      await expect(days.nth(i)).toBeInViewport({ ratio: 1 });
    }

    // Mouse: only the eighth day's left edge shows, and a press there picks it.
    await strip.evaluate((el) => (el.scrollLeft = 0));
    const row = (await strip.boundingBox())!;
    await page.mouse.click(row.x + row.width - 5, row.y + row.height / 2);
    await expect(days.nth(7)).toHaveAttribute('aria-pressed', 'true');

    // Each pick brings the next day in, to the end and back.
    const onward = [8, 9, 10, 11, 12, 13];
    const back = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
    for (const i of [...onward, ...back]) {
      await expect(days.nth(i)).toBeInViewport({ ratio: 1 });
      const box = (await days.nth(i).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(days.nth(i)).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('does not leave a still-rising watch card faint when the keyboard reaches it', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones have no scroll-linked rise');
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const card = page.getByRole('region', { name: 'Things to watch' }).getByRole('listitem').first();
    await card.evaluate((el) => {
      const rise = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
      window.scrollBy({ top: el.getBoundingClientRect().top - rise - window.innerHeight + 90, behavior: 'instant' });
    });
    await expect(card).not.toHaveCSS('opacity', '1');

    await card.getByRole('button').evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await expect(card).toHaveCSS('opacity', '1');
  });

  test('explains when the outlook is not ready', async ({ page }) => {
    await page.route(`${WEATHER_API_ORIGIN}/**`, (route) => json(route, 503, { error: 'outlook not ready' }));
    await page.goto('/website-portfolio/padel');

    await expect(page.getByText('Check back in a few minutes.')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('credits every data source', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const credit = page.getByRole('link', { name: 'Weather data by Open-Meteo.com' });
    await expect(credit).toHaveAttribute('href', 'https://open-meteo.com/');
    await expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByRole('link', { name: 'Bureau of Meteorology observations' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'RainViewer radar' })).toBeVisible();
    await expect(page.getByText('(CC BY 4.0)', { exact: false })).toBeVisible();
    await expect(page.getByText('Experimental data, accessed through BigQuery.', { exact: false })).toBeVisible();
  });

  test('keeps the court switch beside the heading, or across the width of a phone', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const courts = page.getByRole('group', { name: 'Court' });
    await expect(courts).toBeVisible();
    await page.waitForTimeout(1000); // the heading's entrance
    const box = async (target: Locator) => (await target.boundingBox())!;

    await page.setViewportSize({ width: 1280, height: 800 });
    const title = page.getByRole('heading', { name: 'Court Weather' });
    const [heading, beside] = [await box(title), await box(courts)];
    expect(beside.x - (heading.x + heading.width)).toBeLessThan(40);
    expect(Math.abs(beside.y + beside.height / 2 - heading.y - heading.height / 2)).toBeLessThan(4);

    await page.setViewportSize({ width: 390, height: 844 });
    expect((await box(courts)).width).toBeCloseTo(342, 0);
    const [gap, landers] = [await box(courts.getByRole('button').first()), await box(courts.getByRole('button').last())];
    expect(gap.width).toBeCloseTo(landers.width, 0);
  });

  test('only links back home from the header', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
    await expect(links).toHaveText(['Home']);
    await expect(links).toBeVisible();
  });
});

test.describe('Padel weather page on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  const bigEnough = async (buttons: Locator) => {
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  };

  for (const width of [320, 375]) {
    test(`has days, hours and courts big enough to tap at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      // Measured mid-entrance, a 44px button can read 43.99998.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      await page.goto('/website-portfolio/padel');
      const hours = page.getByRole('list', { name: 'Hour by hour' }).getByRole('button');
      // Passed hours (07:00 to 11:00) are left out.
      await expect(hours).toHaveCount(10);
      await expect(page.getByText('07:00, already past')).toBeHidden();
      await bigEnough(hours);
      for (const button of await hours.all()) {
        const box = (await button.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }

      await bigEnough(page.getByRole('group', { name: 'Day' }).getByRole('button'));
      await bigEnough(page.getByRole('group', { name: 'Court' }).getByRole('button'));

      await page.getByRole('button', { name: '14:00, CANCEL' }).tap();
      await expect(page.getByRole('group', { name: 'Selected hour' })).toContainText('14:00–15:00');
    });
  }

  /** Today with these hours in place of the usual ones. */
  const mockToday = (page: Page, change: (hours: ReturnType<typeof day>['hours']) => unknown[]) =>
    page.route(`${WEATHER_API_ORIGIN}/outlook/**`, (route) => {
      const body = day('the-gap', TODAY);
      return json(route, 200, { ...body, hours: change(body.hours) });
    });

  test('keeps an hour its own width when it is the only one left', async ({ page }) => {
    await mockApi(page);
    await mockToday(page, (hours) => hours.slice(-1));
    await page.goto('/website-portfolio/padel');
    const hours = page.getByRole('list', { name: 'Hour by hour' }).getByRole('button');
    await expect(hours).toHaveCount(1);
    expect((await hours.boundingBox())!.width).toBeLessThan(80);
  });

  test('keeps a long card title’s time beside it at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 812 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page);
    await mockToday(page, (hours) => hours.map((h) => ({ ...h, verdict: 'CAUTION', reasons: ['GLASS_RAIN'] })));
    await page.goto('/website-portfolio/padel');
    const list = page.getByRole('region', { name: 'Things to watch' });
    const title = (await list.getByRole('button', { name: 'Glass damp from rain' }).boundingBox())!;
    const time = (await list.getByText('12:00–22:00').boundingBox())!;
    expect(time.x).toBeGreaterThanOrEqual(title.x + title.width);
    expect(time.x + time.width).toBeLessThanOrEqual(320 - 24);
  });

  test('holds the hour bar still while another day loads', async ({ page }) => {
    // At 320px today's headline block is taller than the first-load placeholder.
    await page.setViewportSize({ width: 320, height: 812 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page);
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(`${WEATHER_API_ORIGIN}/outlook/${TOMORROW}*`, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    const bar = page.getByRole('list', { name: 'Hour by hour' });
    const before = (await bar.boundingBox())!.y;

    await page.getByRole('button', { name: /16 December/ }).click();
    await expect(page.getByRole('status')).toHaveText('Loading the day…');
    // Polled: the reduced-motion rule leaves a 0.01ms transition, so a height can lag a frame.
    await expect.poll(async () => (await bar.boundingBox())!.y).toBeCloseTo(before, 0);
    release();
    await expect(page.getByRole('heading', { name: 'Not a playing day' })).toBeVisible();
  });

  test('scrolls a day chosen off screen into the row, without moving the page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    const last = page.getByRole('group', { name: 'Day' }).getByRole('button', { name: /28 December/ });
    await expect(last).not.toBeInViewport({ ratio: 1 });

    // tap() would scroll to the button itself; a dispatched click leaves that to the page.
    await last.dispatchEvent('click');
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await expect(last).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('has a header that scrolls away with the page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
    const header = page.locator('header');

    await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
    await expect(header).not.toBeInViewport();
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

/**
 * Visible text that crosses the screen edge, or the edge of a bordered or clipping box around it.
 * Text that scrolls or shortens by design is left out.
 */
function crossingText(page: Page, width: number) {
  return page.evaluate((width) => {
    const skip = '[class*="marqueeMask"], [class*="dayRow"]';
    const problems = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      const text = node.textContent!.trim();
      if (!text || parent.closest(skip) || parent.closest('script, style')) continue;
      if (!parent.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);

      const boxes: { left: number; right: number }[] = [{ left: 0, right: width }];
      let hidden = false;
      for (let el: Element | null = parent; el && el !== document.body; el = el.parentElement) {
        const css = getComputedStyle(el);
        if (css.clip !== 'auto') hidden = true; // screen-reader only
        const bordered = parseFloat(css.borderLeftWidth) > 0 || parseFloat(css.borderRightWidth) > 0;
        if (bordered || css.overflowX !== 'visible') boxes.push(el.getBoundingClientRect());
      }
      if (hidden) continue;
      if (rects.some((r) => boxes.some((b) => r.left < b.left - 1 || r.right > b.right + 1))) problems.add(text);
    }
    return [...problems];
  }, width);
}

test.describe('Text stays inside its box on phones', () => {
  const predictions = [
    { player_name: 'Trent Alexander-Arnold', position: 'DEF', predicted_points: 12.4, haul_probability: 100, chance_of_playing: 75 },
    { player_name: 'Dominic Calvert-Lewin', position: 'FWD', predicted_points: 9.2, haul_probability: 45, chance_of_playing: 100 },
    { player_name: 'Gianluigi Donnarumma', position: 'GKP', predicted_points: 4.1, haul_probability: 5, chance_of_playing: 0 },
  ];

  for (const width of [320, 375, 402, 430]) {
    test(`on all three pages at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      // Shows every section without waiting for scroll reveals.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      await page.route('**/data/fpl/*.json', (route) => json(route, 200, { gameweek: 25, predictions }));

      await page.goto('/website-portfolio/padel');
      await expect(page.getByRole('heading', { name: 'Play 17:00–22:00' })).toBeVisible();
      expect(await crossingText(page, width), 'padel').toEqual([]);
      await page.getByRole('button', { name: 'Wednesday 16 December, poor day' }).click();
      await expect(page.getByRole('heading', { name: 'Not a playing day' })).toBeVisible();
      expect(await crossingText(page, width), 'padel on a washed-out day').toEqual([]);

      await page.goto('/website-portfolio/fpl');
      await expect(page.getByText('Trent Alexander-Arnold')).toBeVisible();
      expect(await crossingText(page, width), 'fpl').toEqual([]);
      // Names wrap between words (or at a hyphen), never inside one.
      const splitWords = await page.getByRole('rowheader', { name: /Alexander|Calvert|Donnarumma/ }).evaluateAll((cells) =>
        cells.flatMap((cell) => {
          const text = cell.firstChild!;
          return [...text.textContent!.matchAll(/[^ -]+/g)]
            .filter((word) => {
              const range = document.createRange();
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              return range.getClientRects().length > 1;
            })
            .map((word) => word[0]);
        }),
      );
      expect(splitWords, 'fpl names').toEqual([]);
      // Table cells have no side borders, so text that spills runs into the next column unnoticed above.
      const spilled = await page.locator('main th, main td').evaluateAll((cells) =>
        cells.flatMap((cell) => {
          const edge = cell.getBoundingClientRect().right + 1;
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          const found: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent!.trim();
            const range = document.createRange();
            range.selectNodeContents(node);
            // "Rank" is for screen readers only.
            if (text !== 'Rank' && [...range.getClientRects()].some((r) => r.right > edge)) found.push(text);
          }
          return found;
        }),
      );
      expect(spilled, 'fpl cells').toEqual([]);

      await page.goto('/website-portfolio/');
      await expect(page.locator('#projects h3').first()).toBeVisible();
      expect(await crossingText(page, width), 'home').toEqual([]);
    });
  }
});

test.describe('Padel weather page on a hot day', () => {
  /** The Gap, hot from 12:00 to 17:00 and mild after. */
  async function mockHotDay(page: Page) {
    await mockApi(page);
    await page.route(`${WEATHER_API_ORIGIN}/outlook/**`, (route) => {
      const body = day('the-gap', TODAY);
      // 14:00 also has strong wind, which the hot card has to name.
      const hours = body.hours.map((h, i) => ({
        ...h,
        verdict: i === 2 ? 'CAUTION' : 'PLAY',
        reasons: [i === 2 ? 'WIND_CAUTION' : 'WIND_OK', ...(i < 5 ? ['COMFORT_HOT'] : [])],
        tempC: 34,
        feelsLikeC: i < 5 ? 38 : 30,
      }));
      return json(route, 200, { ...body, hours });
    });
  }

  const ORANGE = 'rgb(255, 154, 77)';

  test('keeps pressed buttons, day markers, the legend and the sun in forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await mockHotDay(page);
    await page.goto('/website-portfolio/padel');
    await expect(page.getByRole('heading', { name: 'Play 12:00–22:00' })).toBeVisible();
    const outlined = (target: Locator) => expect(target).toHaveCSS('outline-style', 'solid');

    await outlined(page.getByRole('button', { name: 'The Gap' }));
    await outlined(page.getByRole('group', { name: 'Day' }).getByRole('button', { pressed: true }));
    await outlined(page.getByRole('list', { name: 'Hour by hour' }).getByRole('button', { pressed: true }));
    await outlined(page.locator('[class*="marker"]').first());
    await outlined(page.locator('[class*="swatch"]').first());
    // A dark sun is lost on a bar that forced colours may also turn dark.
    await expect(page.locator('[class*="slot"] svg').first()).not.toHaveCSS('stroke', 'rgb(13, 17, 23)');

    await page.goto('/website-portfolio/fpl');
    await outlined(page.getByRole('button', { name: 'All' }));
  });

  test('shows hot hours as playable, with their own label, icon and card', async ({ page }) => {
    await mockHotDay(page);
    await page.goto('/website-portfolio/padel');

    await expect(page.getByRole('heading', { name: 'Play 12:00–22:00' })).toBeVisible();
    const hot = page.getByRole('button', { name: '12:00, hot but playable' });
    await expect(hot).toHaveCSS('background-color', ORANGE); // selected, so filled
    await expect(hot.locator('svg')).toBeVisible();
    await expect(page.getByRole('button', { name: '17:00, PLAY' }).locator('svg')).toHaveCount(0);

    const detail = page.getByRole('group', { name: 'Selected hour' });
    await expect(detail.getByText('Hot, playable')).toBeVisible();
    await expect(detail.getByText('Feels like 38°C.')).toBeVisible();
    await expect(detail.getByText('34°')).toHaveCSS('color', ORANGE);

    await expect(page.getByRole('heading', { name: 'Hot', exact: true })).toBeVisible();
    await expect(page.getByText('12:00–17:00')).toBeVisible();
    await expect(page.getByText('Playable. Bring extra water.')).toBeVisible();
    // On phones too: the selected 12:00 hour would not mention the wind.
    await expect(page.getByText('Feels like 38°C. Also strong wind.')).toBeVisible();

    const legend = page.locator('[class*="barLegend"]');
    await expect(legend).toHaveText(/Play\s*Hot, playable\s*Caution\s*Cancel/);
    await expect(legend.locator('svg')).toBeVisible();
  });

  for (const width of [320, 375, 430, 768, 769, 1024, 1280]) {
    test(`keeps a hot day inside the screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockHotDay(page);
      await page.goto('/website-portfolio/padel');
      await expect(page.getByRole('heading', { name: 'Play 12:00–22:00' })).toBeVisible();
      expect(await crossingText(page, width)).toEqual([]);
      // The page hides sideways overflow, so measure the boxes themselves.
      const outside = await page
        .locator('[class*="slot"], [class*="detail"], [class*="watchCard"], [class*="barLegend"] > span')
        .evaluateAll(
          (els, width) =>
            els
              .map((el) => ({ name: el.className, box: el.getBoundingClientRect() }))
              .filter(({ box }) => box.width > 0 && (box.left < 0 || box.right > width))
              .map(({ name }) => name),
          width,
        );
      expect(outside).toEqual([]);
      // The sun sits inside its hour, clear of the label.
      const hot = page.getByRole('button', { name: '13:00, hot but playable' });
      const [slot, sun, label] = await Promise.all(
        [hot, hot.locator('svg'), hot.locator('[class*="slotHour"]')].map(async (l) => (await l.boundingBox())!),
      );
      expect(sun.y).toBeGreaterThanOrEqual(slot.y);
      expect(sun.y + sun.height).toBeLessThanOrEqual(label.y);
      expect(Math.abs(sun.x + sun.width / 2 - (slot.x + slot.width / 2))).toBeLessThanOrEqual(1);
    });
  }
});
