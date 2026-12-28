import { OwnerErrorCode } from './owner-error-code';

/** A failed Owner API call, mapped by `ownerErrorInterceptor` to the app's typed code. */
export interface OwnerError {
  readonly status: number;
  readonly code: OwnerErrorCode;
  readonly title: string;
  readonly detail?: string;
  readonly isNetworkError: boolean;
}
