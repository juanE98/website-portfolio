import { test, expect, type Page, type Route } from '@playwright/test';
import { WEATHER_API_ORIGIN } from './weatherApi';

/** What the in-page helpers below put on `window.motion`. */
interface Motion {
  /** Every part that fades or moves into place, and is displayed. */
  parts: () => HTMLElement[];
  opacity: (el: Element) => number;
  /** At full opacity and where it belongs. */
  rest: (el: Element, pseudo?: string) => boolean;
  unsettled: () => string[];
  frame: () => Promise<number>;
  /** Scrolls like a finger, `speed` px per ms, calling `each` every frame. */
  scroll: (to: number, speed: number, each?: () => void) => Promise<void>;
}
declare global {
  interface Window {
    motion: Motion;
  }
}

function helpers() {
  const PARTS = [
    '.reveal',
    '.unmask > span',
    '.enter',
    '[class*="_boot"] > div',
    '[class*="_intro"] > *',
    '#about [class*="_req"]',
    '#about [class*="_obj"] > span',
    'ol[aria-label] > li',
    'tbody tr',
    '[class*="calendarHeading"]',
    '[class*="weekdays"]',
    '[aria-label="Day"] > button',
  ].join();
  const parts = () => [...document.querySelectorAll<HTMLElement>(PARTS)].filter((el) => el.getClientRects().length > 0);
  const opacity = (el: Element) => {
    let product = 1;
    for (let e: Element | null = el; e; e = e.parentElement) product *= +getComputedStyle(e).opacity;
    return product;
  };
  const rest = (el: Element, pseudo?: string) => {
    const { transform } = getComputedStyle(el, pseudo);
    const still = transform === 'none' || new DOMMatrixReadOnly(transform).isIdentity;
    return still && (pseudo ? +getComputedStyle(el, pseudo).opacity : opacity(el)) > 0.99;
  };
  const frame = () => new Promise<number>(requestAnimationFrame);

  window.motion = {
    parts,
    opacity,
    rest,
    frame,
    unsettled: () =>
      parts()
        .filter((el) => !rest(el))
        .map((el) => `${el.tagName.toLowerCase()} ${el.textContent!.trim().slice(0, 30)}`),
    scroll: async (to, speed, each) => {
      const target = Math.max(0, Math.min(to, document.documentElement.scrollHeight - innerHeight));
      let last = await frame();
      while (Math.abs(target - scrollY) > 1) {
        const now = await frame();
        // Capped, so that a long frame does not turn into a jump.
        const step = speed * Math.min(now - last, 32);
        last = now;
        window.scrollTo({ top: scrollY + Math.sign(target - scrollY) * Math.min(step, Math.abs(target - scrollY)), behavior: 'instant' });
        each?.();
      }
    },
  };
}

const json = (route: Route, body: unknown) =>
  route.fulfill({
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });

const COURTS = [
  { id: 'the-gap', name: 'The Gap' },
  { id: 'landers-pocket', name: 'Landers Pocket' },
];
const date = (i: number) => new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10);

/** Enough of both APIs for the two feature pages to show their full content. */
async function mockData(page: Page) {
  await page.route('**/data/fpl/latest.json', (route) => json(route, { gameweek: 25 }));
  await page.route('**/data/fpl/top-*.json', (route) =>
    json(route, {
      gameweek: 25,
      predictions: Array.from({ length: 15 }, (_, i) => ({
        player_name: i === 0 ? 'Alexander-Arnold' : `Player Number ${i}`,
        position: ['GKP', 'DEF', 'MID', 'FWD'][i % 4],
        predicted_points: 9 - i * 0.3,
        haul_probability: 45 - i * 2,
        chance_of_playing: i === 3 ? 50 : 100,
      })),
    })
  );
  await page.route(`${WEATHER_API_ORIGIN}/**`, (route) => {
    const url = new URL(route.request().url());
    const location = COURTS.find((c) => c.id === url.searchParams.get('location')) ?? COURTS[0];
    const sources = [{ name: 'Open-Meteo', url: 'https://open-meteo.com/' }];
    if (url.pathname.endsWith('/outlook'))
      return json(route, {
        updatedAt: '2026-12-15T02:00:00Z',
        timezone: 'Australia/Brisbane',
        location: { ...location, latitude: -27.4, longitude: 153 },
        locations: COURTS,
        playHours: { start: '07:00', end: '22:00' },
        days: Array.from({ length: 14 }, (_, i) => ({
          date: date(i),
          pending: false,
          quality: 'GOOD',
          counts: { PLAY: 12, CAUTION: 0, CANCEL: 3 },
          confidence: 84,
          tier: 'T1_MODEL',
        })),
        sources,
      });
    const day = url.pathname.split('/').pop()!;
    const hours = Array.from({ length: 15 }, (_, i) => {
      const at = (h: number) => `${day}T${String(h).padStart(2, '0')}:00`;
      const wet = i >= 5 && i < 8;
      return {
        start: at(7 + i),
        end: at(8 + i),
        verdict: wet ? 'CANCEL' : i < 3 ? 'CAUTION' : 'PLAY',
        score: 90,
        confidence: 84,
        tier: 'T2_OBS_AUGMENTED',
        reasons: wet ? ['RAIN_RISK'] : i < 3 ? ['WIND_CAUTION'] : ['WIND_OK'],
        rainPct: wet ? 85 : 5,
        rainMm: wet ? 4.2 : 0,
        windKmh: 12,
        gustKmh: i < 3 ? 50 : 20,
        tempC: 27,
        feelsLikeC: 29,
      };
    });
    return json(route, { location, date: day, pending: false, confidence: 84, hours, sources });
  });
}

