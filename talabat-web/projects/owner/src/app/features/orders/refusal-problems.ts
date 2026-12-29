import { NOTE_MAX } from './note-max';

/** What the window says when something has to be put right, whether the app or the server noticed it. */
export const REFUSAL_PROBLEMS = {
  noReason: 'Choose a reason.',
  noNote: 'Write a short note about what happened.',
  longNote: `Keep the note to ${NOTE_MAX} characters.`,
  notAllowed: 'That reason can’t be used for this order. Choose another one.',
  failed: 'That didn’t go through. Try again.',
} as const;
