import { Door } from './delivery-address.store';

/** "14, 26 July Street", as on a doorbell. */
export function doorOf({ buildingNumber, street }: Pick<Door, 'buildingNumber' | 'street'>): string {
  return `${buildingNumber}, ${street}`;
}

/** "Floor 3, Cairo", or only the city. */
export function placeOf({ floor, city }: Pick<Door, 'floor' | 'city'>): string {
  return floor ? `Floor ${floor}, ${city}` : city;
}
