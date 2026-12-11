import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { problemDetailsInterceptor } from '@talabat/core-http';

import { AppError, AppErrorCode, isAppError } from './app-error';
import { customerErrorInterceptor } from './customer-error.interceptor';
import { publicErrorTitle } from './public-error-title';

/**
 * The Customer maps core-http's untrusted transport error to its own typed codes (design D5, test catalogue T1 #11).
 * These are the Phase 3 ProblemDetails assertions, unchanged, now run through the Customer's own mapping.
 */
describe('customerErrorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([customerErrorInterceptor, problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('maps a known Problem Details error code to AppError', async () => {
    const body = {
      title: 'Customer profile is required',
      detail: 'Create a profile before continuing.',
      errorCode: 'ProfileNotCreated',
    };
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').flush(body, { status: 409, statusText: 'Conflict' });

    await expect(response).rejects.toEqual({
      status: 409,
      code: AppErrorCode.ProfileNotCreated,
      title: 'Customer profile is required',
      detail: 'Create a profile before continuing.',
      isNetworkError: false,
    } satisfies AppError);
  });

  it('degrades an unrecognised backend error code to fixed public copy without raw fields', async () => {
    const body = {
      title: 'A newer backend error',
      detail: 'Backend implementation detail',
      extensions: { traceId: 'secret-trace' },
      errorCode: 'FutureErrorCode',
    };
    const response = firstValueFrom(http.get('/test'));

    httpTesting
      .expectOne('/test')
      .flush(body, { status: 422, statusText: 'Unprocessable Entity' });

    await expect(response).rejects.toEqual({
      status: 422,
      code: AppErrorCode.Unknown,
      title: publicErrorTitle,
      isNetworkError: false,
    } satisfies AppError);
  });

  it('never exposes raw title, detail, extensions, or correlation id for an unknown error', async () => {
    const body = {
      title: 'Raw backend title',
      detail: 'Raw backend detail',
      status: 503,
      instance: '/raw/path',
      extensions: { correlationId: 'secret-correlation', token: 'secret-token' },
    };
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').flush(body, { status: 503, statusText: 'Service Unavailable' });

    const error = await response.then(
      () => undefined as never,
      (e: unknown) => e as AppError,
    );
    expect(error.status).toBe(503);
    expect(error.code).toBe(AppErrorCode.Unknown);
    expect(error.title).toBe(publicErrorTitle);
    expect(error.detail).toBeUndefined();
    expect(error.rawError).toBeUndefined();
    expect(JSON.stringify(error)).not.toContain('Raw backend');
    expect(JSON.stringify(error)).not.toContain('secret-');
  });

  it('uses safe defaults when the response has no Problem Details body', async () => {
    const response = firstValueFrom(http.get('/test'));

    httpTesting
      .expectOne('/test')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });

    await expect(response).rejects.toEqual({
      status: 500,
      code: AppErrorCode.Unknown,
      title: publicErrorTitle,
      detail: undefined,
      isNetworkError: false,
    } satisfies AppError);
  });

  it('maps status 0 network failure to a network AppError', async () => {
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').error(new ProgressEvent('error'));

    await expect(response).rejects.toEqual({
      status: 0,
      code: AppErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    } satisfies AppError);
  });

  it('retains only the typed 422 CheckoutUnavailableResponse body on AppError.rawError', async () => {
    const checkoutBody = {
      status: 'unavailable',
      unavailableItems: [
        {
          productId: 12,
          productName: 'Chicken Shawarma Deluxe',
          reason: 'Out of stock',
        },
      ],
    };
    const response = firstValueFrom(http.get('/test'));

    httpTesting
      .expectOne('/test')
      .flush(checkoutBody, { status: 422, statusText: 'Unprocessable Entity' });

    await expect(response).rejects.toEqual({
      status: 422,
      code: AppErrorCode.Unknown,
      title: publicErrorTitle,
      detail: undefined,
      isNetworkError: false,
      rawError: checkoutBody,
    } satisfies AppError);
  });

  it('drops the raw body for an unknown 422 that is not the typed checkout response', async () => {
    const body = { unexpected: 'shape', title: 'hidden' };
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').flush(body, { status: 422, statusText: 'Unprocessable Entity' });

    const error = await response.then(
      () => undefined as never,
      (e: unknown) => e as AppError,
    );

    expect(error.status).toBe(422);
    expect(error.code).toBe(AppErrorCode.Unknown);
    expect(error.title).toBe(publicErrorTitle);
    expect(error.isNetworkError).toBe(false);
    expect(error.rawError).toBeUndefined();
  });

  it('does not retain a raw body for known non-checkout errors', async () => {
    const body = { title: 'Cart operation failed', detail: 'Backend detail', errorCode: 'CartExpired' };
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').flush(body, { status: 409, statusText: 'Conflict' });

    const error = await response.then(
      () => undefined as never,
      (e: unknown) => e as AppError,
    );
    expect(error.code).toBe(AppErrorCode.CartExpired);
    expect(error.rawError).toBeUndefined();
  });

  it.each([
    ['CrossRestaurantCart', 409],
    ['CartExpired', 409],
    ['CartNotActive', 409],
    ['CartItemNotFound', 404],
    ['ProductUnavailable', 422],
    ['RestaurantClosed', 422],
    ['RestaurantInactive', 422],
    ['InvalidQuantity', 400],
  ] as const)('maps cart domain error code %s to AppError', async (errorCode, status) => {
    const body = { title: `${errorCode} occurred`, detail: 'Cart operation failed', errorCode };
    const response = firstValueFrom(http.get('/test'));

    httpTesting
      .expectOne('/test')
      .flush(body, { status, statusText: 'Error' });

    await expect(response).rejects.toEqual({
      status,
      code: AppErrorCode[errorCode],
      title: `${errorCode} occurred`,
      detail: 'Cart operation failed',
      isNetworkError: false,
    } satisfies AppError);
  });
  it('problem details errorCode OrderNotFound maps to AppErrorCode', async () => {
    const body = { title: 'Order not found', detail: 'Order was not found.', errorCode: 'OrderNotFound' };
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').flush(body, { status: 404, statusText: 'Not Found' });

    await expect(response).rejects.toEqual({
      status: 404,
      code: AppErrorCode.OrderNotFound,
      title: 'Order not found',
      detail: 'Order was not found.',
      isNetworkError: false,
    } satisfies AppError);
  });
  it.each(['OrderNoLongerCancellable', 'ConcurrencyConflict'] as const)(
    'problem details errorCode OrderNoLongerCancellable and ConcurrencyConflict map to AppErrorCode (%s)',
    async (errorCode) => {
      const body = { title: 'Conflict', detail: 'The order changed.', errorCode };
      const response = firstValueFrom(http.get('/test'));

      httpTesting.expectOne('/test').flush(body, { status: 409, statusText: 'Conflict' });

      await expect(response).rejects.toMatchObject({ status: 409, code: errorCode });
      expect(Object.values(AppErrorCode)).toContain(errorCode);
    },
  );
});

describe('customerErrorInterceptor without the core-http interceptor', () => {
  it('passes through an error that is not a core-http transport error', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([customerErrorInterceptor])), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpClient);
    const httpTesting = TestBed.inject(HttpTestingController);
    const response = firstValueFrom(http.get('/test'));
    httpTesting.expectOne('/test').flush(null, { status: 404, statusText: 'Not Found' });

    const error = await response.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(isAppError(error)).toBe(false);
  });
});
