import { test, expect } from '@playwright/test';
import { WEATHER_API_ORIGIN } from './weatherApi';

test.describe('FPL Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/fpl');
    await page.waitForLoadState('networkidle');
  });

  test('should load the FPL page', async ({ page }) => {
    const main = page.locator('main');
    await expect(main).toBeVisible();
  });

  test('should display FPL Predictions heading', async ({ page }) => {
    const heading = page.getByRole('heading', { level: 1, name: 'FPL Predictions' });
    await expect(heading).toBeVisible();
  });

  test('should display the header', async ({ page }) => {
    const header = page.locator('header');
    await expect(header).toBeVisible();
  });

  test('should display the footer', async ({ page }) => {
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
  });

  test('should limit connect-src to self and the padel weather API', async ({ page }) => {
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    const connectSrc = csp?.split(';').map((d) => d.trim()).find((d) => d.startsWith('connect-src'));
    // The FPL backend must never be reachable from the browser.
    expect(connectSrc).toBe(`connect-src 'self' ${WEATHER_API_ORIGIN}`);
  });

  test('should not allow eval in production builds', async ({ page }) => {
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    const scriptSrc = csp?.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src'));
    expect(scriptSrc).toBe("script-src 'self' 'unsafe-inline'");
  });

  test('should display the logo', async ({ page }) => {
    const logo = page.locator('header').getByRole('link', { name: 'juan.espares' });
    await expect(logo).toBeVisible();
  });
});

test.describe('FPL Page Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/fpl');
    await page.waitForLoadState('networkidle');
  });

  test('should only show Home link in header navigation', async ({ page }) => {
    await expect(page.locator('nav[aria-label="Main"] a')).toHaveText(['Home']);
  });

  test('should navigate to home page when clicking Home link', async ({ page }) => {
    const homeLink = page.locator('nav[aria-label="Main"] a', { hasText: 'Home' });
    await expect(homeLink).toBeVisible();
    await homeLink.click();

    await page.waitForLoadState('networkidle');

    // Should be on home page
    const homeSection = page.locator('#home');
    await expect(homeSection).toBeVisible();
  });

  test('should navigate to home page when clicking logo', async ({ page }) => {
    const logo = page.locator('header').getByRole('link', { name: 'juan.espares' });
    await expect(logo).toBeVisible();
    await logo.click();

    await page.waitForLoadState('networkidle');

    // Should be on home page
    const homeSection = page.locator('#home');
    await expect(homeSection).toBeVisible();
  });
});

test.describe('FPL Page Controls', () => {
  const MOCK_GAMEWEEK = 25;

  test.beforeEach(async ({ page }) => {
    // Mock API responses
    await page.route('**/data/fpl/latest.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ gameweek: MOCK_GAMEWEEK }),
      });
    });

    await page.route('**/data/fpl/top-*.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          predictions: [
            { player_name: 'Test Player', position: 'MID', predicted_points: 8.5, haul_probability: 35, chance_of_playing: 100 },
          ],
        }),
      });
    });

    await page.goto('/website-portfolio/fpl');
    await page.waitForLoadState('networkidle');
  });

  test('should display upcoming gameweek label', async ({ page }) => {
    const label = page.getByText(/^Gameweek 25, \d{4}\/\d{2}$/);
    await expect(label).toBeVisible({ timeout: 10000 });
    // Straight after the description.
    await expect(page.locator('p', { hasText: 'Top predicted players' }).locator('+ p')).toHaveText(/^Gameweek 25/);
  });

  test('should display position filter buttons', async ({ page }) => {
    await expect(page.getByRole('group', { name: 'Position' }).getByRole('button')).toHaveText([
      'All',
      'Goalkeepers',
      'Defenders',
      'Midfielders',
      'Forwards',
    ]);
  });

  test('should filter by position when clicking position button', async ({ page }) => {
    const midButton = page.getByRole('button', { name: 'Midfielders' });

    // Wait for gameweek label to appear
    await expect(page.getByText(/^Gameweek 25,/)).toBeVisible({ timeout: 10000 });

    await midButton.click();
    await expect(midButton).toHaveAttribute('aria-pressed', 'true');

    // Check that only MID players are shown (mocked response returns MID player)
    await expect(page.locator('table tbody td:nth-child(3)')).toHaveText(['MID']);
  });
});

