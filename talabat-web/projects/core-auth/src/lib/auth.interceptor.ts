import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { AUTH_APP_OPTIONS } from './auth-app-options';
import { AuthStore } from './auth.store';
import { AUTH_RUNTIME_CONFIG } from './oidc-config';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const config = inject(AUTH_RUNTIME_CONFIG);
  const { protectedPathPrefix } = inject(AUTH_APP_OPTIONS);
  const auth = inject(AuthStore);
  const token = auth.getAccessToken();
  const eligible = isProtectedApiRequest(request.url, config.apiBaseUrl, protectedPathPrefix);
  const outgoing =
    eligible && token && !request.headers.has('Authorization')
      ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (eligible && hasStatus(error, 401)) auth.handleUnauthorized();
      else if (eligible && hasStatus(error, 403)) auth.handleForbidden();
      return throwError(() => error);
    }),
  );
};

/**
 * True only for an exact origin match with `configuredBaseUrl` and a path equal to, or under, the base path plus
 * `protectedPathPrefix` (a path-boundary match: `/api/agentx` is not under `/api/agent`).
 * A malformed prefix never matches, so a misconfigured app sends no token rather than too many.
 */
export function isProtectedApiRequest(
  requestUrl: string,
  configuredBaseUrl: string,
  protectedPathPrefix: string,
): boolean {
  if (!/^(\/[^/]+)+$/u.test(protectedPathPrefix)) return false;
  try {
    const base = new URL(configuredBaseUrl);
    const request = new URL(requestUrl, base.origin);
    if (request.origin !== base.origin) return false;

    const basePath = base.pathname.replace(/\/$/u, '');
    const protectedPath = `${basePath}${protectedPathPrefix}`;
    return request.pathname === protectedPath || request.pathname.startsWith(`${protectedPath}/`);
  } catch {
    return false;
  }
}

function hasStatus(error: unknown, status: number): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === status;
}
