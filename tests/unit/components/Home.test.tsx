import { render, screen } from '@testing-library/react';
import Home from '@/components/Home/Home';

// The marker shows a link went through next/link rather than a plain anchor, which breaks Back.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, onNavigate, ...props }: React.ComponentProps<'a'> & { onNavigate?: () => void }) => (
    <a data-next-link onClick={onNavigate} {...props}>{children}</a>
  ),
}));

it('links to Projects through next/link', () => {
  render(<Home />);
  const link = screen.getByRole('link', { name: 'See my work' });
  expect(link).toHaveAttribute('href', '#projects');
  expect(link).toHaveAttribute('data-next-link');
});

it('names its commands in words, and lists the facts', () => {
  render(<Home />);
  expect(screen.getByRole('link', { name: 'cat about.md (about me)' })).toHaveAttribute('href', '#about');
  expect(screen.getByRole('link', { name: 'Scroll to technologies' })).toHaveAttribute('href', '#technologies');
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    '4+ years shipping',
    'AWS SAA certified',
    'UQ CompSci grad',
  ]);
});
