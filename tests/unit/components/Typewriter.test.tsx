import { act, render } from '@testing-library/react';
import Typewriter from '@/components/Home/Typewriter';

const realMatchMedia = window.matchMedia;
let reduced = false;
let changed: () => void;

beforeEach(() => {
  jest.useFakeTimers();
  reduced = false;
  window.matchMedia = () =>
    ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, listener: () => void) => (changed = listener),
      removeEventListener: jest.fn(),
    }) as unknown as MediaQueryList;
});
afterEach(() => {
  jest.useRealTimers();
  window.matchMedia = realMatchMedia;
});

// One timer at a time, as each keystroke sets the next.
const wait = (ms: number) => {
  for (let i = 0; i < ms / 10; i++) act(() => jest.advanceTimersByTime(10));
};

it('types a phrase, deletes it and starts the next', () => {
  const { container } = render(<Typewriter />);
  const text = () => container.textContent;
  expect(text()).toBe('$ ');
  wait(2000);
  expect(text()).toBe('$ I write code');
  wait(3100);
  expect(text()).toMatch(/^\$ I b/);
});

it('stands still under reduced motion, and follows the setting', () => {
  reduced = true;
  const { container } = render(<Typewriter />);
  wait(10);
  expect(container.textContent).toBe('$ I build software');
  expect(jest.getTimerCount()).toBe(0);

  reduced = false;
  act(changed);
  expect(jest.getTimerCount()).toBe(1);
});

it('does not type while off screen, and carries on after', () => {
  const { container } = render(<Typewriter />);
  const line = container.querySelector('p')!;
  wait(1000);
  const before = line.textContent;
  line.setAttribute('data-off', ''); // as useOffScreen does
  wait(2000);
  expect(line.textContent).toBe(before);

  line.removeAttribute('data-off');
  wait(2000);
  expect(line.textContent!.length).toBeGreaterThan(before!.length);
});

it('leaves no timer behind', () => {
  const { unmount } = render(<Typewriter />);
  wait(2000);
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});
