/**
 * One readable line for an address snapshot the API returns ("street, Building n, Floor f, city"); a missing floor is
 * left out. It lives in the app's `ui` because the active delivery (T6) and the history (T7) both show a drop-off
 * address, and features never import each other. Display only.
 */
export function addressLine(street: string, building: string, floor: string | null, city: string): string {
  return [street, `Building ${building}`, floor ? `Floor ${floor}` : null, city]
    .filter((part): part is string => part !== null)
    .join(', ');
}
