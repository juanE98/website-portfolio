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
 * Today at Landers Pocket, the court the page opens on: earlier hours have passed, so cells start at
 * 12:00; strong wind that hour and a storm 14:00–17:00. Tomorrow: rain all day. The Gap: strong wind
 * all day.
 */
function day(location: string, d: string) {
  const first = d === TODAY ? 12 : 7;
  const hours = [];
  for (let h = first; h < 22; h++) {
    const breezy = location === 'the-gap';
    const stormy = !breezy && (d === TOMORROW || (h >= 14 && h < 17));
    const windy = breezy || (d === TODAY && h === 12);
    hours.push({
      start: `${d}T${hh(h)}`,
      end: `${d}T${hh(h + 1)}`,
      verdict: stormy ? 'CANCEL' : windy ? 'CAUTION' : 'PLAY',
      score: stormy ? 20 : 92,
      confidence: 84,
      tier: 'T2_OBS_AUGMENTED',
      reasons: stormy ? ['RAIN_RISK', 'WIND_OK'] : windy ? ['WIND_CAUTION'] : ['WIND_OK'],
      rainPct: stormy ? 85 : 5,
      rainMm: stormy ? 4.2 : 0,
      windKmh: 12,
      gustKmh: windy ? 50 : 20,
      tempC: 27,
      feelsLikeC: 29,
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

/** Today at Landers Pocket with these hours in place of the usual ones, and any extra day fields. */
const mockToday = (page: Page, change: (hours: ReturnType<typeof day>['hours']) => unknown[], extra = {}) =>
  page.route(`${WEATHER_API_ORIGIN}/outlook/**`, (route) => {
    const body = day('landers-pocket', TODAY);
    return json(route, 200, { ...body, ...extra, hours: change(body.hours) });
  });

const calendar = (page: Page) => page.getByRole('group', { name: 'Day' });
const summary = (page: Page) => page.getByRole('region', { name: 'Day summary' });
const headline = (page: Page) => summary(page).getByRole('heading', { level: 2 });
const stretches = (page: Page) => page.getByRole('list', { name: 'The day in order' }).getByRole('listitem');

test.describe('Padel weather page', () => {
  test('opens on Landers Pocket, with the answer and the day in order', async ({ page }) => {
    const requests: string[] = [];
    await mockApi(page, requests);
    await page.goto('/website-portfolio/padel');

    await expect(page.getByRole('heading', { level: 1, name: 'Court Weather' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Landers Pocket' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Pick a day' })).toBeVisible();
    await expect(summary(page).getByText('Today at Landers Pocket')).toBeVisible();
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    await expect(summary(page).getByText('Also 13:00–14:00. Forecast confidence 84%.')).toBeVisible();
    await expect(stretches(page)).toHaveText([
      /^12:00–13:00\s*Take care\s*.*gusts 50 km\/h\..*keep lobs low\.\s*Up to 27°, 5% rain$/i,
      // A good stretch has no note.
      /^13:00–14:00\s*Good to play\s*Up to 27°, 5% rain$/,
      // A cancelled one gives the reason alone.
      /^14:00–17:00\s*Avoid\s*85% chance of rain, up to 4\.2 mm\.\s*Up to 27°$/,
      /^17:00–22:00\s*Good to play\s*Up to 27°, 5% rain$/,
    ]);
    expect(requests).toContain('/outlook?location=landers-pocket');
    expect(requests).toContain(`/outlook/${TODAY}?location=landers-pocket`);
    expect(requests.filter((r) => !r.endsWith('location=landers-pocket'))).toEqual([]);
    // The mock sends no sunset or UV, as the service does today: nothing is said about either.
    await expect(summary(page).locator('p')).toHaveText(['Today at Landers Pocket', 'Also 13:00–14:00. Forecast confidence 84%.']);
  });

  test('switches court', async ({ page }) => {
    const requests: string[] = [];
    await mockApi(page, requests);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');

    await page.getByRole('button', { name: 'The Gap' }).click();
    await expect(headline(page)).toHaveText('Take care 12:00–22:00');
    await expect(summary(page).getByText('Today at The Gap')).toBeVisible();
    await expect(summary(page).getByText('Forecast confidence 84%.')).toBeVisible();
    await expect(stretches(page)).toHaveText([/^12:00–22:00\s*Take care/]);
    await expect(page.getByRole('button', { name: 'The Gap' })).toHaveAttribute('aria-pressed', 'true');
    expect(requests).toContain('/outlook?location=the-gap');
    expect(requests).toContain(`/outlook/${TODAY}?location=the-gap`);
  });

  test('picks another day by mouse', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');

    const days = calendar(page).getByRole('button');
    await expect(days).toHaveCount(14);
    await expect(days.first()).toHaveText(/^Today\s*15\s*Good$/);
    await expect(calendar(page).getByRole('button', { name: 'Monday 28 December, not forecast yet' })).toHaveText(/^28\s*–$/);

    const wednesday = calendar(page).getByRole('button', { name: 'Wednesday 16 December, poor day' });
    await expect(wednesday).toHaveText(/^16\s*Poor$/);
    await wednesday.click();
    await expect(wednesday).toHaveAttribute('aria-pressed', 'true');
    await expect(headline(page)).toHaveText('Not a playing day');
    await expect(summary(page).getByText('Wed 16 Dec at Landers Pocket')).toBeVisible();
    await expect(stretches(page)).toHaveText([/^07:00–22:00\s*Avoid/]);
  });

  test('picks another day by keyboard', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');

    // Tab goes from the court switch into the calendar, one day at a time.
    await page.getByRole('button', { name: 'Landers Pocket' }).focus();
    await page.keyboard.press('Tab');
    await expect(calendar(page).getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Tab');
    const wednesday = calendar(page).getByRole('button', { name: 'Wednesday 16 December, poor day' });
    await expect(wednesday).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(wednesday).toHaveAttribute('aria-pressed', 'true');
    await expect(headline(page)).toHaveText('Not a playing day');
  });

  for (const width of [320, 1280]) {
    test(`puts each date under its weekday, all 14 in view across ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      await page.goto('/website-portfolio/padel');
      const days = calendar(page).getByRole('button');
      await expect(days).toHaveCount(14);
      const box = async (target: Locator) => (await target.boundingBox())!;

      // Tue 15 (the first date), Wed 16, Sun 20, Mon 21 and Mon 28.
      for (const [i, weekday] of [[0, 'Tue'], [1, 'Wed'], [5, 'Sun'], [6, 'Mon'], [13, 'Mon']] as const) {
        const [date, label] = [await box(days.nth(i)), await box(page.getByText(weekday, { exact: true }))];
        expect(Math.abs(date.x + date.width / 2 - (label.x + label.width / 2)), `day ${i} under ${weekday}`).toBeLessThan(2);
      }
      expect((await box(days.nth(6))).y).toBeGreaterThan((await box(days.nth(5))).y);

      expect(await calendar(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      for (const day of await days.all()) {
        const { x, width: w } = await box(day);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(width);
      }
    });
  }

  test('keeps the calendar and page still while another day loads', async ({ page }) => {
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
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    await page.evaluate(() => window.scrollTo({ top: 100, behavior: 'instant' }));
    const place = async () => ({
      scroll: await page.evaluate(() => window.scrollY),
      calendar: Math.round((await calendar(page).boundingBox())!.y),
    });
    const before = await place();
    expect(before.scroll).toBe(100);

    // A dispatched click, so that Playwright does no scrolling of its own.
    await calendar(page).getByRole('button', { name: /16 December/ }).dispatchEvent('click');
    await expect(page.getByRole('status')).toHaveText('Loading the day…');
    // Polled: the reduced-motion rule leaves a 0.01ms transition, so a height can lag a frame.
    await expect.poll(place).toEqual(before);
    release();
    await expect(headline(page)).toHaveText('Not a playing day');
    await expect.poll(place).toEqual(before);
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

  for (const width of [320, 375, 402, 430]) {
    test(`has days and courts big enough to tap at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      // Measured mid-entrance, a 44px button can read 43.99998.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      await page.goto('/website-portfolio/padel');
      const days = calendar(page).getByRole('button');
      await expect(days).toHaveCount(14);
      const boxes = await Promise.all((await days.all()).map(async (d) => (await d.boundingBox())!));
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        // Seven columns inside the side margins leave less than 44px each below about 380px.
        if (width >= 402) expect(box.width).toBeGreaterThanOrEqual(44);
      }
      const overlaps = boxes.flatMap((a, i) =>
        boxes
          .slice(i + 1)
          .filter((b) => a.x + a.width > b.x + 0.5 && b.x + b.width > a.x + 0.5 && a.y + a.height > b.y + 0.5 && b.y + b.height > a.y + 0.5),
      );
      expect(overlaps).toEqual([]);
      for (const court of await page.getByRole('group', { name: 'Court' }).getByRole('button').all()) {
        const box = (await court.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }

      await days.nth(1).tap();
      await expect(headline(page)).toHaveText('Not a playing day');
    });
  }

  test('has a header that scrolls away with the page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    const header = page.locator('header');

    await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
    await expect(header).not.toBeInViewport();
  });
});

/** How each button of a group draws its ::before marker. */
const markers = (group: Locator) =>
  group.getByRole('button').evaluateAll((buttons) =>
    buttons.map((button) => {
      const { boxShadow, transform } = getComputedStyle(button, '::before');
      return { marked: boxShadow !== 'none', transform };
    }),
  );
const markedOnly = (count: number, on: number) =>
  Array.from({ length: count }, (_, i) => ({ marked: i === on, transform: 'none' }));

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('Padel weather motion on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('ends the outline on the chosen day after quick taps', async ({ page }) => {
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    const days = calendar(page).getByRole('button');

    for (const i of [5, 9, 2]) await days.nth(i).tap();
    // Still sliding, and the page no wider for the lines on their way in.
    expect(
      await days.nth(2).evaluate((el) =>
        el.getAnimations({ subtree: true }).some((a) => (a.effect as KeyframeEffect).pseudoElement === '::before'),
      ),
    ).toBe(true);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await expect(days.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => markers(calendar(page))).toEqual(markedOnly(14, 2));
  });

  test('does not move the calendar while another court loads', async ({ page }) => {
    await mockApi(page);
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(`${WEATHER_API_ORIGIN}/outlook?location=the-gap`, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    const place = () =>
      calendar(page).evaluate((el: HTMLElement) => [el.offsetTop, el.offsetHeight, el.getBoundingClientRect().top]);
    // The entrances are over.
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    const before = await place();

    await page.getByRole('button', { name: 'The Gap' }).tap();
    await expect(page.getByRole('status')).toHaveText('Loading the outlook…');
    await expect(page.locator('[aria-busy="true"]')).toHaveCSS('opacity', '0.5');
    expect(await place()).toEqual(before);
    release();
    await expect(summary(page).getByText('Today at The Gap')).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await expect(page.locator('[aria-busy="false"]')).toHaveCSS('opacity', '1');
    expect(await place()).toEqual(before);
  });

  test('switches at once under reduced motion, with the markers on the right buttons', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 17:00–22:00');
    const running = () => page.evaluate(() => document.getAnimations().length);

    await calendar(page).getByRole('button').nth(1).tap();
    await expect(headline(page)).toHaveText('Not a playing day');
    await expect.poll(running).toBe(0);
    await page.getByRole('button', { name: 'The Gap' }).tap();
    await expect(summary(page).getByText('Wed 16 Dec at The Gap')).toBeVisible();
    await expect.poll(running).toBe(0);

    await expect.poll(() => markers(calendar(page))).toEqual(markedOnly(14, 1));
    await expect.poll(() => markers(page.getByRole('group', { name: 'Court' }))).toEqual(markedOnly(2, 0));
  });
});

