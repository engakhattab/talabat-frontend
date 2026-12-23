export interface MainLink {
  readonly label: string;
  readonly path: string;
  /** The tab's icon: a 24 × 24 path, stroked. */
  readonly icon: string;
}

/** The Customer's three places (design D6). A guest sees them too: Orders and You start sign-in through `authGuard`. */
export const MAIN_LINKS: readonly MainLink[] = [
  { label: 'Market', path: '/restaurants', icon: 'M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z' },
  { label: 'Orders', path: '/orders', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  {
    label: 'You',
    path: '/profile',
    icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
  },
];
