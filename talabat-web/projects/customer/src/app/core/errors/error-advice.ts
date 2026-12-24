import { AppError } from './app-error';

/** The sentence under "We couldn’t …": what the person can do about it. */
export function adviceFor(error: AppError | null | undefined): string {
  return error?.isNetworkError ? 'Check your connection and try again.' : 'Please try again in a moment.';
}
