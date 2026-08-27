import { render, screen } from '@testing-library/react';

import { App } from './App';

describe('App', () => {
  it('offers a local blank planner on first launch', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Bandwidth' })).toBeInTheDocument();
    expect(screen.getByText(/time and energy you actually have left/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /blank planner/i })).toBeInTheDocument();
  });
});
