/** The fixed loopback topology of the Owner E2E suite (specs/009; backend `.claude/launch.json`). */
export const OWNER_SPA_URL = 'http://localhost:4500';
export const IDENTITY_ORIGIN = 'https://localhost:7237';
export const OWNER_API_ORIGIN = 'https://localhost:7410';

/** The Owner app's protected prefix: the only place its bearer token may go. */
export const OWNER_PROTECTED_PREFIX = '/api/owner';

export const IDENTITY_DISCOVERY = `${IDENTITY_ORIGIN}/.well-known/openid-configuration`;
export const OWNER_IDENTITY_CLIENT_ID = 'talabat-owner-spa';
