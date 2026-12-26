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

  test('should wait to draw until a small screen can see it', async ({ page }) => {
    // Short enough that the portrait starts off screen.
    await page.setViewportSize({ width: 390, height: 400 });
    await page.goto('/website-portfolio/');
    await page.waitForLoadState('networkidle');

    await expect(circuit(page)).toHaveCSS('animation-play-state', 'paused');
    expect(await sweepOf(page)).toBe('0deg');

    await circuit(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect.poll(() => sweepOf(page)).toBe('360deg');
  });

  test('should move the light without moving the artwork', async ({ page }) => {
    await page.goto('/website-portfolio/');
    await circuit(page).scrollIntoViewIfNeeded();
    const light = page.locator('#home [class*="signal"] img');
    await expect(light).toHaveCSS('animation-play-state', 'running');

    for (const time of [3000, 4500, 8000]) {
      const { turned, offset } = await light.evaluate((img, time) => {
        const wrapper = img.parentElement!;
        for (const animation of [...wrapper.getAnimations(), ...img.getAnimations()]) {
          animation.pause();
          animation.currentTime = time;
        }
        const still = wrapper.parentElement!.querySelector('img')!.getBoundingClientRect();
        const moving = img.getBoundingClientRect();
        return {
          turned: getComputedStyle(wrapper).transform,
          offset: Math.max(
            ...(['x', 'y', 'width', 'height'] as const).map((side) => Math.abs(moving[side] - still[side]))
          ),
        };
      }, time);

      expect(turned).not.toBe('none');
      expect(offset).toBeLessThan(0.5);
    }
  });
});
