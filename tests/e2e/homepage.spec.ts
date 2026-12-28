import { test, expect, type Locator, type Page } from '@playwright/test';
import { WEATHER_API_URL } from './weatherApi';

// Opacity of every block that fades or rises in; all '1' means nothing is left hidden.
const revealOpacities = (page: Page) =>
  page.locator('.reveal').evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));
// The About object and three paragraphs, four timeline entries, two projects and their system maps,
// the footer links.
const ALL_SHOWN = Array(13).fill('1');
// Lines of the About section's object not yet typed to their end.
const coveredLines = (page: Page) =>
  page.locator('#about [class*="caret"]').evaluateAll((carets) =>
    carets
      .map((caret) => caret.previousElementSibling!)
      // inset(top right bottom left), or none
      .filter((text) => parseFloat(getComputedStyle(text).clipPath.split(' ')[1] ?? '0') > 0)
      .map((text) => text.textContent)
  );
// Every moving part of the section transitions that is not yet at rest, by its text.
const unsettled = (page: Page, root = 'main') =>
  page.locator(root).evaluate((main) => {
    const parts: [Element, string?][] = [
      ...main.querySelectorAll('.unmask > span, #about p, #experience p, article h3, .reveal'),
      ...main.querySelectorAll('#about [class*="obj"] > *, ol[aria-label] > li'),
    ].map((el) => [el]);
    main.querySelectorAll('[class*="timelineItem"], article + article, #contact').forEach((el) => parts.push([el, '::before']));
    main.querySelectorAll('[class*="wire"]').forEach((el) => parts.push([el, '::before']));
    main.querySelectorAll('ol[aria-label] > li:last-child').forEach((el) => parts.push([el, '::after']));
    return parts
      .filter(([el, pseudo]) => {
        const { transform, opacity } = getComputedStyle(el, pseudo);
        return opacity !== '1' || !new DOMMatrixReadOnly(transform === 'none' ? '' : transform).isIdentity;
      })
      .map(([el, pseudo]) => `${el.textContent!.trim().slice(0, 30)}${pseudo ?? ''}`);
  });
// The control just before the technologies: the arrow, or LinkedIn where there is none.
const lastHeroLink = (page: Page) => page.locator('#home a:visible').last();
const topOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

test.describe('Homepage', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  });

  test('should load the page with correct title', async ({ page }) => {
    await expect(page).toHaveTitle(/Juan/);
  });

  test('should display the main content', async ({ page }) => {
    const main = page.locator('main');
    await expect(main).toBeVisible();
  });

  test('should display the header', async ({ page }) => {
    const header = page.locator('header');
    await expect(header).toBeVisible();
  });

  test('should display the home section', async ({ page }) => {
    const homeSection = page.locator('#home');
    await expect(homeSection).toBeVisible();
  });

  test('should display the technologies section', async ({ page }) => {
    const techSection = page.locator('#technologies');
    await expect(techSection).toBeVisible();
  });

  test('should display the about section', async ({ page }) => {
    const aboutSection = page.locator('#about');
    await expect(aboutSection).toBeVisible();
  });

  test('should display the experience section', async ({ page }) => {
    const experienceSection = page.locator('#experience');
    await expect(experienceSection).toBeVisible();
  });

  test('should display the footer', async ({ page }) => {
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
  });

  test('should display the brand link', async ({ page }) => {
    const brand = page.locator('header').getByRole('link', { name: 'juan.espares' });
    await expect(brand).toBeVisible();
    // With the logo, really loaded.
    await expect.poll(() => brand.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  });

  test('should display navigation items', async ({ page }) => {
    await expect(page.locator('header nav a')).toHaveText(['About', 'Experience', 'Projects', 'Contact']);
  });

  test('should display timeline content', async ({ page }) => {
    const experience = page.locator('#experience');
    await expect(experience).toContainText('Contal Services');
  });
});

test.describe('Header and Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  });

  test('should have clickable logo that scrolls to home', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'The header scrolls away on phones');

    // Twice: the second time #top is already in the URL.
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await page.locator('header').getByRole('link', { name: 'juan.espares' }).click();

      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(100);
    }
  });

  test('should scroll to experience section when clicking Experience link', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Desktop navigation test');

    await page.locator('header nav a', { hasText: 'Experience' }).click();

    await expect(page.locator('#experience')).toBeInViewport();
  });

  test('should scroll to about section when clicking About link', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Desktop navigation test');

    await page.locator('header nav a', { hasText: 'About' }).click();

    // About is on screen before any click, so check that it reaches the top.
    await expect.poll(() => topOf(page, '#about')).toBeLessThan(120);
  });

  test('should go to a section again when its hash is already in the URL', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const header = (name: string) => page.locator('header nav a', { hasText: name });
    const visits = [
      [header('About'), '#about'],
      [header('About'), '#about'],
      // The hero button and the header share #projects.
      [page.locator('#home').getByRole('link', { name: 'See my work' }), '#projects'],
      [header('Projects'), '#projects'],
    ] as const;

    for (const [link, id] of visits) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await link.click();
      await expect.poll(() => topOf(page, id)).toBeLessThan(120);
    }
  });

  test('should carry keyboard focus on to the section', async ({ page }) => {
    await page.locator('#home').getByRole('link', { name: 'See my work' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#projects')).toBeFocused();
    await expect(page.locator('#projects')).toHaveCSS('outline-style', 'none');

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'See it live: Court Weather' })).toBeFocused();
  });

  test('should not scroll the page when tabbing along the header', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'The header scrolls away on phones');
    await page.emulateMedia({ reducedMotion: 'reduce' }); // any scroll is then immediate

    await page.evaluate(() => window.scrollTo(0, 1200));
    await page
      .locator('header nav a', { hasText: 'Experience' })
      .evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    // Along the links and back to the brand.
    for (const key of ['Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await page.evaluate(() => window.scrollY), key).toBe(1200);
    }
  });

  test('should keep the header at the top while the hero scrolls away', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Nothing sticks on phones');

    const heroY = (await page.locator('#home').boundingBox())!.y;
    // An overflow rule on body or an ancestor silently breaks the header.
    await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));

    expect((await page.locator('header').boundingBox())?.y).toBe(0);
    expect((await page.locator('#home').boundingBox())?.y).toBeCloseTo(heroY - 600, 0);
  });

  test('should be clear at the very top of a wide window, and solid once scrolled', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones have no scroll-linked header');

    const header = page.locator('header');
    await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }));
    await expect(header).toHaveCSS('background-color', 'rgba(13, 17, 23, 0.78)');

    // Nothing moves, so reduced motion gets the clear header too.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(header).toHaveCSS('backdrop-filter', 'blur(0px)');
  });

  test('should show the grid behind the whole of every page, header included', async ({ page }) => {
    for (const path of ['', 'fpl', 'padel']) {
      await page.goto(`/website-portfolio/${path}`);
      await expect(page.locator('header'), path).toHaveCSS('background-color', /, 0\)$/);
      // On body, with none on html, it is painted over the whole page, however short.
      await expect(page.locator('body'), path).toHaveCSS('background-image', /linear-gradient.*linear-gradient/);
      await expect(page.locator('html'), path).toHaveCSS('background-image', 'none');
    }
  });

  test('should show a hero link that takes keyboard focus after scrolling', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'The hero does not fade on phones');

    // Shift+Tab back into the hero from the first control below it.
    const next = page.locator('#technologies button').first();
    // Instant: a smooth scroll has not moved yet when Shift+Tab is pressed.
    await next.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await next.focus();
    // The arrow leaves the tab order once it has faded out.
    await expect(page.locator('#home a[aria-label="Scroll to technologies"]')).toBeHidden();
    await page.keyboard.press('Shift+Tab');
    const link = page.locator('#home').getByRole('link', { name: 'LinkedIn' });
    await expect(link).toBeFocused();

    // Not under anything, such as the header.
    await expect
      .poll(() =>
        link.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        })
      )
      .toBe(true);
  });

  test('should not leave a focused hero link faded', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'The hero does not fade on phones');

    await page.evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
    // The hero's text column, which fades with scroll.
    const text = page.locator('#home h1').locator('..');
    await expect(text).not.toHaveCSS('opacity', '1');

    await page
      .locator('#home')
      .getByRole('link', { name: 'LinkedIn' })
      .evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await expect(text).toHaveCSS('opacity', '1');
  });

  test('should not leave a still-rising link faint when the keyboard reaches it', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones have no scroll-linked rise');

    const link = page.getByRole('link', { name: 'See it live: Auto-Haaland' });
    await link.evaluate((el) => {
      const rise = new DOMMatrixReadOnly(getComputedStyle(el.closest('.rise')!).transform).m42;
      window.scrollBy({ top: el.getBoundingClientRect().bottom - rise - window.innerHeight + 20, behavior: 'instant' });
    });
    const intro = page.locator('article .rise', { has: link });
    await expect(intro).not.toHaveCSS('opacity', '1');

    await link.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await expect(intro).toHaveCSS('opacity', '1');
  });

  test('should not move a still-rising link while it is pressed', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones have no scroll-linked rise');

    // Leave the first project part-way up its rise, with its link just on screen.
    const link = page.locator('#projects a[href$="/padel"]');
    const rise = await link.evaluate(async (el) => {
      const offset = () => new DOMMatrixReadOnly(getComputedStyle(el.closest('.rise')!).transform).m42;
      const bottom = el.getBoundingClientRect().bottom - offset();
      window.scrollBy({ top: bottom - window.innerHeight + 20, behavior: 'instant' });
      // Scroll timelines catch up on the next frame.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return offset();
    });
    expect(rise).toBeGreaterThan(1);

    const before = (await link.boundingBox())!;
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    // A link that jumps on mouse focus loses the click.
    expect((await link.boundingBox())!.y).toBeCloseTo(before.y, 0);
    await page.mouse.up();

    await expect(page).toHaveURL(/\/padel$/);
  });
});

