import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAppConfig } from '@talabat/core-config';

import { OWNER_POLL_KEYS } from './app/core/config/owner-poll-keys';
import { OWNER_URL_KEYS } from './app/core/config/owner-url-keys';

/**
 * The runtime config the Owner app ships with (specs/009 D7, D14): the local Owner API and Identity hosts,
 * the `talabat-owner-spa` client registered for port 4500, and the orders and restaurant polling intervals.
 */
describe('committed Owner runtime config', () => {
  const configPath = join(process.cwd(), 'projects/owner/public/assets/config.json');

  it('parses with the Owner poll keys and names the local Owner API, Identity and client', () => {
    const parsed = parseAppConfig(JSON.parse(readFileSync(configPath, 'utf8')), OWNER_POLL_KEYS, OWNER_URL_KEYS);

    expect(parsed.config).toEqual({
      identityAuthority: 'https://localhost:7237',
      apiBaseUrl: 'https://localhost:7410',
      clientId: 'talabat-owner-spa',
      scopes: 'openid profile roles owner.api offline_access',
    });
    expect(parsed.pollIntervals).toEqual({ ordersPollMs: 10000, restaurantPollMs: 60000 });
    // The Owner API sends a photo as a path of the Customer API, which serves the files.
    expect(parsed.urls).toEqual({ photosBaseUrl: 'https://localhost:7056' });
  });
});