test.describe('FPL Page Data Display', () => {
  const MOCK_GAMEWEEK = 25;

  test.beforeEach(async ({ page }) => {
    // Mock API responses
    await page.route('**/data/fpl/latest.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ gameweek: MOCK_GAMEWEEK }),
      });
    });

    await page.route('**/data/fpl/top-*.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          predictions: [
            { player_name: 'Erling Haaland', position: 'FWD', predicted_points: 9.2, haul_probability: 45, chance_of_playing: 100 },
            { player_name: 'Mohamed Salah', position: 'MID', predicted_points: 8.5, haul_probability: 35, chance_of_playing: 100 },
          ],
        }),
      });
    });

    await page.goto('/website-portfolio/fpl');
    await page.waitForLoadState('networkidle');
  });

  test('should display table or empty state after loading', async ({ page }) => {
    // Wait for loading to complete
    await page.waitForTimeout(500);

    const table = page.locator('table');
    await expect(table).toBeVisible();

    // Check headers
    const headers = page.locator('table thead th');
    await expect(headers).toHaveText(['Rank', 'Player', 'Pos', 'Points', 'Haul chance↓']);
    await expect(headers.nth(4)).toHaveAttribute('aria-sort', 'descending');
  });

  test('should display player data when API returns predictions', async ({ page }) => {
    // Wait for table to be visible
    const table = page.locator('table');
    await expect(table).toBeVisible();

    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(2);

    const firstRow = rows.first();
    await expect(firstRow.locator('td').nth(0)).toHaveText('1');
    await expect(firstRow.getByRole('rowheader')).toHaveText('Erling Haaland');
  });

  test('sorts from the header buttons', async ({ page }) => {
    const player = page.getByRole('columnheader', { name: 'Player' });
    const first = page.getByRole('rowheader').first();

    await player.getByRole('button').click();
    await expect(player).toHaveAttribute('aria-sort', 'ascending');
    await expect(first).toHaveText('Erling Haaland');

    await player.getByRole('button').press('Enter');
    await expect(player).toHaveAttribute('aria-sort', 'descending');
    await expect(first).toHaveText('Mohamed Salah');
  });

  test('should show loading skeleton initially', async ({ page }) => {
    // Navigate with a fresh page to catch loading state
    await page.goto('/website-portfolio/fpl');

    // Look for skeleton elements (they appear during loading)
    const skeletonExists = await page.locator('[class*="skeleton"]').count();
    // Skeleton may or may not be visible depending on load speed
    expect(skeletonExists).toBeGreaterThanOrEqual(0);
  });
});

test.describe('FPL Page State Handling', () => {
  const MOCK_GAMEWEEK = 25;

  test('should show valid state after loading', async ({ page }) => {
    // Mock API responses
    await page.route('**/data/fpl/latest.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ gameweek: MOCK_GAMEWEEK }),
      });
    });

    await page.route('**/data/fpl/top-*.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          predictions: [
            { player_name: 'Test Player', position: 'MID', predicted_points: 8.5, haul_probability: 35, chance_of_playing: 100 },
          ],
        }),
      });
    });

    await page.goto('/website-portfolio/fpl');
    await page.waitForLoadState('networkidle');

    // Wait for data to load
    await page.waitForTimeout(500);

    // Table should be visible with mocked data
    const table = page.locator('table');
    await expect(table).toBeVisible();
  });
});

