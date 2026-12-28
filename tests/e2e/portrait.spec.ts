import { test, expect, type Page } from '@playwright/test';

const circuit = (page: Page) => page.locator('#home img[class*="circuit"]');
const sweepOf = (page: Page) =>
  circuit(page).evaluate((el) => getComputedStyle(el).getPropertyValue('--sweep'));

test.describe('Portrait', () => {
  test('should load the figure and the circuit', async ({ page }) => {
    await page.goto('/website-portfolio/');

    const images = page.locator('#home img[src*="/portrait-"]');
    await expect(images).toHaveCount(3);
    for (const img of await images.all()) {
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('should finish drawing the circuit', async ({ page }) => {
    await page.goto('/website-portfolio/');
    await circuit(page).scrollIntoViewIfNeeded();

    await expect.poll(() => sweepOf(page)).toBe('360deg');
  });

  test('should show the circuit drawn and still under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/website-portfolio/');

    expect(await sweepOf(page)).toBe('360deg');
    await expect(page.locator('#home [class*="signal"]')).toHaveCSS('opacity', '0');
    expect(await page.locator('#home [class*="stack"]').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });

  // Wider than a phone, so the sweep remains, and short enough that the portrait starts off screen.
  const belowTheFold = async (page: Page, width = 800) => {
    await page.setViewportSize({ width, height: 400 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');
  };
  const figure = (page: Page) => page.locator('#home img[class*="figure"]');
  const inMiddle = (page: Page) =>
    circuit(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

  test('should wait to draw until a small screen can see it', async ({ page }) => {
    await belowTheFold(page);

    await expect(circuit(page)).toHaveCSS('animation-play-state', 'paused');
    await expect(figure(page)).toHaveCSS('animation-play-state', 'paused');
    expect(await sweepOf(page)).toBe('0deg');

    await inMiddle(page);
    await expect.poll(() => sweepOf(page)).toBe('360deg');
    await expect(figure(page)).toHaveCSS('opacity', '1');
  });

  test('should print the circuit drawn before it has been seen', async ({ page }) => {
    await belowTheFold(page);
    await expect(circuit(page)).toHaveCSS('animation-play-state', 'paused');

    await page.emulateMedia({ media: 'print' });

    await expect.poll(() => sweepOf(page)).toBe('360deg');
  });

  test('should keep the circuit and figure clear until a phone can see them', async ({ page }) => {
    await belowTheFold(page, 390);
    await expect(circuit(page)).toHaveCSS('opacity', '0');
    await expect(figure(page)).toHaveCSS('opacity', '0');

    await inMiddle(page);
    await expect(circuit(page)).toHaveCSS('opacity', '0.72');
    await expect(figure(page)).toHaveCSS('opacity', '1');
    await expect(figure(page)).toHaveCSS('transform', 'none');
  });

  test('should not stay blank after a phone loads at the end of the page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/website-portfolio/#contact');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

    // Only its top edge is on screen here, too little to start it: the end of the page did.
    await expect(circuit(page)).toHaveCSS('opacity', '0.72');
    await expect(figure(page)).toHaveCSS('opacity', '1');
  });

  // Dense screens are where a rounded layout offset shows as a doubled line.
  test.describe('travelling light', () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

    test('should move the light without moving the artwork', async ({ page }) => {
      await page.goto('/website-portfolio/');
      await circuit(page).scrollIntoViewIfNeeded();
      const signal = page.locator('#home [class*="signal"]');
      await expect(signal).toHaveCSS('opacity', '1');
      await expect(signal).toHaveCSS('mask-image', /conic-gradient/);
      await expect.poll(() => sweepOf(page)).toBe('360deg');

      // Compare the whole artwork as drawn: no mask or filter, nothing else in the disc.
      await page.addStyleTag({
        content: `header, #home [class*="orbit"], #home [class*="figure"] { visibility: hidden !important }
          #home [class*="circuit"] { opacity: 1 !important; transition: none !important }
          #home [class*="signal"] { mask-image: none !important }
          #home [class*="signal"] img { filter: none !important }`,
      });
      const drawnAt = async (time: number | null) => {
        await signal.evaluate((wrapper: HTMLElement, time) => {
          const img = wrapper.querySelector('img')!;
          for (const animation of [...wrapper.getAnimations(), ...img.getAnimations()]) {
            animation.pause();
            if (time !== null) animation.currentTime = time;
          }
          wrapper.style.visibility = time === null ? 'hidden' : '';
          wrapper.parentElement!.querySelector('img')!.style.visibility = time === null ? '' : 'hidden';
        }, time);
        return (await page.locator('#home [class*="disc"]').screenshot()).toString('base64');
      };
      const still = await drawnAt(null);

      for (const time of [3000, 4500, 8000]) {
        const moved = await drawnAt(time);
        await expect(signal).not.toHaveCSS('transform', 'none');
        const differing = await page.evaluate(
          async (shots) => {
            const [a, b] = await Promise.all(
              shots.map(async (shot) => {
                const bytes = Uint8Array.from(atob(shot), (c) => c.charCodeAt(0));
                const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
                context.drawImage(bitmap, 0, 0);
                return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
              })
            );
            // Green carries the cyan lines.
            return a.filter((value, i) => i % 4 === 1 && Math.abs(value - b[i]) > 40).length;
          },
          [still, moved]
        );

        // A pixel of drift changes tens of thousands.
        expect(differing).toBeLessThan(500);
      }
    });
  });
});