const PAGES = [
  { name: 'home', path: '', ready: '#contact' },
  { name: 'fpl', path: 'fpl', ready: 'tbody th' },
  { name: 'padel', path: 'padel', ready: 'ol[aria-label="The day in order"] li' },
];

async function open(page: Page, { path, ready } = PAGES[0]) {
  await page.goto(`/website-portfolio/${path}`);
  await page.locator(ready).first().waitFor();
  await page.waitForLoadState('networkidle');
}

const unsettled = (page: Page) => page.evaluate(() => window.motion.unsettled());
const width = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(helpers);
  await mockData(page);
});

test.describe('Phone motion', () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phones only');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('a jump of several screens, down or up, shows what it lands on within three frames', async ({ page }) => {
    await open(page);
    const jump = (screens: number) =>
      page.evaluate(async (screens) => {
        const { parts, rest, frame } = window.motion;
        window.scrollTo({ top: screens * innerHeight, behavior: 'instant' });
        for (let i = 0; i < 3; i++) await frame();
        const onScreen = parts().filter((el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return bottom > 0 && top < innerHeight;
        });
        return {
          found: onScreen.length,
          faint: onScreen.filter((el) => !rest(el)).map((el) => el.textContent!.trim().slice(0, 30)),
        };
      }, screens);

    // Short of the end, where everything left is shown anyway; then back up past blocks never seen.
    for (const screens of [3.5, 1.5]) {
      const { found, faint } = await jump(screens);
      expect(found, `parts on screen ${screens} screens down`).toBeGreaterThan(0);
      expect(faint, `${screens} screens down`).toEqual([]);
    }
  });

  test('on a slow scroll every block is seen moving, and none waits far up the screen', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(async () => {
      const { parts, opacity, scroll, frame } = window.motion;
      const look = (el: Element) => `${opacity(el).toFixed(3)} ${getComputedStyle(el).transform}`;
      const name = (el: Element) => `${el.closest('section, footer')?.id} ${el.textContent!.trim().slice(0, 30)}`;
      // Parts below the first screen that are waiting. Blocks that only trigger their parts are not.
      const blocks = parts()
        .filter((el) => el.getBoundingClientRect().top > innerHeight && look(el) !== '1.000 none')
        .map((el) => ({ el, was: look(el), moved: false, late: false }));
      const sample = () => {
        for (const block of blocks) {
          const { top, bottom } = block.el.getBoundingClientRect();
          const now = look(block.el);
          if (now !== block.was && top < innerHeight && bottom > 0) block.moved = true;
          block.was = now;
          const trigger = block.el.closest('.reveal, .unmask');
          if (trigger && !trigger.classList.contains('in-view') && top < innerHeight - 110) block.late = true;
        }
      };
      await scroll(document.documentElement.scrollHeight, 1, sample);
      // The last ones are still on their way.
      for (let i = 0; i < 30; i++) {
        await frame();
        sample();
      }
      const count = (selector: string) => blocks.filter(({ el }) => el.matches(selector)).length;
      return {
        headings: count('.unmask > span'),
        entries: count('#experience .reveal'),
        aboutLines: count('#about [class*="_obj"] > span'),
        mapSteps: count('#projects ol[aria-label] > li'),
        unmoved: blocks.filter((b) => !b.moved).map((b) => name(b.el)),
        late: blocks.filter((b) => b.late).map((b) => name(b.el)),
      };
    });

    // What has to be waiting below the first screen, so that an empty list cannot pass.
    for (const group of ['headings', 'entries', 'aboutLines', 'mapSteps'] as const) {
      expect(result[group], `${group} waiting at load`).toBeGreaterThan(0);
    }
    expect(result.unmoved, 'never seen moving').toEqual([]);
    expect(result.late, 'still waiting high up the screen').toEqual([]);
  });

  test('turning the phone never fades what has been seen', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await open(page);
    // What scrolling showed; the next test is about what loading showed.
    const seen = await page.evaluate(async () => {
      const { parts, opacity, scroll } = window.motion;
      const found = new Set<HTMLElement>();
      const scrolled = parts().filter((el) => !el.closest('#home'));
      await scroll(document.documentElement.scrollHeight * 0.6, 1.5, () => {
        for (const el of scrolled) {
          const { top, bottom } = el.getBoundingClientRect();
          if (bottom > 0 && top < innerHeight - 100 && opacity(el) > 0.99) found.add(el);
        }
      });
      const w = window as Window & { lowest?: number; seen?: HTMLElement[] };
      w.seen = [...found];
      w.lowest = 1;
      const watch = () => {
        w.lowest = Math.min(w.lowest!, ...w.seen!.map(opacity));
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      return found.size;
    });
    expect(seen).toBeGreaterThan(3);

    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await page.evaluate(async () => {
        for (let i = 0; i < 20; i++) await window.motion.frame();
      });
    }
    expect(await page.evaluate(() => (window as Window & { lowest?: number }).lowest)).toBeGreaterThan(0.99);
  });

  for (const route of PAGES) {
    test(`turning the phone does not replay the load of ${route.name}`, async ({ page }) => {
      await open(page, route);
      const playing = () =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((a) => a.playState === 'running' && a.effect!.getComputedTiming().endTime !== Infinity).length
        );
      await expect.poll(playing).toBe(0);

      const found = await page.evaluate(() => {
        const { parts, opacity, rest } = window.motion;
        const loaded = parts().filter((el) => !el.closest('.reveal, .unmask') && el.getBoundingClientRect().top < innerHeight && rest(el));
        const w = window as Window & { lowest?: number };
        w.lowest = 1;
        const watch = () => {
          w.lowest = Math.min(w.lowest!, ...loaded.map(opacity));
          requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
        return loaded.length;
      });
      expect(found).toBeGreaterThan(2);

      for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.evaluate(async () => {
          for (let i = 0; i < 20; i++) await window.motion.frame();
        });
      }
      expect(await page.evaluate(() => (window as Window & { lowest?: number }).lowest)).toBeGreaterThan(0.99);
    });
  }

  test('scrolling back up leaves the Experience line and dots drawn', async ({ page }) => {
    await open(page);
    const undrawn = await page.evaluate(async () => {
      const { rest, scroll, frame } = window.motion;
      const section = document.querySelector('#experience')!;
      const top = () => section.getBoundingClientRect().top + scrollY;
      await scroll(top() + section.scrollHeight, 1.5);
      for (let i = 0; i < 90; i++) await frame(); // let the last of them arrive
      const found = new Set<string>();
      const items = [...section.querySelectorAll('[class*="timelineItem"]')];
      await scroll(top() - innerHeight * 0.6, 1.5, () =>
        items.forEach((item, i) => {
          if (!rest(item, '::before')) found.add(`dot ${i + 1}`);
          const line = getComputedStyle(item, '::after');
          if (i < items.length - 1 && (line.content === 'none' || !rest(item, '::after'))) found.add(`line ${i + 1}`);
        })
      );
      return [...found];
    });
    expect(undrawn).toEqual([]);
  });
});

