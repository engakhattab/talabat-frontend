import { AppError, AppErrorCode, isAppError } from '../../core/errors/app-error';

/** A resource wants an `Error`; this one keeps the fields of the `AppError`, so the page can still branch on them. */
export function toResourceError(error: unknown): Error {
  return isAppError(error) ? Object.assign(new Error(error.title), error) : new Error('Something went wrong');
}

/** The way back: what the failed resource knows, for the page to branch on. */
export function fromResourceError(error: Error | undefined): AppError | undefined {
  if (!error || isAppError(error)) return error;
  return { status: 0, code: AppErrorCode.Unknown, title: 'Something went wrong', isNetworkError: false };
}
