import { render } from '@testing-library/react';
import { useTallScene } from '@/hooks/useTallScene';

beforeAll(() => {
  window.ResizeObserver = class {
    constructor(private check: () => void) {}
    observe = () => this.check();
    unobserve = jest.fn();
    disconnect = jest.fn();
  } as unknown as typeof ResizeObserver;
});

function Scene() {
  return (
    <section>
      <div ref={useTallScene()} style={{ top: '72px' }} />
    </section>
  );
}

// Zoomed out, offsetHeight rounds up while innerHeight rounds down.
it.each([
  [1, false],
  [2, true],
])('a scene %ipx past the window counts as too tall: %s', (over, tall) => {
  jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(window.innerHeight - 72 + over);
  const { container } = render(<Scene />);
  expect(container.querySelector('section')!.hasAttribute('data-tall')).toBe(tall);
});
