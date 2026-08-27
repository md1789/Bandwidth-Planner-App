import { render, screen } from '@testing-library/react';

import { App } from './App';

describe('App', () => {
  it('renders the Bandwidth foundation', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Bandwidth' })).toBeInTheDocument();
    expect(screen.getByText(/time and energy actually left/i)).toBeInTheDocument();
  });
});
