import { OwnerError } from '../../core/errors/owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { REFUSAL_PROBLEMS } from './refusal-problems';

/** What to do about a refusal of the server. */
export function refusalProblem(error: OwnerError | null): string {
  switch (error?.code) {
    case OwnerErrorCode.ReasonCodeRequiredException:
      return REFUSAL_PROBLEMS.noReason;
    case OwnerErrorCode.ReasonCodeNotAllowedException:
      return REFUSAL_PROBLEMS.notAllowed;
    case OwnerErrorCode.ReasonNoteRequiredException:
      return REFUSAL_PROBLEMS.noNote;
    case OwnerErrorCode.ReasonNoteTooLongException:
      return REFUSAL_PROBLEMS.longNote;
    default:
      return REFUSAL_PROBLEMS.failed;
  }
}