// Real phone sizes. Those wider than 768px get the wider layout.
const SIZES = [
  [280, 653], // Galaxy Z Fold, folded
  [320, 568], // iPhone SE 1
  [344, 882], // Z Fold 5 cover
  [360, 640],
  [360, 800],
  [375, 667], // iPhone SE 2 and 3
  [390, 844], // iPhone 13
  [412, 915], // Pixel
  [430, 932], // iPhone Pro Max
  [568, 320], // small phones sideways
  [667, 375],
  [844, 390], // big phones sideways
  [932, 430],
  [768, 1024], // small tablet
];

test.describe('Phone sizes', () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'Phones only'));

  for (const [w, h] of SIZES) {
    for (const route of PAGES) {
      test(`${route.name} at ${w}x${h} stays as wide as the screen and ends with nothing waiting`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await open(page, route);
        expect(await width(page), 'while blocks wait').toBeLessThanOrEqual(w);

        // Part way through: at a speed that lets things move.
        const widest = await page.evaluate(async () => {
          let widest = 0;
          await window.motion.scroll(innerHeight * 1.5, 1.8, () => {
            widest = Math.max(widest, document.documentElement.scrollWidth, window.innerWidth);
          });
          return widest;
        });
        expect(widest, 'part way through').toBeLessThanOrEqual(w);

        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
        await expect.poll(() => unsettled(page)).toEqual([]);
        expect(await width(page), 'at the end').toBeLessThanOrEqual(w);
      });
    }
  }
});

