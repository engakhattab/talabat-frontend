import { UserManager } from 'oidc-client-ts';

import { SIGNIN_CALLBACK_PATH } from './oidc-config';

/**
 * Inside the hidden silent sign-in iframe (D12), hands the callback URL back to the parent window and returns
 * true, so `main.ts` does not bootstrap a second app (which would start its own silent sign-in).
 *
 * `signinSilentCallback()` only posts the URL to the parent on the same origin; the parent's UserManager
 * validates state and exchanges the code, so the settings here are never used for a request.
 */
export function completeSilentSignInInFrame(win: Window = window): boolean {
  if (win.self === win.top || win.location.pathname !== SIGNIN_CALLBACK_PATH) return false;
  void new UserManager({
    authority: win.location.origin,
    client_id: 'silent-callback',
    redirect_uri: win.location.href,
  }).signinSilentCallback();
  return true;
}
