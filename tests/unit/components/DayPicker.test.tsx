import { render, screen, within, fireEvent } from '@testing-library/react';
import DayPicker from '@/components/PadelWeather/DayPicker';
import type { DayQuality } from '@/types/padelWeather';

type Props = React.ComponentProps<typeof DayPicker>;

// 14 consecutive days from `start`.
const range = (start: string): Props['days'] =>
  Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10),
    pending: false,
    quality: 'GOOD' as DayQuality,
  }));

const buttons = () => within(screen.getByRole('group', { name: 'Day' })).getAllByRole('button');

function renderPicker(props: Partial<Props> = {}) {
  const days = props.days ?? range('2026-12-29');
  return render(<DayPicker days={days} selected={days[0].date} onSelect={() => {}} {...props} />);
}

describe('DayPicker', () => {
  it.each([
    ['2026-12-29', '2'], // Tuesday
    ['2026-12-28', '1'], // Monday
    ['2027-01-03', '7'], // Sunday
  ])('places %s under its weekday', (start, column) => {
    renderPicker({ days: range(start) });
    expect(buttons()).toHaveLength(14);
    expect(buttons()[0].style.gridColumnStart).toBe(column);
    // The rest follow on in the grid.
    expect(buttons()[1].style.gridColumnStart).toBe('');
  });

  it('tags today and the first of a month', () => {
    renderPicker(); // 29 December to 11 January
    expect(buttons().slice(0, 5).map((b) => b.textContent)).toEqual([
      'Today29Good',
      '30Good',
      '31Good',
      'Jan1Good',
      '2Good',
    ]);
  });

  it('says each day in words and in its accessible name', () => {
    const days = range('2026-12-15');
    days[1].quality = 'MIXED';
    days[2].quality = 'POOR';
    days[3] = { ...days[3], pending: true, quality: null };
    days[4].quality = null;
    renderPicker({ days });

    const expected = [
      ['Today, Tuesday 15 December, good day', 'Today15Good'],
      ['Wednesday 16 December, mixed day', '16Mixed'],
      ['Thursday 17 December, poor day', '17Poor'],
      ['Friday 18 December, not forecast yet', '18–'],
      ['Saturday 19 December, no hours left', '19–'],
    ];
    expected.forEach(([name, text], i) => {
      expect(buttons()[i]).toHaveAccessibleName(name);
      expect(buttons()[i]).toHaveTextContent(text);
    });
  });

  it('marks the chosen day and reports a new one', () => {
    const onSelect = jest.fn();
    renderPicker({ selected: '2026-12-30', onSelect });
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual(
      buttons().map((_, i) => String(i === 1)),
    );
    fireEvent.click(buttons()[3]);
    expect(onSelect).toHaveBeenCalledWith('2027-01-01');
  });
});
