import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { HttpTransportError, isHttpTransportError } from './http-transport-error';
import { problemDetailsInterceptor } from './problem-details.interceptor';

/**
 * core-http is app-neutral (design D5): it turns a failed response into a transport error and carries the
 * backend `errorCode` as an untrusted string. Each app maps that string to its own typed codes.
 */
describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  async function failWith(body: Record<string, unknown> | null, status: number): Promise<HttpTransportError> {
    const response = firstValueFrom(http.get('/test'));
    httpTesting.expectOne('/test').flush(body, { status, statusText: 'Error' });
    return response.then(
      () => {
        throw new Error('expected the request to fail');
      },
      (error: unknown) => {
        if (!isHttpTransportError(error)) throw new Error('expected an HttpTransportError');
        return error;
      },
    );
  }

  it('carries the backend errorCode as an untrusted string, whatever its value', async () => {
    const body = { title: 'A newer backend error', detail: 'Backend detail', errorCode: 'FutureErrorCode' };

    const error = await failWith(body, 422);

    expect(error).toEqual({
      kind: 'http-transport',
      status: 422,
      errorCode: 'FutureErrorCode',
      title: 'A newer backend error',
      detail: 'Backend detail',
      isNetworkError: false,
      body,
    } satisfies HttpTransportError);
  });

  it.each([
    ['a number', 42],
    ['an object', { name: 'ProfileNotCreated' }],
    ['null', null],
    ['an empty string', ''],
  ])('drops an errorCode that is %s', async (_label, errorCode) => {
    const error = await failWith({ title: 'Error', errorCode }, 409);

    expect(error.errorCode).toBeUndefined();
  });

  it('drops a title or detail that is not a string', async () => {
    const error = await failWith({ title: { text: 'x' }, detail: 7, errorCode: 'Something' }, 400);

    expect(error.title).toBeUndefined();
    expect(error.detail).toBeUndefined();
    expect(error.errorCode).toBe('Something');
  });

  it('uses empty fields when the response has no Problem Details body', async () => {
    const error = await failWith(null, 500);

    expect(error).toEqual({
      kind: 'http-transport',
      status: 500,
      errorCode: undefined,
      title: undefined,
      detail: undefined,
      isNetworkError: false,
      body: null,
    } satisfies HttpTransportError);
  });

  it('keeps a non-Problem-Details body for the app to inspect (for example a typed 422)', async () => {
    const body = { unavailableItems: [{ productId: 12, productName: 'Shawarma', reason: 'Out of stock' }] };

    const error = await failWith(body, 422);

    expect(error.body).toEqual(body);
    expect(error.errorCode).toBeUndefined();
  });

  it('maps a status 0 failure to a network transport error', async () => {
    const response = firstValueFrom(http.get('/test'));

    httpTesting.expectOne('/test').error(new ProgressEvent('error'));

    await expect(response).rejects.toEqual({
      kind: 'http-transport',
      status: 0,
      errorCode: undefined,
      title: undefined,
      detail: undefined,
      isNetworkError: true,
      body: undefined,
    } satisfies HttpTransportError);
  });

  it('isHttpTransportError rejects look-alike objects', () => {
    expect(isHttpTransportError({ status: 500, isNetworkError: false })).toBe(false);
    expect(isHttpTransportError(null)).toBe(false);
    expect(isHttpTransportError(new Error('boom'))).toBe(false);
  });
});
