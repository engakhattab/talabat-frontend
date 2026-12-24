/**
 * The name to greet somebody with: everything up to the first space, or the whole name when there is none. It is the
 * backend's rule (`User.GetFirstName`), so a customer reads the same first name here as an agent does.
 */
export function firstNameOf(fullName: string | null | undefined): string | null {
  const name = fullName?.trim() ?? '';
  return name.split(' ', 1)[0] || null;
}
