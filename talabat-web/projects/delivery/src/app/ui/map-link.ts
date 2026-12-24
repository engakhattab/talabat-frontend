/**
 * Opens an address in Google Maps (specs/008 D26). It takes the street, building and city by name, so the floor, the
 * customer's name and their phone can't slip in.
 */
export function mapLink(place: { readonly building: string; readonly street: string; readonly city: string }): string {
  const query = new URLSearchParams({ api: '1', query: `${place.building}, ${place.street}, ${place.city}` });
  return `https://www.google.com/maps/search/?${query}`;
}
