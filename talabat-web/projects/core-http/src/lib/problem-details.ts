/** ProblemDetails plus RFC 9457 root-level extension members, as the Talabat APIs send them. */
export interface TalabatProblemDetails {
  type?: string | null;
  title?: string | null;
  status?: number | null;
  detail?: string | null;
  instance?: string | null;
  errorCode?: string | null;
}
