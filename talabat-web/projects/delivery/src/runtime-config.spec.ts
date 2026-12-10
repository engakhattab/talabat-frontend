import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAppConfig } from '@talabat/core-config';

import { DELIVERY_POLL_KEYS } from './app/core/config/delivery-poll-intervals';

/**
 * The runtime config the Delivery app ships with (issue #32; design D15): the local Delivery API and Identity hosts,
 * the `talabat-delivery-spa` client registered for port 4300, and the queue / active-delivery polling intervals.
 */
describe('committed Delivery runtime config', () => {
  const configPath = join(process.cwd(), 'projects/delivery/public/assets/config.json');

  it('parses with the Delivery poll keys and names the local Delivery API, Identity and client', () => {
    const parsed = parseAppConfig(JSON.parse(readFileSync(configPath, 'utf8')), DELIVERY_POLL_KEYS);

    expect(parsed.config).toEqual({
      identityAuthority: 'https://localhost:7237',
      apiBaseUrl: 'https://localhost:7225',
      clientId: 'talabat-delivery-spa',
      scopes: 'openid profile roles delivery.api offline_access',
    });
    expect(parsed.pollIntervals).toEqual({ queuePollMs: 20000, activeDeliveryPollMs: 10000 });
  });
});
