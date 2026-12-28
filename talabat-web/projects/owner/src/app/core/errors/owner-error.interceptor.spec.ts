import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailsInterceptor } from '@talabat/core-http';
import { firstValueFrom } from 'rxjs';

import { OwnerError } from './owner-error';
import { OwnerErrorCode } from './owner-error-code';
import { isOwnerError } from './is-owner-error';
import { ownerErrorInterceptor } from './owner-error.interceptor';
import { publicErrorTitle } from './public-error-title';

/**
 * The Owner app maps core-http's untrusted transport error to its own typed codes (specs/009, "Contract used"). Features
 * branch on `OwnerErrorCode`, never on the HTTP status or message text, so 401 and 403 get typed codes here.
 */
describe('ownerErrorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([ownerErrorInterceptor, problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  async function failWith(body: object | null, status: number): Promise<OwnerError> {
    const response = firstValueFrom(http.get('/api/owner/test'));
    httpTesting.expectOne('/api/owner/test').flush(body, { status, statusText: 'Error' });
    return response.then(
      () => {
        throw new Error('expected a failure');
      },
      (error: unknown) => error as OwnerError,
    );
  }

  it.each([
    ['RestaurantNotFound', 404],
    ['OrderNotFound', 404],
    ['ProductNotFound', 404],
    ['DuplicateProduct', 409],
    ['InvalidOpeningHours', 400],
    ['ValidationFailed', 400],
    ['ConcurrencyConflict', 409],
    ['InvalidOrderFulfillmentStatusTransitionException', 409],
    ['ReasonCodeNotAllowedException', 400],
    ['ReasonCodeRequiredException', 400],
    ['ReasonNoteRequiredException', 400],
    ['ReasonNoteTooLongException', 400],
  ] as const)('keeps the backend code %s as a typed Owner code', async (errorCode, status) => {
    const error = await failWith({ title: 'Refused', detail: 'The backend said no.', errorCode }, status);

    expect(error).toEqual({
      status,
      code: errorCode,
      title: 'Refused',
      detail: 'The backend said no.',
      isNetworkError: false,
    } satisfies OwnerError);
    expect(isOwnerError(error)).toBe(true);
  });

  it('degrades an unrecognised backend code to Unknown with fixed public copy and no raw fields', async () => {
    const error = await failWith(
      { title: 'Raw backend title', detail: 'Raw detail', errorCode: 'FutureErrorCode', traceId: 'secret-trace' },
      422,
    );

    expect(error).toEqual({
      status: 422,
      code: OwnerErrorCode.Unknown,
      title: publicErrorTitle,
      isNetworkError: false,
    } satisfies OwnerError);
    expect(JSON.stringify(error)).not.toContain('Raw');
    expect(JSON.stringify(error)).not.toContain('secret-');
  });

  it('gives a 401 the typed SessionExpired code, whatever the body says', async () => {
    const error = await failWith({ title: 'Unauthorized', errorCode: 'OrderNotFound' }, 401);

    expect(error.code).toBe(OwnerErrorCode.SessionExpired);
    expect(error.status).toBe(401);
    expect(error.isNetworkError).toBe(false);
  });

  it('gives a 403 the typed AccessDenied code', async () => {
    const error = await failWith(null, 403);

    expect(error.code).toBe(OwnerErrorCode.AccessDenied);
    expect(error.status).toBe(403);
  });

  it('maps a network failure to a network error with the Unknown code', async () => {
    const response = firstValueFrom(http.get('/api/owner/test'));
    httpTesting.expectOne('/api/owner/test').error(new ProgressEvent('error'));

    await expect(response).rejects.toEqual({
      status: 0,
      code: OwnerErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    } satisfies OwnerError);
  });
});

describe('ownerErrorInterceptor without the core-http interceptor', () => {
  it('passes through an error that is not a core-http transport error', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([ownerErrorInterceptor])), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpClient);
    const httpTesting = TestBed.inject(HttpTestingController);
    const response = firstValueFrom(http.get('/test'));
    httpTesting.expectOne('/test').flush(null, { status: 404, statusText: 'Not Found' });

    const error = await response.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(isOwnerError(error)).toBe(false);
  });
});