test.describe('Home Section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  });

  test('should display profile image', async ({ page }) => {
    const profileImage = page.locator('#home img[alt^="Juan Espares"]');
    await expect(profileImage).toBeVisible();
    // It really loads.
    await expect
      .poll(() => profileImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('should display greeting', async ({ page }) => {
    const greeting = page.locator('#home h1');
    await expect(greeting).toContainText("Hi, I'm Juan");
  });

  test('should scroll to projects from the hero', async ({ page }) => {
    await page.locator('#home').getByRole('link', { name: 'See my work' }).click();

    await expect(page.locator('#projects')).toBeInViewport();
  });

  test('should offer About beside the projects', async ({ page }) => {
    await page.locator('#home').getByRole('link', { name: 'cat about.md (about me)' }).click();

    await expect(page).toHaveURL(/#about$/);
    await expect(page.locator('#about')).toBeFocused();
  });

  test('should list three facts', async ({ page }) => {
    await expect(page.locator('#home ul li')).toHaveText(['4+ years shipping', 'AWS SAA certified', 'UQ CompSci grad']);
  });

  test('should not wrap the typed line when text is enlarged', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.clock.install();
    await page.goto('/website-portfolio/');
    const line = page.locator('#home p[aria-hidden]');
    await line.evaluate((el: HTMLElement) => (el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * 1.3}px`));
    const height = () => page.locator('#home').evaluate((el: HTMLElement) => el.offsetHeight);
    const before = await height();

    // Stop on the longest phrase, part typed or whole.
    await expect(async () => {
      await page.clock.runFor(500);
      expect(await line.textContent()).toBe('$ I design system architecture');
    }).toPass({ intervals: [0], timeout: 20_000 });
    expect(await height()).toBe(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('should type its phrases without changing the height of a 320px hero', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.clock.install();
    await page.goto('/website-portfolio/');
    const line = page.locator('#home p[aria-hidden]');
    await expect(line).toHaveText(/^\$ I/);

    // Note the heights at every keystroke, then run through all the phrases.
    await line.evaluate((el) => {
      const seen = { texts: [] as string[], heights: new Set<string>() };
      Object.assign(window, { seen });
      new MutationObserver(() => {
        seen.texts.push(el.textContent!);
        seen.heights.add(`${document.getElementById('home')!.offsetHeight} ${(el as HTMLElement).offsetHeight}`);
      }).observe(el, { subtree: true, childList: true, characterData: true });
    });
    await page.clock.runFor(40_000);
    const { texts, heights } = await page.evaluate(() => {
      const { seen } = window as unknown as { seen: { texts: string[]; heights: Set<string> } };
      return { texts: seen.texts, heights: [...seen.heights] };
    });
    expect(texts).toContain('$ I design system architecture');
    expect(texts).toContain('$ I secure systems');
    expect(heights).toHaveLength(1);
    // One line, not two.
    expect(Number(heights[0].split(' ')[1])).toBeLessThan(30);
  });

  test('should hide the arrow once scrolled, and follow it to the technologies', async ({ page, isMobile }) => {
    const arrow = page.locator('#home a[aria-label="Scroll to technologies"]');
    if (isMobile) return expect(arrow).toBeHidden();

    await expect(arrow).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 100, behavior: 'instant' }));
    await expect(arrow).toBeHidden();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(arrow).toBeVisible();

    await arrow.click();
    await expect(page).toHaveURL(/#technologies$/);
    await expect(page.locator('#technologies')).toBeFocused();
    await expect(arrow).toBeHidden();
  });

  test('should keep the arrow in view while the keyboard is on it', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones have no arrow');
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const arrow = page.getByRole('link', { name: 'Scroll to technologies' });
    await page.getByRole('link', { name: 'LinkedIn' }).first().focus();
    await page.keyboard.press('Tab');
    await expect(arrow).toBeFocused();
    await page.evaluate(() => window.scrollTo({ top: 100, behavior: 'instant' }));
    await expect(arrow).toHaveClass(/gone/);
    // A hidden arrow stays visible until its fade ends, so look after that.
    await page.waitForTimeout(500);
    await expect(arrow).toBeVisible();
    await expect(arrow).toHaveCSS('opacity', '1');
    await expect(arrow).toBeFocused();
  });

  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) {
    test(`should fit everything on the first screen at ${width}x${height}`, async ({ page, isMobile }) => {
      test.skip(!!isMobile, 'Phones scroll through the hero');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      for (const part of await page.locator('#home').locator('h1, ul, a, svg[viewBox="0 0 400 400"]').all()) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
    });
  }
});

test.describe('Technologies Section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  });

  test('should display the technology strip', async ({ page }) => {
    const carousel = page.locator('#technologies');
    await expect(carousel).toBeVisible();
  });

  test('should list each technology once for screen readers', async ({ page }) => {
    await expect(page.locator('#technologies ul:not([aria-hidden]) li')).toHaveCount(16);
  });

  // Each row's drift, quiet layer first.
  const drifts = (page: Page) =>
    page.locator('#technologies [class*="marqueeTrack"]').evaluateAll((tracks) =>
      tracks.map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)
    );

  test('marquee should keep animating under prefers-reduced-motion', async ({ page }) => {
    // Regression: a blanket reduced-motion rule once zeroed animation-duration
    // globally, freezing the marquee for users with OS-level reduce motion.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // It rests while off screen.
    const strip = page.locator('#technologies [class*="marqueeMask"]');
    await strip.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(strip).not.toHaveAttribute('data-off');

    const before = await drifts(page);
    await page.waitForTimeout(1200);
    const after = await drifts(page);
    // The rows drift apart, one each way, each starting over after the length of one copy.
    const copies = await page
      .locator('#technologies [class*="quiet"] [data-row]')
      .evaluateAll((tracks) => tracks.map((track) => (track as HTMLElement).offsetWidth / 3));
    const moved = [before[0] - after[0], after[1] - before[1]].map((by, i) => (by + copies[i]) % copies[i]);
    for (const by of moved) {
      expect(by).toBeGreaterThan(1);
      expect(by).toBeLessThan(300);
    }
  });

  test('should rest off screen, and carry on from the same place', async ({ page }) => {
    const strip = page.locator('#technologies [class*="marqueeMask"]');
    const show = (top: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
    const times = () =>
      strip.evaluate((el) =>
        [...el.querySelectorAll('[class*="marqueeTrack"]')].map((track) => Number(track.getAnimations().at(-1)!.currentTime))
      );

    for (let turn = 0; turn < 2; turn++) {
      await strip.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(strip).not.toHaveAttribute('data-off');
      const before = await times();
      await expect.poll(async () => (await times())[0]).toBeGreaterThan(before[0]);

      await show(100_000);
      await expect(strip).toHaveAttribute('data-off', '');
      await page.waitForTimeout(100); // the pause takes hold at the next frame
      const rested = await times();
      await page.waitForTimeout(600);
      expect(await times()).toEqual(rested);

      await strip.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(strip).not.toHaveAttribute('data-off');
      // Not wound on by the time it spent away.
      expect((await times())[0] - rested[0]).toBeLessThan(500);
    }
  });

  test('should keep the lit names exactly over the quiet ones', async ({ page, isMobile }) => {
    const aligned = async () => {
      const [top, bottom, litTop, litBottom] = await drifts(page);
      expect(litTop).toBeCloseTo(top, 2);
      expect(litBottom).toBeCloseTo(bottom, 2);
      const tops = await page.locator('#technologies [data-row]').evaluateAll((tracks) =>
        tracks.map((track) => {
          const range = document.createRange();
          range.selectNodeContents(track.querySelector('li > *')!);
          return range.getBoundingClientRect().top;
        })
      );
      expect(tops[2]).toBeCloseTo(tops[0], 0);
      expect(tops[3]).toBeCloseTo(tops[1], 0);
    };

    await aligned();
    if (isMobile) return;
    // Hovering pauses every row, still in step.
    await page.locator('#technologies [class*="marqueeMask"]').hover();
    const paused = await drifts(page);
    await page.waitForTimeout(300);
    expect(await drifts(page)).toEqual(paused);
    await aligned();
  });

  test('should show how a technology is used when it is clicked', async ({ page }) => {
    const card = page.locator('#technologies [aria-live]');
    await expect(card).toContainText('My daily driver. Spring Boot APIs, the works.');

    const docker = page.locator('#technologies ul:not([aria-hidden])').getByRole('button', { name: 'Docker' });
    // Dispatched, as the name may have drifted out of sight.
    await docker.dispatchEvent('click');
    await expect(card).toContainText('DevOps');
    await expect(card).toContainText('Local dev parity, CI image builds, multi-stage Dockerfiles.');
    await expect(card.locator('img')).toHaveJSProperty('complete', true);
    expect(await card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(docker).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#technologies ul:not([aria-hidden]) [aria-pressed="true"]')).toHaveCount(1);
  });

  test('should show an icon from this site for every technology', async ({ page, baseURL }) => {
    const icon = page.locator('#technologies [aria-live] img');
    const icons = new Set<string>();
    for (const name of await page.locator('#technologies ul:not([aria-hidden]) button').all()) {
      await name.dispatchEvent('click');
      await expect(name).toHaveAttribute('aria-pressed', 'true');
      // decode() rejects if the file is missing, blocked or not an image.
      const src = await icon.evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        return img.currentSrc;
      });
      expect(new URL(src).origin).toBe(new URL(baseURL!).origin);
      icons.add(src);
    }
    expect(icons.size).toBe(16);
  });

  test('should respond to a real click or tap on a moving name', async ({ page, isMobile }) => {
    const strip = page.locator('#technologies [class*="marqueeMask"]');
    await strip.evaluate(async (el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      // Scrolling pushes the rows, from the next frame.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const box = (await strip.boundingBox())!;
    // Whatever name is nearest the middle of the bottom row, through the lit window.
    const target = await strip.evaluate((el) => {
      const middle = el.getBoundingClientRect().left + el.clientWidth / 2;
      const names = [...el.querySelectorAll<HTMLElement>('button')].filter((b) => b.closest('[data-row="1"]'));
      const gap = (b: HTMLElement) => Math.abs(b.getBoundingClientRect().left + b.offsetWidth / 2 - middle);
      const nearest = names.sort((a, b) => gap(a) - gap(b))[0];
      const { left, width, top, height } = nearest.getBoundingClientRect();
      return { name: nearest.textContent!, x: left + width / 2, y: top + height / 2 };
    });
    expect(target.y).toBeLessThan(box.y + box.height);
    if (isMobile) await page.touchscreen.tap(target.x, target.y);
    else await page.mouse.click(target.x, target.y);
    await expect(page.locator('#technologies [aria-live]')).toContainText(target.name);
  });

  /** How far a name's middle is from the middle of the strip. */
  const offCentre = (name: Locator) =>
    name.evaluate((el) => {
      const strip = el.closest('[class*="marqueeMask"]')!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - strip.left - strip.width / 2);
    });

  test('should glide a chosen name to the middle and keep it there, in blue', async ({ page, isMobile }) => {
    const strip = page.locator('#technologies [class*="marqueeMask"]');
    await strip.evaluate(async (el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    // The top row's leftmost name in full view, tapped where it is.
    const target = await strip.evaluate((el) => {
      const { left, width } = el.getBoundingClientRect();
      const boxes = [...el.querySelectorAll('[data-row="0"] button')].map((b) => ({ name: b.textContent!, box: b.getBoundingClientRect() }));
      const { name, box } = boxes.filter((b) => b.box.left > left + 8).sort((a, b) => a.box.left - b.box.left)[0];
      return { name, x: box.left + box.width / 2, y: box.top + box.height / 2, middle: left + width / 2 };
    });
    expect(target.x).toBeLessThan(target.middle);
    if (isMobile) await page.touchscreen.tap(target.x, target.y);
    else await page.mouse.click(target.x, target.y);
    await page.mouse.move(0, 0); // a mouse resting on the strip would pause both rows

    const chosen = page.locator('#technologies ul:not([aria-hidden])').getByRole('button', { name: target.name, exact: true });
    await expect.poll(() => offCentre(chosen)).toBeLessThan(1);
    await expect(chosen).toHaveCSS('color', 'rgb(34, 211, 238)');
    await expect(page.locator('#technologies [class*="lit"]')).toHaveCSS('opacity', '0');

    // It stays while time passes and the page scrolls, and the other row drifts on.
    const other = (await drifts(page))[1];
    await page.evaluate(() => window.scrollBy({ top: 150, behavior: 'instant' }));
    await page.waitForTimeout(600);
    expect(await offCentre(chosen)).toBeLessThan(1);
    expect((await drifts(page))[1]).not.toBeCloseTo(other, 0);

    // Choosing from the other row lets this one go.
    const git = page.locator('#technologies ul:not([aria-hidden])').getByRole('button', { name: 'Git', exact: true });
    await git.dispatchEvent('click');
    await expect.poll(() => offCentre(git)).toBeLessThan(1);
    const top = (await drifts(page))[0];
    await page.waitForTimeout(400);
    expect((await drifts(page))[0]).not.toBeCloseTo(top, 0);
    expect(await offCentre(git)).toBeLessThan(1);
  });

  for (const width of [320, 768, 1440]) {
    test(`should start every glide from where the names were at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const strip = page.locator('#technologies [class*="marqueeMask"]');
      await strip.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const faults = await strip.evaluate(async (el) => {
        const edges = el.getBoundingClientRect();
        // What can be seen, as the copies stand in for one another.
        const seen = () =>
          [...el.querySelectorAll('[class*="quiet"] button')]
            .map((b) => ({ name: b.textContent!, x: b.getBoundingClientRect().left, width: (b as HTMLElement).offsetWidth }))
            .filter(({ x, width }) => x + width > edges.left && x < edges.right);
        const found: string[] = [];
        const names = [...el.querySelectorAll<HTMLElement>('ul:not([aria-hidden]) button')];

        for (const hurried of [false, true]) {
          // Rows alternate, so each choice also lets the other row go.
          for (let i = 0; i < 16; i++) {
            const name = names[(i >> 1) + (i % 2) * 8];
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const before = seen();
            name.click();
            await new Promise((done) => queueMicrotask(() => queueMicrotask(() => done(null)))); // React's update
            const after = seen();
            for (const { name: text, x } of before) {
              const moved = Math.min(...after.filter((a) => a.name === text).map((a) => Math.abs(a.x - x)), Infinity);
              if (moved > 2) found.push(`choosing ${name.textContent}: ${text} jumped ${moved}px`);
            }
            if (hurried) continue; // the next choice interrupts this glide

            el.getAnimations({ subtree: true }).forEach((a) => a instanceof CSSAnimation || a.finish());
            const box = name.getBoundingClientRect();
            const off = box.left + box.width / 2 - edges.left - edges.width / 2;
            if (Math.abs(off) > 1) found.push(`${name.textContent} is ${off}px off the middle`);
            el.querySelectorAll('[data-row]').forEach((track) => {
              const { left, right } = track.getBoundingClientRect();
              if (left > edges.left + 1 || right < edges.right - 1) found.push(`${name.textContent}: gap`);
            });
          }
        }
        return found;
      });
      expect(faults).toEqual([]);
    });
  }

  const row = (page: Page, index: number) => page.locator(`#technologies [class*="quiet"] [data-row="${index}"]`);
  const settle = (page: Page) =>
    page.evaluate(async () => {
      document.querySelector('#technologies')!.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
  /** A name in full view near the left edge or the right one, and where to click it. */
  const inView = (track: Locator, side: 'left' | 'right') =>
    track.evaluate((el, side) => {
      const strip = el.closest('[class*="marqueeMask"]')!.getBoundingClientRect();
      const boxes = [...el.querySelectorAll('button')]
        .map((b) => ({ name: b.textContent!, copy: b.closest('ul')!.hasAttribute('aria-hidden'), box: b.getBoundingClientRect() }))
        .filter(({ box }) => box.left > strip.left + 4 && box.right < strip.right - 4)
        .sort((a, b) => a.box.left - b.box.left);
      const { name, copy, box } = boxes.at(side === 'left' ? 0 : -1)!;
      return { name, copy, x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }, side);
  const card = (page: Page) => page.locator('#technologies [aria-live]');

  test('should choose the name that was double-clicked, not the one that moves under it', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Needs a mouse');
    await settle(page);
    const { name, x, y } = await inView(row(page, 0), 'left');
    await page.mouse.dblclick(x, y, { delay: 60 });
    await page.waitForTimeout(300);
    await expect(card(page)).toContainText(name);
  });

  test('should keep the focus on the name in the middle, whichever copy was clicked', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Needs a mouse');
    await settle(page);
    let copies = 0;
    for (let i = 0; i < 6; i++) {
      const target = await inView(row(page, 0), 'left');
      copies += Number(target.copy);
      await page.mouse.click(target.x, target.y);
      const chosen = page.locator('#technologies ul:not([aria-hidden])').getByRole('button', { name: target.name, exact: true });
      await expect(chosen).toBeFocused();
      await expect.poll(() => offCentre(chosen)).toBeLessThan(1);
      await page.waitForTimeout(450); // not a double click
    }
    expect(copies).toBeGreaterThan(0);
  });

  test('should put the chosen name back after the keyboard has moved on', async ({ page }) => {
    const names = page.locator('#technologies ul:not([aria-hidden]) button');
    await lastHeroLink(page).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(card(page)).toContainText('Spring Boot');
    for (let i = 2; i < 9; i++) await page.keyboard.press('Tab'); // through its row and into the next
    await expect(names.nth(8)).toBeFocused();
    await expect.poll(() => offCentre(names.nth(1))).toBeLessThan(1);
  });

  test('should leave the focused name uncovered', async ({ page }) => {
    await lastHeroLink(page).focus();
    await page.keyboard.press('Tab');
    // The lit window would hide its focus ring.
    await expect(page.locator('#technologies [class*="lit"]')).toHaveCSS('opacity', '0');
  });

  test('should not move the other row from under the pointer', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Needs a mouse');
    await settle(page);
    const first = await inView(row(page, 0), 'left');
    await page.mouse.click(first.x, first.y);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Shift'); // the clicked name now counts as focused by keyboard
    const drifting = (await drifts(page))[1];
    await page.waitForTimeout(800);
    expect((await drifts(page))[1]).not.toBeCloseTo(drifting, 0);
    const target = await inView(row(page, 1), 'right');
    await page.mouse.move(target.x, target.y);
    const still = await inView(row(page, 1), 'right');
    await page.mouse.down();
    await page.mouse.up();
    await expect(card(page)).toContainText(still.name);
  });

  test('should put a chosen name straight in the middle under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const python = page.locator('#technologies ul:not([aria-hidden])').getByRole('button', { name: 'Python' });
    await python.dispatchEvent('click');
    // The row drifts on until the next frame, which a busy machine can draw late.
    expect(await offCentre(python)).toBeLessThan(3);
  });

  test('should bring a name to the middle when the keyboard reaches it', async ({ page }) => {
    const names = page.locator('#technologies ul:not([aria-hidden]) button');
    await lastHeroLink(page).focus();
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab');
      await expect(names.nth(i)).toBeFocused();
      await expect.poll(() => offCentre(names.nth(i))).toBeLessThan(1);
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('#technologies [aria-live]')).toContainText('Claude Code');
  });

  for (const width of [320, 390, 1440]) {
    test(`should not move the page when another technology is chosen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const heights = new Set<number>();
      for (const name of await page.locator('#technologies ul:not([aria-hidden]) button').all()) {
        await name.dispatchEvent('click');
        await expect(name).toHaveAttribute('aria-pressed', 'true');
        heights.add(await page.locator('#technologies').evaluate((el) => el.getBoundingClientRect().height));
      }
      expect([...heights]).toHaveLength(1);
    });
  }

  for (const width of [320, 1440]) {
    test(`should never run out of names at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      // Worst cases for a gap: each end of the drift, at each end of the scroll.
      const gaps = await page.locator('#technologies').evaluate(async (strip) => {
        const found: string[] = [];
        const tracks = strip.querySelectorAll('[class*="marqueeTrack"]');
        const drift = [...tracks].flatMap((track) => track.getAnimations());
        for (const edge of ['start', 'end'] as const) {
          strip.scrollIntoView({ block: edge, behavior: 'instant' });
          for (const time of [0, 59999]) {
            drift.forEach((animation) => {
              animation.pause();
              // On its second turn: a time below zero counts as not started.
              animation.currentTime = animation.effect!.getTiming().delay! + 60000 + time;
            });
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const { left, right } = strip.getBoundingClientRect();
            tracks.forEach((track, row) => {
              const box = track.getBoundingClientRect();
              if (box.left > left + 1 || box.right < right - 1) found.push(`${edge} ${time} row ${row}`);
            });
          }
        }
        return found;
      });
      expect(gaps).toEqual([]);
    });
  }
});

