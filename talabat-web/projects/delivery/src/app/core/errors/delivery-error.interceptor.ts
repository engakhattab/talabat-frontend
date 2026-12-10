import { HttpInterceptorFn } from '@angular/common/http';

export const publicErrorTitle = 'Something went wrong';

export const deliveryErrorInterceptor: HttpInterceptorFn = (req, next) => next(req);
