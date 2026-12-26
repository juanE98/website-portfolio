import { fireEvent, render, screen, within } from '@testing-library/react';
import FplPredictions from '@/components/FplPredictions/FplPredictions';
import { useFplPredictions } from '@/hooks/useFplPredictions';
import { FplPlayer, Position } from '@/types/fpl';

jest.mock('@/hooks/useLatestGameweek', () => ({
  useLatestGameweek: () => ({ latestGameweek: 25 }),
}));
jest.mock('@/hooks/useFplPredictions', () => ({ useFplPredictions: jest.fn() }));

const player = (
  player_name: string,
  position: string,
  predicted_points: number,
  haul_probability: number,
  chance_of_playing = 100,
): FplPlayer => ({
  player_id: 0,
  team: '',
  gameweek: 25,
  player_name,
  position,
  predicted_points,
  haul_probability,
  chance_of_playing,
});

const EVERYONE = [
  player('Salah', 'MID', 8.5, 40),
  player('Haaland', 'FWD', 9.2, 20, 75),
  player('Raya', 'GKP', 3.9, 10, 0),
];

const refetch = jest.fn();

function mockPredictions(state: Partial<ReturnType<typeof useFplPredictions>> = {}) {
  jest.mocked(useFplPredictions).mockImplementation((_gameweek, position: Position) => ({
    players: position === 'ALL' ? EVERYONE : EVERYONE.filter((p) => p.position === position),
    gameweek: 25,
    loading: false,
    error: null,
    refetch,
    ...state,
  }));
}

const names = () => screen.getAllByRole('rowheader').map((cell) => cell.firstChild!.textContent);
const header = (name: RegExp) => screen.getByRole('columnheader', { name });
const barWidths = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.meter')].map((bar) => bar.style.width);

describe('FplPredictions', () => {
  beforeEach(() => mockPredictions());

  it('sorts by haul chance, then by the header clicked: text A to Z, numbers highest first', () => {
    render(<FplPredictions />);
    expect(names()).toEqual(['Salah', 'Haaland', 'Raya']);
    expect(header(/Haul/)).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: 'Player' }));
    expect(header(/Player/)).toHaveAttribute('aria-sort', 'ascending');
    expect(header(/Haul/)).toHaveAttribute('aria-sort', 'none');
    expect(names()).toEqual(['Haaland', 'Raya', 'Salah']);

    fireEvent.click(screen.getByRole('button', { name: 'Player' }));
    expect(names()).toEqual(['Salah', 'Raya', 'Haaland']);

    fireEvent.click(screen.getByRole('button', { name: 'Points' }));
    expect(header(/Points/)).toHaveAttribute('aria-sort', 'descending');
    expect(names()).toEqual(['Haaland', 'Salah', 'Raya']);

    fireEvent.click(screen.getByRole('button', { name: 'Pos' }));
    expect(names()).toEqual(['Haaland', 'Raya', 'Salah']);

    fireEvent.click(screen.getByRole('button', { name: /Haul/ }));
    expect(header(/Haul/)).toHaveAttribute('aria-sort', 'descending');
    expect(names()).toEqual(['Salah', 'Haaland', 'Raya']);

    fireEvent.click(screen.getByRole('button', { name: /Haul/ }));
    expect(names()).toEqual(['Raya', 'Haaland', 'Salah']);
  });

  it('says in text who is doubtful or out', () => {
    render(<FplPredictions />);
    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Salah',
      'Haaland 75% fit',
      'Raya Out',
    ]);
  });

  it('measures every bar against the best haul chance in all positions', () => {
    const { container } = render(<FplPredictions />);
    expect(barWidths(container)).toEqual(['100%', '50%', '25%']);

    fireEvent.click(screen.getByRole('button', { name: 'Goalkeepers' }));
    expect(screen.getByRole('button', { name: 'Goalkeepers' })).toHaveAttribute('aria-pressed', 'true');
    expect(names()).toEqual(['Raya']);
    expect(barWidths(container)).toEqual(['25%']);
    // The printed number stays the real one.
    expect(screen.getByText('10.0%')).toBeInTheDocument();
  });

  it('marks the table busy behind five skeleton rows while loading', () => {
    mockPredictions({ players: [], loading: true });
    render(<FplPredictions />);
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('aria-busy', 'true');
    expect(within(table).getAllByRole('row')).toHaveLength(6);
  });

  it('shows the error with a Retry button in place of the table', () => {
    mockPredictions({ players: [], error: 'API error: 500' });
    render(<FplPredictions />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('API error: 500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('says so when there are no players', () => {
    mockPredictions({ players: [] });
    render(<FplPredictions />);
    expect(screen.getByText('No data available')).toBeInTheDocument();
  });
});
