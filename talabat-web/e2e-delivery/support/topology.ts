/** The fixed loopback topology of the Delivery E2E suite (design D20; backend `.claude/launch.json`). */
export const DELIVERY_SPA_URL = 'http://localhost:4300';
export const IDENTITY_ORIGIN = 'https://localhost:7237';
export const DELIVERY_API_ORIGIN = 'https://localhost:7225';

/** The Delivery app's protected prefix: the only place its bearer token may go. */
export const DELIVERY_PROTECTED_PREFIX = '/api/agent';

export const IDENTITY_DISCOVERY = `${IDENTITY_ORIGIN}/.well-known/openid-configuration`;
export const DELIVERY_API_HEALTH = `${DELIVERY_API_ORIGIN}/health`;
export const DELIVERY_IDENTITY_CLIENT_ID = 'talabat-delivery-spa';