test.describe('Mobile scroll reveals', () => {
  test('revealed sections stay visible when scrolling back up fast', async ({ page }) => {
    // Phone-sized viewport before load so the hook mounts in
    // reveal-once mode (max-width: 768px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    // Walk down the page so every section reveals
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 350) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
    });

    // Nothing stays hidden, clipped or oversized after one pass.
    await expect.poll(() => revealOpacities(page)).toEqual(ALL_SHOWN);
    await expect.poll(() => unsettled(page)).toEqual([]);
    await expect.poll(() => coveredLines(page), { timeout: 10000 }).toEqual([]);

    // Jump straight back up, as a fast flick would
    await page.evaluate(() =>
      document.querySelector('#about')?.scrollIntoView({ behavior: 'instant' })
    );

    // Content must already be visible on arrival — no re-running the
    // entry animation (read state immediately; retrying assertions would
    // mask a late fade-in)
    expect(await coveredLines(page)).toEqual([]);
  });

  for (const width of [320, 390]) {
    test(`the page is never wider than a ${width}px phone`, async ({ page, isMobile }) => {
      // Only a phone widens its layout to fit what sticks out, as the oversized titles once did.
      test.skip(!isMobile, 'Needs phone behaviour');
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/website-portfolio/');
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => window.innerWidth)).toBe(width);
    });
  }

  test('nothing is hidden under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    await expect.poll(() => revealOpacities(page)).toEqual(ALL_SHOWN);
    expect(await unsettled(page)).toEqual([]);
    expect(await coveredLines(page)).toEqual([]);
  });
});

