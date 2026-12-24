/** What the Work screen says above the list after something happened. */
export interface QueueNotice {
  readonly heading: string;
  readonly detail?: string;
  /** `delivered` is the dark strip with a full ring (board 67); the default is a plain message. */
  readonly kind?: 'delivered';
}
