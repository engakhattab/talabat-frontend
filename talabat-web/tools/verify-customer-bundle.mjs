import { runBundleAudit } from './verify-app-bundle.mjs';

// Kept for `npm run verify:customer-bundle` and `build:customer:production`; the audit itself is app-neutral.
runBundleAudit('customer');
