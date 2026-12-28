import { StrictMode } from 'react';
import { render, screen, act } from '@testing-library/react';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';

class FakeObserver {
  static instances: FakeObserver[] = [];
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();
  constructor(
    public callback: (entries: IntersectionObserverEntry[]) => void,
    public options: IntersectionObserverInit = {}
  ) {
    FakeObserver.instances.push(this);
  }
}

const ahead = () =>
  FakeObserver.instances.filter((o) => o.options.rootMargin === '120px 0px').at(-1)!;
const seen = () =>
  FakeObserver.instances.filter((o) => o.options.rootMargin !== '120px 0px').at(-1)!;

const entryFor = (target: Element, { top = 100, ratio = 1, isIntersecting = true } = {}) =>
  ({
    target,
    isIntersecting,
    intersectionRatio: ratio,
    boundingClientRect: { top, left: 0 },
  }) as unknown as IntersectionObserverEntry;

const fire = (observer: FakeObserver, entries: IntersectionObserverEntry[]) =>
  act(() => observer.callback(entries));

let reducedMotion = false;
let now = 0;
let pageHeight = 0;

/** Scrolls to `y`, `ms` after the last event. jsdom's screen is 768px tall. */
const scrollTo = (y: number, ms: number) => {
  now += ms;
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
};

const item = (id: string) => screen.getByTestId(id);
const shown = (id: string) => item(id).classList.contains('in-view');
const atOnce = (id: string) => item(id).classList.contains('now');
const place = (id: string) => item(id).style.getPropertyValue('--b');

const IDS = ['a', 'b', 'c', 'd'];

function Harness({ visibilityThreshold }: { visibilityThreshold?: number }) {
  const ref = useScrollVisibility({ visibilityThreshold });
  return (
    <div ref={ref}>
      {IDS.map((id) => (
        <div key={id} className="reveal" data-testid={id} />
      ))}
    </div>
  );
}

describe('useScrollVisibility', () => {
  beforeEach(() => {
    FakeObserver.instances = [];
    reducedMotion = false;
    now = 1000;
    pageHeight = 5000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      get: () => pageHeight,
    });
    Object.defineProperty(window, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: FakeObserver,
    });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: jest.fn(() => ({ matches: reducedMotion })),
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('starts a block 60px onto the screen', () => {
    render(<Harness />);
    expect(seen().options).toEqual({ rootMargin: '0px 0px -60px 0px' });
  });

  it('shows a block once, stops watching it and never hides it', () => {
    render(<Harness />);

    fire(seen(), [entryFor(item('a'))]);
    expect(shown('a')).toBe(true);
    expect(atOnce('a')).toBe(false);
    expect(seen().unobserve).toHaveBeenCalledWith(item('a'));
    expect(ahead().unobserve).toHaveBeenCalledWith(item('a'));

    fire(seen(), [entryFor(item('a'), { isIntersecting: false })]);
    expect(shown('a')).toBe(true);
    expect(shown('b')).toBe(false);
  });

  it('numbers blocks in screen order, never above 2', () => {
    render(<Harness />);

    fire(seen(), [
      entryFor(item('d'), { top: 400 }),
      entryFor(item('b'), { top: 200 }),
      entryFor(item('a'), { top: 100 }),
      entryFor(item('c'), { top: 300 }),
    ]);

    expect(IDS.map(place)).toEqual(['0', '1', '2', '2']);
  });

  it('shows a block met from above already finished', () => {
    render(<Harness />);
    fire(seen(), [entryFor(item('a'), { top: -20 })]);
    expect(atOnce('a')).toBe(true);
  });

  it('shows blocks already finished when scrolled fast, ahead of the screen too', () => {
    render(<Harness />);
    scrollTo(1500, 500); // a jump after a pause: 1500px over the 100ms cap

    fire(seen(), [entryFor(item('a'))]);
    fire(ahead(), [entryFor(item('b'))]);

    expect(atOnce('a')).toBe(true);
    expect(shown('b')).toBe(true);
    expect(atOnce('b')).toBe(true);
  });

  it('leaves the area ahead alone on a slow scroll, or once a flick is over', () => {
    render(<Harness />);

    scrollTo(20, 16);
    fire(ahead(), [entryFor(item('a'))]);
    expect(shown('a')).toBe(false);

    scrollTo(1000, 16);
    now += 120;
    fire(ahead(), [entryFor(item('a'))]);
    expect(shown('a')).toBe(false);

    fire(seen(), [entryFor(item('a'))]);
    expect(atOnce('a')).toBe(false);
  });

  it('waits for the given share to be visible', () => {
    render(<Harness visibilityThreshold={0.35} />);
    expect(seen().options).toEqual({ threshold: 0.35 });

    fire(seen(), [entryFor(item('a'), { ratio: 0.1 })]);
    expect(shown('a')).toBe(false);

    fire(seen(), [entryFor(item('a'), { ratio: 0.35 })]);
    expect(shown('a')).toBe(true);
  });

  it('shows every block left at the end of the page', () => {
    render(<Harness />);
    item('a').getBoundingClientRect = () => ({ top: -900 }) as DOMRect;

    scrollTo(4100, 5000);
    expect(shown('a')).toBe(false);

    scrollTo(4230, 5000); // 2px short of the end, slowly
    expect(IDS.every(shown)).toBe(true);
    expect(atOnce('a')).toBe(true);
    expect(atOnce('b')).toBe(false);
  });

  it('shows every block left when turning the phone brings the end on screen', () => {
    render(<Harness />);
    expect(shown('a')).toBe(false);

    pageHeight = 768;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(IDS.every(shown)).toBe(true);
  });

  it('shows everything on a page too short to scroll', () => {
    pageHeight = 768;
    render(<Harness />);
    expect(IDS.every(shown)).toBe(true);
  });

  it('works when strict mode runs the effect twice', () => {
    render(
      <StrictMode>
        <Harness />
      </StrictMode>
    );
    expect(seen().observe).toHaveBeenCalledWith(item('a'));
    expect(seen().disconnect).not.toHaveBeenCalled();
    fire(seen(), [entryFor(item('a'))]);
    expect(shown('a')).toBe(true);
  });

  it('shows everything without observing under reduced motion', () => {
    reducedMotion = true;
    render(<Harness />);
    expect(IDS.every(shown)).toBe(true);
    expect(FakeObserver.instances).toHaveLength(0);
  });

  it('cleans up on unmount', () => {
    const remove = jest.spyOn(window, 'removeEventListener');
    const { unmount } = render(<Harness />);
    unmount();

    expect(seen().disconnect).toHaveBeenCalled();
    expect(ahead().disconnect).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