test.describe('Side margins', () => {
  // The window's width, and the space each side of the content there.
  for (const [width, gutter] of [[390, 24], [820, 28], [1024, 35], [1440, 48], [1920, 288]]) {
    test(`are ${gutter}px on every page at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['', 'fpl', 'padel']) {
        await page.goto(`/website-portfolio/${path}`);
        // The header's row and the page's container.
        const boxes = page.locator('header > div, main > div[class*="shell"], main[class*="container"], main div[class*="container"]');
        const sides = await boxes.evaluateAll((els) =>
          els.map((el) => {
            const { left, right } = el.getBoundingClientRect();
            const { paddingLeft, paddingRight } = getComputedStyle(el);
            const window = document.documentElement.clientWidth;
            return [left + parseFloat(paddingLeft), window - right + parseFloat(paddingRight)].map(Math.round);
          })
        );
        expect(sides, `/${path}`).toEqual([[gutter, gutter], [gutter, gutter]]);
      }
    });
  }
});

test.describe('System maps', () => {
  test('list each step in order for screen readers', async ({ page }) => {
    await page.goto('/website-portfolio/');
    const map = page.getByRole('list', { name: 'How Court Weather works' });
    await expect(map.locator('> li')).toHaveText([
      'ForecastsStation observationsRain radar',
      'Java serviceLambda, every 15 min',
      'DynamoDBstores each day',
      'API GatewayGET /outlook',
      'This site/padel',
    ]);
    await expect(page.getByRole('list', { name: 'How Auto-Haaland works' })).toBeVisible();
  });

  for (const width of [320, 390, 768, 1023, 1024, 1440]) {
    test(`fit the page at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/website-portfolio/');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // No label crosses its own box.
      const spilling = await page.locator('ol[aria-label] span:not([aria-hidden]), ol[aria-label] ul > li').evaluateAll((els) =>
        els
          .filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const box = (el.closest('ul') ? el : el.closest('li')!).getBoundingClientRect();
            const text = range.getBoundingClientRect();
            return text.left < box.left || text.right > box.right;
          })
          .map((el) => el.textContent)
      );
      expect(spilling).toEqual([]);
    });
  }
});

