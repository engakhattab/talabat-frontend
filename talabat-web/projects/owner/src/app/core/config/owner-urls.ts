import { InjectionToken } from '@angular/core';
import { AppUrls } from '@talabat/core-config';

import { OWNER_URL_KEYS } from './owner-url-keys';

/** The Owner's own addresses, read from runtime config by `provideOwnerConfig`. */
export const OWNER_URLS = new InjectionToken<AppUrls<(typeof OWNER_URL_KEYS)[number]>>('OWNER_URLS');