test('the Projects section links to the padel page, above Auto-Haaland', async ({ page }) => {
  await mockApi(page);
  await page.goto('/website-portfolio/');

  await expect(page.locator('#projects h3')).toHaveText(['Court Weather', 'Auto-Haaland']);
  await page.locator('#projects a[href$="/padel"]').click();
  await expect(page).toHaveURL(/\/padel$/);
  await expect(headline(page)).toHaveText('Play 17:00–22:00');
});

/**
 * Visible text that crosses the screen edge, or the edge of a bordered or clipping box around it.
 * Text that scrolls or shortens by design is left out.
 */
function crossingText(page: Page, width: number) {
  return page.evaluate((width) => {
    const skip = '[class*="marqueeMask"]';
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
      await expect(headline(page)).toHaveText('Play 17:00–22:00');
      expect(await crossingText(page, width), 'padel').toEqual([]);
      await page.getByRole('button', { name: 'Wednesday 16 December, poor day' }).click();
      await expect(headline(page)).toHaveText('Not a playing day');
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
  /** Hot 12:00–17:00 with strong wind at 14:00, mild after, and rain 18:00–20:00. */
  async function mockHotDay(page: Page) {
    await mockApi(page);
    await mockToday(page, (hours) =>
      hours.map((h, i) => {
        const rain = i === 6 || i === 7;
        return {
          ...h,
          verdict: rain ? 'CANCEL' : i === 2 ? 'CAUTION' : 'PLAY',
          reasons: rain ? ['RAIN_RISK'] : [i === 2 ? 'WIND_CAUTION' : 'WIND_OK', ...(i < 5 ? ['COMFORT_HOT'] : [])],
          rainPct: rain ? 85 : 5,
          rainMm: rain ? 4.2 : 0,
          tempC: 34,
          feelsLikeC: i < 5 ? 38 : 30,
        };
      }),
    );
  }

  test('counts hot hours as playable, and says to avoid the cancelled ones', async ({ page }) => {
    await mockHotDay(page);
    await page.goto('/website-portfolio/padel');

    await expect(headline(page)).toHaveText('Play 12:00–18:00');
    await expect(summary(page).getByText('Also 20:00–22:00. Forecast confidence 84%.')).toBeVisible();
    await expect(stretches(page)).toHaveText([
      /^12:00–17:00\s*Hot but playable\s*Feels like 38°C\..*Also strong wind\..*Bring extra water\.\s*Up to 34°, 5% rain$/,
      /^17:00–18:00\s*Good to play/,
      /^18:00–20:00\s*Avoid\s*85% chance of rain, up to 4\.2 mm\./,
      /^20:00–22:00\s*Good to play/,
    ]);
  });

  test('keeps the chosen court and day, and the quality words, in forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await mockHotDay(page);
    await page.goto('/website-portfolio/padel');
    await expect(headline(page)).toHaveText('Play 12:00–18:00');
    const outlined = (target: Locator) => expect(target).toHaveCSS('outline-style', 'solid');

    await outlined(page.getByRole('button', { name: 'Landers Pocket' }));
    // Fills and shadows are dropped, so the chosen day needs an outline or border of its own.
    const edge = (target: Locator) =>
      target.evaluate((el) => {
        const css = getComputedStyle(el);
        return [css.outlineStyle, css.outlineWidth, css.borderTopStyle, css.borderTopWidth].join(' ');
      });
    const days = calendar(page).getByRole('button');
    expect(await edge(days.first())).not.toBe(await edge(days.nth(2)));
    await expect(days.first().getByText('Good', { exact: true })).toBeVisible();
    await expect(days.nth(1).getByText('Poor', { exact: true })).toBeVisible();
    await expect(days.last().getByText('–', { exact: true })).toBeVisible();

    await page.goto('/website-portfolio/fpl');
    await outlined(page.getByRole('button', { name: 'All' }));
  });

  for (const width of [320, 1280]) {
    test(`shows a too hot day inside the screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      // Too hot 12:00–17:00 with strong wind at 14:00, mild after.
      await mockToday(
        page,
        (hours) =>
          hours.map((h, i) => ({
            ...h,
            verdict: i < 5 ? 'CAUTION' : 'PLAY',
            reasons: i < 5 ? [i === 2 ? 'WIND_CAUTION' : 'WIND_OK', 'COMFORT_HOT', 'COMFORT_TOO_HOT'] : ['WIND_OK'],
            feelsLikeC: i < 5 ? 36 : 30,
            uvIndex: i < 5 ? 10 : 1,
          })),
        { sunset: '18:45' },
      );
      await page.goto('/website-portfolio/padel');

      await expect(headline(page)).toHaveText('Play 17:00–22:00');
      await expect(stretches(page)).toHaveText([
        /^12:00–17:00\s*Too hot\s*High heat stress, feels like 36°C\. Also strong wind\. Pick a cooler hour\./,
        /^17:00–22:00\s*Good to play/,
      ]);
      await expect(summary(page).getByText('Nicest 17:00–18:45: low UV and still light. Sunset at 18:45.')).toBeVisible();
      await expect(summary(page).getByText('Sun protection 12:00–17:00, UV up to 10.')).toBeVisible();
      expect(await crossingText(page, width)).toEqual([]);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    });
  }

  for (const width of [320, 375, 430, 768, 769, 1024, 1280]) {
    test(`keeps a day of many stretches inside the screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockApi(page);
      // A new stretch every hour, the longest labels and notes among them.
      await mockToday(page, (hours) =>
        hours.map((h, i) => ({
          ...h,
          verdict: i % 2 ? 'CAUTION' : 'PLAY',
          reasons: i % 2 ? ['GLASS_RAIN', 'MODEL_DISAGREEMENT'] : ['COMFORT_HOT', 'WIND_CAUTION'],
        })),
      );
      await page.goto('/website-portfolio/padel');
      await expect(stretches(page)).toHaveCount(10);
      expect(await crossingText(page, width)).toEqual([]);
      // The page hides sideways overflow, so measure the boxes themselves.
      const outside = await summary(page)
        .locator('*')
        .evaluateAll(
          (els, width) =>
            els
              .map((el) => ({ name: el.textContent, box: el.getBoundingClientRect() }))
              .filter(({ box }) => box.width > 1 && (box.left < 0 || box.right > width))
              .map(({ name }) => name),
          width,
        );
      expect(outside).toEqual([]);
    });
  }
});