test.describe('Desktop section transitions', () => {
  test.beforeEach(({ isMobile }) => test.skip(!!isMobile, 'Phones play these once instead'));

  // Tall windows leave the last sections little room to scroll.
  for (const height of [600, 640, 900, 1440, 1500]) {
    test(`have all finished at the end of the page, ${height}px tall`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height });
      await page.goto('/website-portfolio/');
      await page.waitForLoadState('networkidle');
      expect(await unsettled(page)).not.toEqual([]);

      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await expect.poll(() => unsettled(page)).toEqual([]);
    });
  }

  for (const [width, height] of [[1024, 768], [900, 900], [1440, 1800]]) {
    test(`run both system maps through by the end of the page at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/website-portfolio/');
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await expect.poll(() => unsettled(page, '#projects')).toEqual([]);
    });
  }

  for (const [width, height] of [[1024, 700], [1280, 720], [1440, 900], [1440, 940], [1920, 1080], [2560, 1440]]) {
    test(`show both projects at once while the flow runs through each map at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/website-portfolio/');
      await page.waitForLoadState('networkidle');
      // As a link to the section lands.
      await page.locator('#projects').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));

      const maps = page.locator('#projects ol[aria-label]');
      const flows = () => Promise.all([1, 2].map(async (n) => (await unsettled(page, `article:nth-of-type(${n}) ol`)).length));
      const scene = async () => {
        const heading = (await page.locator('#projects h2').boundingBox())!;
        const last = (await maps.last().boundingBox())!;
        return { top: heading.y, bottom: last.y + last.height };
      };
      const scroll = (by: number) =>
        page.evaluate(async (top) => {
          window.scrollBy({ top, behavior: 'instant' });
          // Scroll timelines catch up on the next frame.
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }, by);

      await scroll(4);
      const held = await scene();
      expect(held.top).toBeGreaterThanOrEqual(72); // below the header
      expect(held.bottom).toBeLessThanOrEqual(height);
      const [first, second] = await flows();
      expect(first).toBeGreaterThan(0);
      expect(second).toBeGreaterThan(0);
      // Everything but the maps has arrived.
      expect(await unsettled(page, '#projects').then((all) => all.length)).toBe(first + second);

      await scroll(height * 0.45);
      expect(await flows()).toEqual([0, expect.any(Number)]);
      expect((await flows())[1]).toBeGreaterThan(0);
      expect((await scene()).top).toBeCloseTo(held.top, 0);

      await scroll(height * 0.45);
      expect(await flows()).toEqual([0, 0]);
      expect((await scene()).top).toBeCloseTo(held.top, 0);
    });
  }

  test('do not cut off text that the visitor has enlarged', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    const scenes = page.locator('#about > div, #projects > div');
    const positions = () => scenes.evaluateAll((all) => all.map((el) => getComputedStyle(el).position));
    expect(await positions()).toEqual(['sticky', 'sticky']);

    const style = await page.addStyleTag({
      content: '#about p { font-size: 40px !important } #about [class*="json"] { font-size: 32px !important } #projects p { font-size: 40px !important }',
    });
    await expect.poll(positions).toEqual(['static', 'static']);
    // The object keeps its width, rather than running over the prose.
    const overlap = () =>
      page.locator('#about').evaluate((about) => {
        const lines = [...about.querySelectorAll('[class*="caret"]')].map((c) => c.parentElement!.getBoundingClientRect().right);
        return Math.max(0, Math.max(...lines) - about.querySelector('p')!.getBoundingClientRect().left);
      });
    // Text at about twice its usual size at each width.
    const bigger = [];
    for (const [width, object, prose] of [[1024, 27, 36], [1440, 32, 40]]) {
      await page.setViewportSize({ width, height: 900 });
      bigger.push(await page.addStyleTag({ content: `#about [class*="json"] { font-size: ${object}px !important } #about p { font-size: ${prose}px !important }` }));
      expect(await overlap(), `${width}px`).toBe(0);
      expect(await page.locator('#about').evaluate((el) => el.scrollWidth - el.clientWidth), `${width}px`).toBe(0);
    }
    // Shown as if already played, with nothing faint or half drawn.
    expect(await unsettled(page, '#projects')).toEqual([]);
    expect(await coveredLines(page)).toEqual([]);
    await expect(page.locator('#about p span').first()).toHaveCSS('color', 'rgb(182, 194, 209)');
    await expect(page.locator('#about p span').last()).toHaveCSS('color', 'rgb(230, 237, 243)');

    for (const tag of [style, ...bigger]) await tag.evaluate((el) => (el as HTMLElement).remove());
    await expect.poll(positions).toEqual(['sticky', 'sticky']);
  });

  test('stay put when only the height of the window changes', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    await page.locator('#experience').evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 36, behavior: 'instant' }));
    await expect.poll(() => topOf(page, '#experience')).toBeCloseTo(36, 0);
    for (const height of [800, 700, 600, 1000]) {
      await page.setViewportSize({ width: 1440, height });
      await page.waitForTimeout(200);
      expect(Math.abs((await topOf(page, '#experience')) - 36)).toBeLessThan(3);
    }
  });

  test('do not shrink the About text when zooming in', async ({ page }) => {
    // Zooming to 125% leaves a window of 1440x789 with 1152x631 to lay out in, each pixel 1.25 times as big.
    const size = async (width: number, height: number, zoom: number) => {
      await page.setViewportSize({ width: Math.round(width / zoom), height: Math.round(height / zoom) });
      return zoom * (await page.locator('#about p').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize)));
    };
    await page.goto('/website-portfolio/');
    for (const [width, height] of [[1440, 789], [1366, 657], [1920, 950]]) {
      const normal = await size(width, height, 1);
      for (const zoom of [1.1, 1.25]) expect(await size(width, height, zoom)).toBeGreaterThan(normal - 0.5);
    }
  });

  test('keep a project on screen when it is scrolled by keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    const link = page.getByRole('link', { name: 'See it live: Court Weather' });
    // The last control above the projects.
    await page.locator('#technologies ul:not([aria-hidden]) button').last().focus();
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await page.waitForTimeout(700); // the smooth scroll to it

    const before = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('PageDown');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 600);
    await expect(link).toBeInViewport();
  });

  test('show the year each job began as it draws level', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    for (const [index, year] of ['2024', '2023', '2022', '2019'].entries()) {
      const shown = () =>
        page.locator('#experience [class*="years"]').evaluate((frame) => {
          const { top } = frame.getBoundingClientRect();
          return [...frame.querySelectorAll('span')].find((el) => Math.abs(el.getBoundingClientRect().top - top) < 2)?.textContent;
        });
      await page.locator('#experience h3').nth(index).evaluate((el) => {
        window.scrollBy({ top: el.getBoundingClientRect().top - 180, behavior: 'instant' });
      });
      await expect.poll(shown).toBe(year);
    }
  });

  test('do not leave a jumped-to section half drawn', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const id of ['about', 'experience', 'projects']) {
      await page.goto('about:blank'); // a fresh visit: only changing the hash would not reload
      await page.goto(`/website-portfolio/#${id}`);
      await expect.poll(() => unsettled(page, `#${id} h2`)).toEqual([]);
    }
  });
});

