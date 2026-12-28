export * from './orders/orders-api.service';
import { OrdersApiService } from './orders/orders-api.service';
export * from './products/products-api.service';
import { ProductsApiService } from './products/products-api.service';
export * from './restaurants/restaurants-api.service';
import { RestaurantsApiService } from './restaurants/restaurants-api.service';
export const APIS = [OrdersApiService, ProductsApiService, RestaurantsApiService];
