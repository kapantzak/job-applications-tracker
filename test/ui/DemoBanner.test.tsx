import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DemoBanner } from '../../src/ui/demo/DemoBanner.js';
import { IS_DEMO } from '../../src/ui/demo/mode.js';

afterEach(cleanup);

describe('DemoBanner', () => {
  it('says the data is invented and links to the install section', () => {
    render(<DemoBanner />);
    const banner = screen.getByRole('complementary', { name: 'Demo' });
    expect(banner).toHaveTextContent('Demo with invented data. Changes are not saved.');
    expect(screen.getByRole('link', { name: 'Install' })).toHaveAttribute(
      'href',
      'https://jobtrack.kapantzakis.gr/#install',
    );
  });

  it('is off outside the demo build', () => {
    expect(IS_DEMO).toBe(false);
  });
});