test.describe('Without JavaScript on a phone', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test('shows every section', async ({ page }) => {
    await page.goto('/website-portfolio/');
    expect(await revealOpacities(page)).toEqual(ALL_SHOWN);
    // The timeline's stops are scroll-linked CSS, so they light without scripts, but only on the way down.
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await expect.poll(() => unsettled(page)).toEqual([]);
  });
});

test.describe('About Section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    // Scroll to about section
    await page.locator('#about').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
  });

  test('should display about section title', async ({ page }) => {
    await expect(page.locator('#about h2')).toHaveText('About');
  });

  test('should display about text content', async ({ page }) => {
    const aboutSection = page.locator('#about');
    await expect(aboutSection).toContainText('software engineer');
    await expect(aboutSection).toContainText('AWS Solutions Architect');
    await expect(aboutSection).toContainText('University of Queensland');
  });

  test('should keep its words apart, though each is its own element', async ({ page }) => {
    // innerText is what is seen and read out.
    const text = await page.locator('#about p').evaluateAll((all) => all.map((p) => (p as HTMLElement).innerText.replace(/\s+/g, ' ')));
    expect(text[0]).toContain('I picked up my AWS Solutions Architect Associate along the way.');
    expect(text[1]).toContain("I've worked across healthcare and government sectors, optimising");
    expect(text[1]).toContain('making it quiet and reliable.');
    expect(text[2]).toContain('on the padel courts, tinkering with side projects');
  });

  /** How many words have reached their final colour, by paragraph. */
  const lit = (page: Page) =>
    page.locator('#about p').evaluateAll((all) =>
      all.map((p) => {
        const words = [...p.querySelectorAll('span')];
        const done = words.filter((w) => ['rgb(182, 194, 209)', 'rgb(230, 237, 243)'].includes(getComputedStyle(w).color));
        return done.length / words.length;
      })
    );

  /** How many words are still waiting to be answered, by paragraph. */
  const unlit = (page: Page) =>
    page.locator('#about p').evaluateAll((all) =>
      all.map((p) => [...p.querySelectorAll('span')].filter((w) => getComputedStyle(w).color === 'rgb(114, 127, 146)').length)
    );

  test('should light every word and type every line once it has been scrolled through', async ({ page }) => {
    for (const part of await page.locator('#about [class*="json"], #about p').all()) {
      await part.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(100);
    }
    await page.locator('#experience').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    // Where nothing holds, the parts play in their own time.
    await expect.poll(() => lit(page), { timeout: 10000 }).toEqual([1, 1, 1]);
    await expect.poll(() => coveredLines(page), { timeout: 10000 }).toEqual([]);
  });

  test('should show every word lit under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/website-portfolio/');
    expect(await lit(page)).toEqual([1, 1, 1]);
    expect(await coveredLines(page)).toEqual([]);
  });

  test('should land from a link with the first paragraph lit', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Phones play it on arrival, lower down');
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const from of ['address', 'header']) {
      await page.goto('about:blank');
      await page.goto(`/website-portfolio/${from === 'address' ? '#about' : ''}`);
      await page.waitForLoadState('networkidle');
      if (from === 'header') await page.locator('header nav a', { hasText: 'About' }).click();
      await expect.poll(async () => (await unlit(page))[0], from).toBe(0);
      expect((await unlit(page))[2], from).toBeGreaterThan(0);
    }
  });

  test('should show all of it on a phone without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/website-portfolio/');
    expect(await lit(page)).toEqual([1, 1, 1]);
    expect(await coveredLines(page)).toEqual([]);
    await context.close();
  });

  test('should hand over to scrolling when a phone-sized window is widened', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Needs a window to resize');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/website-portfolio/');
    await expect(page.locator('#about [class*="wires"] path')).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('#about [class*="wires"] path').first()).toBeAttached();
    await expect(page.locator('#about [class*="wires"]')).toHaveCSS('display', 'block');
    await page.locator('#experience').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    await expect.poll(() => lit(page)).toEqual([1, 1, 1]);
    await expect.poll(() => coveredLines(page)).toEqual([]);
  });

  const lineOpacities = (page: Page) =>
    page.locator('#about [class*="obj"] > *').evaluateAll((lines) => lines.map((el) => getComputedStyle(el).opacity));

  test('should wait, faint, until a phone scrolls to it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    expect(await lineOpacities(page)).toEqual(Array(14).fill('0.12'));
    await page.locator('#about [class*="json"]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect.poll(() => lineOpacities(page)).toEqual(Array(14).fill('1'));
  });

  test('should not type over what a phone has shown when it is turned', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    const json = page.locator('#about [class*="json"]');
    // Only just far enough onto the screen to be shown.
    await json.evaluate((el) =>
      window.scrollBy({ top: el.getBoundingClientRect().top - window.innerHeight + 90, behavior: 'instant' })
    );
    await expect.poll(() => lineOpacities(page)).toEqual(Array(14).fill('1'));
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await coveredLines(page)).toEqual([]);
  });

  test('should play at its own pace when a held window is turned part way through', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Needs a window to resize');
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    await page.locator('#about').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    // The scroll has to reach the timeline before the turn, or there is nothing to carry over.
    await page.waitForTimeout(500);
    expect(await coveredLines(page)).not.toEqual([]);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.locator('#about p').last().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect.poll(() => coveredLines(page), { timeout: 8000 }).toEqual([]);
    await expect.poll(() => lit(page), { timeout: 8000 }).toEqual([1, 1, 1]);
  });

  for (const [width, height] of [[1024, 640], [1024, 768], [1440, 900], [1920, 1080], [2560, 1440]]) {
    test(`should hold still while its words light at ${width}x${height}`, async ({ page, isMobile }) => {
      test.skip(!!isMobile, 'Phones do not pin it');
      await page.setViewportSize({ width, height });
      await page.goto('/website-portfolio/');
      await page.waitForLoadState('networkidle');
      // As a link to the section lands: the first paragraph has lit, the last has not.
      await page.locator('#about').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect.poll(async () => (await unlit(page))[0]).toBe(0);
      expect((await unlit(page))[2]).toBeGreaterThan(0);
      expect((await lit(page))[2]).toBe(0);
      expect(await coveredLines(page)).not.toEqual([]);

      const text = page.locator('#about p');
      const scroll = (by: number) =>
        page.evaluate(async (top) => {
          window.scrollBy({ top, behavior: 'instant' });
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }, by);
      await scroll(120); // on to where it holds
      const top = (await text.first().boundingBox())!.y;
      // All of it fits between the header and the bottom of the window.
      expect(top).toBeGreaterThanOrEqual(72);
      const last = (await text.last().boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(height);

      // Part-way through, each caret stands where its line is uncovered to.
      const apart = await page.locator('#about [class*="caret"]').evaluateAll((carets) =>
        carets.map((caret) => {
          const text = caret.previousElementSibling!;
          const { left, width } = text.getBoundingClientRect();
          const covered = parseFloat(getComputedStyle(text).clipPath.split(' ')[1]) / 100;
          return Math.abs(caret.getBoundingClientRect().left - left - width * (1 - covered));
        })
      );
      expect(apart).toHaveLength(13);
      expect(Math.max(...apart)).toBeLessThan(1);

      let y = top;
      for (let i = 0; i < 20 && Math.abs(y - top) < 1 && (await lit(page))[2] < 1; i++) {
        await scroll(height * 0.05);
        y = (await text.first().boundingBox())!.y;
      }
      expect(await lit(page)).toEqual([1, 1, 1]);
      expect(await coveredLines(page)).toEqual([]);
      expect(Math.abs(y - top)).toBeLessThan(1); // still held when the last word lit
    });
  }
});

