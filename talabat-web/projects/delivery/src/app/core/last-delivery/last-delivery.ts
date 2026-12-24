import { ActiveDeliveryResponse } from '@talabat/api-delivery';

/** Enough of a delivery to say later what became of it. Nothing about the customer. */
export type LastDelivery = Pick<ActiveDeliveryResponse, 'id' | 'orderId' | 'restaurantName' | 'status'>;
