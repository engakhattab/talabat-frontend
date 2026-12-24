import { FailDeliveryBody } from '@talabat/api-delivery';

import { FailureReportOutcome } from './failure-report-outcome';

export interface FailureReportDialogData {
  readonly orderId: number;
  /** Who sees the reason. */
  readonly customer: string;
  /** Sends the report; the dialog stays open, with the agent's text, unless the outcome closes it. */
  readonly submit: (body: FailDeliveryBody) => Promise<FailureReportOutcome>;
}