test.describe('Experience Section (Timeline)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    await page.locator('#experience').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
  });

  test('should display experience section title', async ({ page }) => {
    const title = page.locator('#experience h2');
    await expect(title).toContainText('Experience');
  });

  test('should display all timeline events', async ({ page }) => {
    const experience = page.locator('#experience');

    // Check for all companies/events
    await expect(experience).toContainText('Contal Services');
    await expect(experience).toContainText('Dye and Durham');
    await expect(experience).toContainText('Scriptsoft');
    await expect(experience).toContainText('Bachelor of Computer Science');
    await expect(experience).toContainText('University of Queensland');
  });

  test('should display timeline event details', async ({ page }) => {
    const experience = page.locator('#experience');

    // Check for job titles/subtitles
    await expect(experience).toContainText('Backend Software Engineer');
    await expect(experience).toContainText('Junior Software Engineer');
    await expect(experience).toContainText('Software Developer');
  });

  test('should display job descriptions', async ({ page }) => {
    const experience = page.locator('#experience');

    await expect(experience).toContainText('care management app');
    await expect(experience).toContainText('.NET microservices');
    await expect(experience).toContainText('Angular on Kubernetes');
  });

  test('should have one heading per timeline entry', async ({ page }) => {
    await expect(page.locator('#experience h3')).toHaveCount(4);
  });
});

