import { render } from '@testing-library/react';
import About from '@/components/About/About';
import { LANDINGS } from '@/components/About/response';

jest.mock('@/hooks/useScrollVisibility', () => ({ useScrollVisibility: () => ({ current: null }) }));

beforeAll(() => {
  window.ResizeObserver = class {
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
  };
  Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() } });
});

describe('About', () => {
  it('lands each value of the object when the design says', () => {
    expect(LANDINGS.map((time) => +time.toFixed(1))).toEqual([9.1, 19.3, 31.2, 33.6, 48.3, 59.1, 61.8, 71.7, 74.8, 80.7]);
  });

  it('keeps the words of the three paragraphs', () => {
    const { container } = render(<About />);
    expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      "I'm a software engineer with over 4 years of experience. I studied Computer Science at the University of Queensland after a detour through pharmacy, which is probably why I still gravitate toward health-related work. I picked up my AWS Solutions Architect Associate along the way.",
      "I've worked across healthcare and government sectors, optimising API integrations and automating manual workflows. I enjoy taking something messy or painful and making it quiet and reliable.",
      "Outside of work, you'll find me on the padel courts, tinkering with side projects, or diving into football and health analytics.",
    ]);
  });

  it('keeps the object, which repeats the text, away from screen readers', () => {
    const { container } = render(<About />);
    const object = container.querySelector('[aria-hidden="true"]')!;
    expect([...object.querySelectorAll('em')].map((key) => key.textContent)).toEqual(
      ['role', 'experience', 'studied', 'certified', 'sectors', 'off_duty']
    );
    expect(object.textContent).toContain('["Computer Science", "pharmacy"],');
  });
});
