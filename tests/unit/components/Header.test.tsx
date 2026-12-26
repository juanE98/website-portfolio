import { render, screen, within } from '@testing-library/react';
import Header from '@/components/Header/Header';

// Mock usePathname from next/navigation
const mockPathname = jest.fn(() => '/');
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname(),
}));

// The marker shows a link went through next/link rather than a plain anchor.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, onNavigate, ...props }: React.ComponentProps<'a'> & { onNavigate?: () => void }) => (
    <a data-next-link onClick={onNavigate} {...props}>{children}</a>
  ),
}));

// jsdom spaces the accent dot's span out of the name; browsers read "juan.espares".
const brand = () => screen.getByRole('link', { name: /^juan ?\. ?espares$/ });
const navLinks = () =>
  within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');

describe('Header', () => {
  beforeEach(() => {
    mockPathname.mockReturnValue('/');
  });

  it('should link the brand to the top of the page', () => {
    render(<Header />);

    expect(brand()).toHaveAttribute('href', '#top');
    expect(brand()).toHaveAttribute('data-next-link');
  });

  it('should link to each section through next/link', () => {
    render(<Header />);

    expect(navLinks().map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['About', '#about'],
      ['Experience', '#experience'],
      ['Projects', '#projects'],
      ['Contact', '#contact'],
    ]);
    navLinks().forEach((link) => expect(link).toHaveAttribute('data-next-link'));
  });

  it('should not render FPL link in nav on home page', () => {
    render(<Header />);

    expect(screen.queryByText('FPL')).not.toBeInTheDocument();
  });
});

describe.each(['/fpl', '/padel'])('Header on %s', (path) => {
  beforeEach(() => {
    mockPathname.mockReturnValue(path);
  });

  it('should only show a Home link pointing to root', () => {
    render(<Header />);

    expect(navLinks()).toHaveLength(1);
    expect(navLinks()[0]).toHaveTextContent('Home');
    expect(navLinks()[0]).toHaveAttribute('href', '/');
  });

  it('should have the brand as a link home', () => {
    render(<Header />);

    expect(brand()).toHaveAttribute('href', '/');
  });

  it('should not show section or FPL links', () => {
    render(<Header />);

    for (const label of ['About', 'Experience', 'Projects', 'Contact', 'FPL']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });
});