test.describe('Footer', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    await page.locator('footer').scrollIntoViewIfNeeded();
  });

  test('should invite contact', async ({ page }) => {
    await expect(page.locator('footer#contact')).toContainText("Let's connect.");
  });

  test('should display LinkedIn social link', async ({ page }) => {
    const linkedinLink = page.locator('footer a[href*="linkedin"]');
    await expect(linkedinLink).toBeVisible();
    await expect(linkedinLink).toHaveAttribute('target', '_blank');
    await expect(linkedinLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('should display GitHub social link', async ({ page }) => {
    const githubLink = page.locator('footer a[href*="github"]');
    await expect(githubLink).toBeVisible();
    await expect(githubLink).toHaveAttribute('target', '_blank');
    await expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('should have correct LinkedIn URL', async ({ page }) => {
    const linkedinLink = page.locator('footer a[href*="linkedin"]');
    await expect(linkedinLink).toHaveAttribute('href', 'https://www.linkedin.com/in/juan-espares/');
  });

  test('should have correct GitHub URL', async ({ page }) => {
    const githubLink = page.locator('footer a[href*="github"]');
    await expect(githubLink).toHaveAttribute('href', 'https://github.com/juanE98');
  });
});

test.describe('Responsive Design', () => {
  test('should work on desktop viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    const nav = page.locator('header nav');
    await expect(nav).toBeVisible();
  });

  test('should work on tablet viewport', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('header nav')).toBeVisible();
  });

  test('should work on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    // Every link is on screen, with no menu to open.
    const links = page.locator('header nav a');
    for (const link of await links.all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('header button')).toHaveCount(0);
    for (const link of await page.locator('header a').all()) {
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await links.filter({ hasText: 'Experience' }).click();
    await expect(page.locator('#experience')).toBeInViewport();
  });

  test('should work on small mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    // Page should still be usable
    const header = page.locator('header');
    await expect(header).toBeVisible();

    const homeSection = page.locator('#home');
    await expect(homeSection).toBeVisible();
  });
});

test.describe('Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  });

  test('should have alt text on all images', async ({ page }) => {
    const images = page.locator('img');
    const count = await images.count();

    for (let i = 0; i < Math.min(count, 20); i++) {
      const img = images.nth(i);
      // Empty marks decoration, as for an icon beside its own name.
      await expect(img).toHaveAttribute('alt');
    }
  });

  test('should have proper heading hierarchy', async ({ page }) => {
    // Should have h1
    const h1 = page.locator('h1');
    await expect(h1).toBeVisible();

    // One h2 per titled section
    await expect(page.locator('h2')).toHaveText(['About', 'Experience', 'Projects']);
  });

  test('should have semantic HTML structure', async ({ page }) => {
    // Check for semantic elements
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
    await expect(page.locator('nav')).toBeAttached();
  });

  test('should have external links with proper attributes', async ({ page }) => {
    const externalLinks = page.locator('a[target="_blank"]');
    const count = await externalLinks.count();

    for (let i = 0; i < count; i++) {
      const link = externalLinks.nth(i);
      await expect(link).toHaveAttribute('rel', /noopener/);
    }
  });
});

test.describe('Performance and Loading', () => {
  test('should load within reasonable time', async ({ page }) => {
    const startTime = Date.now();
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
    const loadTime = Date.now() - startTime;

    // Page should load within 10 seconds
    expect(loadTime).toBeLessThan(10000);
  });

  test('should have no console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    // Filter out known acceptable errors (like favicon 404)
    const criticalErrors = consoleErrors.filter(
      (error) => !error.includes('favicon') && !error.includes('404')
    );
    expect(criticalErrors).toHaveLength(0);
  });
});

test.describe('URL and Navigation State', () => {
  test('should update URL hash when navigating', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'Desktop navigation test');

    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    await page.locator('header nav a', { hasText: 'Experience' }).click();

    await expect(page).toHaveURL(/#experience$/);
  });

  test('should navigate to section from URL hash', async ({ page }) => {
    await page.goto('/website-portfolio/#experience');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    const experienceSection = page.locator('#experience');
    await expect(experienceSection).toBeInViewport();
  });

  test('should return to the home page with Back after visiting a project', async ({ page }) => {
    await page.route(`${WEATHER_API_URL}/**`, (route) => route.abort());
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    // Regression: after a plain <a href="#..."> Back changes the URL but keeps the project page.
    await page.locator('header nav a', { hasText: 'Projects' }).click();
    await expect(page).toHaveURL(/#projects$/);
    await page.getByRole('link', { name: 'See it live: Court Weather' }).click();
    await expect(page).toHaveURL(/\/padel$/);
    await expect(page.locator('#home')).toHaveCount(0);

    await page.goBack();

    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('#home')).toBeVisible();
  });
});