test.describe('Motion at rest', () => {
  for (const route of PAGES) {
    test(`reduced motion shows all of ${route.name}, with nothing running but the strip`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, route);
      // Before any scroll: nothing waits.
      expect(await unsettled(page)).toEqual([]);

      const running = await page.evaluate(async () => {
        const { scroll, frame } = window.motion;
        const found = new Set<string>();
        const sample = () => {
          for (const animation of document.getAnimations()) {
            const target = (animation.effect as KeyframeEffect).target;
            // Also running today: the header's and the hero arrow's own, on a wide screen.
            if (animation.playState !== 'running' || target?.closest('[class*="marqueeTrack"], header, [class*="_down"]')) continue;
            found.add(`${(animation as CSSAnimation).animationName ?? 'transition'} on ${target?.outerHTML.slice(0, 80)}`);
          }
        };
        await scroll(document.documentElement.scrollHeight, 4, sample);
        for (let i = 0; i < 10; i++) {
          await frame();
          sample();
        }
        return [...found];
      });
      expect(running).toEqual([]);
      expect(await unsettled(page)).toEqual([]);
    });
  }

  /** The animations on what matches, as their state and how far they have got, a few frames apart. */
  const loops = (page: Page, selector: string) =>
    page.evaluate(async (selector) => {
      const read = () =>
        [...document.querySelectorAll(selector)]
          .flatMap((el) => el.getAnimations())
          .filter((a) => a.effect!.getComputedTiming().iterations === Infinity);
      const before = read().map((a) => Number(a.currentTime));
      for (let i = 0; i < 5; i++) await window.motion.frame();
      return read().map((a, i) => ({ state: a.playState, moved: Number(a.currentTime) - before[i] }));
    }, selector);

  for (const [name, selector, home] of [
    ['technology strip', '#technologies [class*="marqueeTrack"]', '#technologies [class*="marqueeMask"]'],
    ['portrait light', '#home [class*="signal"], #home [class*="signal"] img', '#home [class*="signal"]'],
  ]) {
    test(`the ${name} rests off screen and carries on when back`, async ({ page }) => {
      await open(page);
      const show = () => page.locator(home).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      // The strip has more than one track, and the light two loops.
      const all = async (check: (a: { state: string; moved: number }) => boolean) => {
        const found = await loops(page, selector);
        return found.length >= 2 && found.every(check);
      };
      const running = () => all((a) => a.state === 'running' && a.moved > 0);
      const resting = () => all((a) => a.state === 'paused' && a.moved === 0);

      await show();
      await expect.poll(running).toBe(true);

      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await expect.poll(resting).toBe(true);

      await show();
      await expect.poll(running).toBe(true);
    });
  }

  test('the typed line rests off screen and carries on when back', async ({ page }) => {
    await page.clock.install();
    await open(page);
    const line = page.locator('#home [class*="typed"]');
    const show = (selector: string) =>
      page.locator(selector).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const off = () => line.evaluate((el) => el.parentElement!.hasAttribute('data-off'));

    await show('#home [class*="typed"]');
    await page.clock.runFor(1500);
    await expect(line).not.toHaveText('');

    await show('#contact');
    await expect.poll(off).toBe(true);
    const held = await line.textContent();
    // Longer than its longest pause, several times over.
    for (let i = 0; i < 4; i++) {
      await page.clock.runFor(2000);
      expect(await line.textContent()).toBe(held);
    }

    await show('#home [class*="typed"]');
    await expect.poll(off).toBe(false);
    await expect
      .poll(async () => {
        await page.clock.runFor(500);
        return line.textContent();
      })
      .not.toBe(held);
  });
});
