import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailsInterceptor } from '@talabat/core-http';
import { firstValueFrom } from 'rxjs';

import { DeliveryError } from './delivery-error';
import { DeliveryErrorCode } from './delivery-error-code';
import { isDeliveryError } from './is-delivery-error';
import { deliveryErrorInterceptor } from './delivery-error.interceptor';
import { publicErrorTitle } from './public-error-title';

/**
 * The Delivery app maps core-http's untrusted transport error to its own typed codes (design D5, D22). Features
 * branch on `DeliveryErrorCode`, never on the HTTP status or message text, so 401 and 403 get typed codes here.
 */
describe('deliveryErrorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([deliveryErrorInterceptor, problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  async function failWith(body: object | null, status: number): Promise<DeliveryError> {
    const response = firstValueFrom(http.get('/api/agent/test'));
    httpTesting.expectOne('/api/agent/test').flush(body, { status, statusText: 'Error' });
    return response.then(
      () => {
        throw new Error('expected a failure');
      },
      (error: unknown) => error as DeliveryError,
    );
  }

  it.each([
    ['DeliveryAlreadyAssignedException', 409],
    ['AgentNotAvailableException', 409],
    ['InvalidDeliveryStatusTransitionException', 409],
    ['InvalidDeliveryAgentStatusTransitionException', 409],
    ['DeliveryTerminalStateException', 409],
    ['DeliveryNotAssignedException', 409],
    ['FulfillmentNotReady', 409],
    ['DeliveryNotFound', 404],
    ['DeliveryAgentApplicationNotFound', 404],
    ['ConcurrencyConflict', 409],
  ] as const)('keeps the backend code %s as a typed Delivery code', async (errorCode, status) => {
    const error = await failWith({ title: 'Refused', detail: 'The backend said no.', errorCode }, status);

    expect(error).toEqual({
      status,
      code: errorCode,
      title: 'Refused',
      detail: 'The backend said no.',
      isNetworkError: false,
    } satisfies DeliveryError);
    expect(isDeliveryError(error)).toBe(true);
  });

  // The failure report's validation refusals (backend 400, category Validation; design D8, D22): the screen keeps the
  // agent's text and explains, so these must not degrade to Unknown.
  it.each([
    'ReasonCodeNotAllowedException',
    'ReasonCodeRequiredException',
    'ReasonNoteRequiredException',
    'ReasonNoteTooLongException',
  ])('keeps the failure-report validation code %s as a typed Delivery code', async (errorCode) => {
    const error = await failWith({ title: 'Invalid', detail: 'The note is required.', errorCode }, 400);

    expect(error.code).toBe(errorCode);
    expect(error.status).toBe(400);
    expect(error.detail).toBe('The note is required.');
    expect(isDeliveryError(error)).toBe(true);
  });

  it('degrades an unrecognised backend code to Unknown with fixed public copy and no raw fields', async () => {
    const error = await failWith(
      { title: 'Raw backend title', detail: 'Raw detail', errorCode: 'FutureErrorCode', traceId: 'secret-trace' },
      422,
    );

    expect(error).toEqual({
      status: 422,
      code: DeliveryErrorCode.Unknown,
      title: publicErrorTitle,
      isNetworkError: false,
    } satisfies DeliveryError);
    expect(JSON.stringify(error)).not.toContain('Raw');
    expect(JSON.stringify(error)).not.toContain('secret-');
  });

  it('gives a 401 the typed SessionExpired code, whatever the body says', async () => {
    const error = await failWith({ title: 'Unauthorized', errorCode: 'DeliveryNotFound' }, 401);

    expect(error.code).toBe(DeliveryErrorCode.SessionExpired);
    expect(error.status).toBe(401);
    expect(error.isNetworkError).toBe(false);
  });

  it('gives a 403 the typed AccessDenied code', async () => {
    const error = await failWith(null, 403);

    expect(error.code).toBe(DeliveryErrorCode.AccessDenied);
    expect(error.status).toBe(403);
  });

  it('maps a network failure to a network error with the Unknown code', async () => {
    const response = firstValueFrom(http.get('/api/agent/test'));
    httpTesting.expectOne('/api/agent/test').error(new ProgressEvent('error'));

    await expect(response).rejects.toEqual({
      status: 0,
      code: DeliveryErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    } satisfies DeliveryError);
  });
});

describe('deliveryErrorInterceptor without the core-http interceptor', () => {
  it('passes through an error that is not a core-http transport error', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([deliveryErrorInterceptor])), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpClient);
    const httpTesting = TestBed.inject(HttpTestingController);
    const response = firstValueFrom(http.get('/test'));
    httpTesting.expectOne('/test').flush(null, { status: 404, statusText: 'Not Found' });

    const error = await response.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(isDeliveryError(error)).toBe(false);
  });
});
