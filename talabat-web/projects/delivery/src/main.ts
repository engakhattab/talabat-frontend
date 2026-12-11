import { completeSilentSignInInFrame } from '@talabat/core-auth';

import { bootstrapDelivery } from './bootstrap';

// Inside the hidden silent sign-in iframe only hand the result back to the parent; never bootstrap there.
if (!completeSilentSignInInFrame()) {
  void bootstrapDelivery();
}