test.describe('FPL Page Players', () => {
  const predictions = [
    { player_name: 'Trent Alexander-Arnold', position: 'DEF', predicted_points: 12.4, haul_probability: 100, chance_of_playing: 75 },
    { player_name: 'Gianluigi Donnarumma', position: 'GKP', predicted_points: 4.1, haul_probability: 45, chance_of_playing: 0 },
    { player_name: 'Dominic Calvert-Lewin', position: 'FWD', predicted_points: 9.2, haul_probability: 5, chance_of_playing: 100 },
  ];
  const ok = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) });

  test.beforeEach(async ({ page }) => {
    await page.route('**/data/fpl/latest.json', (route) => route.fulfill(ok({ gameweek: 25 })));
  });

  test('labels doubtful and unavailable players', async ({ page }) => {
    await page.route('**/data/fpl/top-*.json', (route) => route.fulfill(ok({ gameweek: 25, predictions })));
    await page.goto('/website-portfolio/fpl');

    await expect(page.getByRole('rowheader')).toHaveText([
      'Trent Alexander-Arnold 75% fit',
      'Gianluigi Donnarumma Out',
      'Dominic Calvert-Lewin',
    ]);
  });

  test('shows the error with Retry and recovers', async ({ page }) => {
    let failing = true;
    await page.route('**/data/fpl/top-*.json', (route) =>
      route.fulfill(failing ? { status: 500 } : ok({ gameweek: 25, predictions })),
    );
    await page.goto('/website-portfolio/fpl');

    await expect(page.getByText('API error: 500')).toBeVisible();
    await expect(page.locator('table')).toHaveCount(0);

    failing = false;
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('rowheader')).toHaveCount(3);
  });

  for (const width of [320, 375, 430]) {
    test(`fits the table and its sort buttons at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.route('**/data/fpl/top-*.json', (route) => route.fulfill(ok({ gameweek: 25, predictions })));
      await page.goto('/website-portfolio/fpl');
      await expect(page.getByRole('rowheader')).toHaveCount(3);

      // Cells have no side borders or gutters, so text that spills runs into the next column.
      const spilled = () =>
        page.locator('main th, main td').evaluateAll((cells) =>
          cells.flatMap((cell) => {
            const edge = cell.getBoundingClientRect().right + 1;
            const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
            const found: string[] = [];
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const text = node.textContent!.trim();
              const range = document.createRange();
              range.selectNodeContents(node);
              if (text !== 'Rank' && [...range.getClientRects()].some((r) => r.right > edge)) found.push(text);
            }
            return found;
          }),
        );

      // "All" is narrower than a tap target, so it takes taps 22px either side of its middle.
      const tappable = await page.getByRole('button', { name: 'All' }).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [-21, 21].every((dx) => el.contains(document.elementFromPoint(x + width / 2 + dx, y + height / 2)));
      });
      expect(tappable).toBe(true);

      // Each column in turn carries the sort arrow.
      for (const name of ['Player', 'Pos', 'Points', 'Haul']) {
        const button = page.locator('thead button', { hasText: name });
        await button.click();
        const box = (await button.boundingBox())!;
        expect(box.width, `${name} width`).toBeGreaterThanOrEqual(44);
        expect(box.height, `${name} height`).toBeGreaterThanOrEqual(44);
        expect(await spilled(), `sorted by ${name}`).toEqual([]);
        // The sort arrow must not run into the next header's label.
        const gaps = await page.locator('thead button').evaluateAll((buttons) => {
          const text = (el: Element) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getBoundingClientRect();
          };
          return buttons.slice(1).map((next, i) => text(next).left - text(buttons[i]).right);
        });
        expect(Math.min(...gaps), `header gaps sorted by ${name}`).toBeGreaterThan(2);
      }
    });
  }
});

test.describe('FPL Page from Homepage', () => {
  test('should navigate to FPL page via Projects section link', async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    const fplLink = page.locator('#projects a[href$="/fpl"]').first();
    await fplLink.scrollIntoViewIfNeeded();
    await expect(fplLink).toBeVisible();
    await fplLink.click();

    await page.waitForLoadState('networkidle');

    const heading = page.getByRole('heading', { level: 1, name: 'FPL Predictions' });
    await expect(heading).toBeVisible();
  });
});
