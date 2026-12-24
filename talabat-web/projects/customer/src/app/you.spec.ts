import { Subject, of, throwError } from 'rxjs';

import { ProfileResponse } from '@talabat/api-customer';

import { AppErrorCode } from './core/errors/app-error';
import { AppOptions, ProfileServer, TrayServer, failure, lostAnswer, mona, openApp, plate } from './testing/customer-app';

/**
 * "You": the name, the phone, the addresses and the way out (specs/008, test 45, and issue #71). The routes, the shell, the
 * pages and the stores are real; only the generated services, the width of the window and the auth store are doubles.
 */
const withPhone: ProfileResponse = { ...mona, phoneNumber: '+20 100 555 0142' };
const noAddress = (): ProfileServer => new ProfileServer({ ...withPhone, addresses: [] });

type App = Awaited<ReturnType<typeof openApp>>;

const openYou = (options: AppOptions = {}): Promise<App> =>
  openApp('/profile', { signedIn: true, customer: new ProfileServer(withPhone), ...options });

const cards = (app: App): HTMLElement[] =>
  Array.from(app.host.querySelectorAll<HTMLElement>('ul[aria-label="Your addresses"] > li'));
const doors = (app: App): string[] => cards(app).map((card) => app.text(card));
/** The field with this label, on the page or in a sheet. */
const field = (label: string): HTMLInputElement => {
  const words = (element: Element): string => (element.textContent ?? '').trim();
  const found = Array.from(document.querySelectorAll('label')).find((l) => words(l).startsWith(label))?.querySelector('input');
  if (!found) throw new Error(`no field "${label}"`);
  return found;
};
const said = (app: App): string => Array.from(app.host.querySelectorAll('main [role="status"]')).map((e) => app.text(e)).join(' ');
const deliveredTo = (app: App): unknown[] =>
  app.checkout.mock.calls.map((call: unknown[]) => (call[0] as { checkoutRequest: { deliveryAddressId: number } }).checkoutRequest);

const DEFAULT_26_JULY = 'Remove 14, 26 July Street';
const BRAZIL = '7, Brazil Street';

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('45: the name and the phone', () => {
  it('shows both, and "Sign out"', async () => {
    const app = await openYou();

    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Abdel Rahman');
    expect(app.text()).toContain('+20 100 555 0142');
    expect(app.button('Sign out')).toBeDefined();
  });

  it('says so when there is no phone number', async () => {
    const app = await openYou({ customer: new ProfileServer(mona) });
    expect(app.text()).toContain('No phone number yet');
  });

  it('starts the form with what is saved, and with the focus in it', async () => {
    const app = await openYou();
    await app.press('Edit');

    expect(field('Name').value).toBe('Mona Abdel Rahman');
    expect(field('Age').value).toBe('30');
    expect(field('Phone (optional)').value).toBe('+20 100 555 0142');
    expect(document.activeElement).toBe(field('Name'));
  });

  it('changes nothing after "Cancel"', async () => {
    const app = await openYou();
    await app.press('Edit');
    await app.write('Name', 'Somebody Else');
    await app.press('Cancel');

    expect(app.customer.updateProfile).not.toHaveBeenCalled();
    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Abdel Rahman');
    expect(document.activeElement).toBe(app.button('Edit'));
    await app.press('Edit');
    expect(field('Name').value).toBe('Mona Abdel Rahman');
  });

  it('saves a new name and phone with the age it has, and shows what the server answered', async () => {
    const app = await openYou();
    app.customer.updateProfile.mockReturnValueOnce(of({ ...withPhone, fullName: 'Mona Adel', phoneNumber: '+20 111 000 0000' }));
    await app.press('Edit');
    await app.write('Name', '  Mona Adel ');
    await app.write('Phone', ' 0111 000 0000 ');
    await app.press('Save');

    expect(app.customer.updateProfile.mock.calls).toEqual([
      [{ updateProfileRequest: { fullName: 'Mona Adel', age: 30, phoneNumber: '0111 000 0000' } }],
    ]);
    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Adel');
    expect(app.text()).toContain('+20 111 000 0000');
    expect(said(app)).toContain('Saved');
  });

  it('takes the phone away when the field is empty', async () => {
    const app = await openYou();
    await app.press('Edit');
    await app.write('Phone', '  ');
    await app.press('Save');

    expect(app.customer.updateProfile).toHaveBeenCalledWith({
      updateProfileRequest: { fullName: 'Mona Abdel Rahman', age: 30, phoneNumber: null },
    });
  });

  it.each([
    ['Name', '', 'Please write your name.'],
    ['Name', '   ', 'Please write your name.'],
    ['Name', 'x'.repeat(201), 'That is too long.'],
    ['Age', '', 'Please write your age.'],
    ['Age', '0', 'Please write your age in whole years.'],
    ['Age', '-4', 'Please write your age in whole years.'],
    ['Age', '20.5', 'Please write your age in whole years.'],
    ['Phone', '1'.repeat(51), 'That is too long.'],
  ])('does not send %s "%s", and says why at the field', async (label, value, words) => {
    const app = await openYou();
    await app.press('Edit');
    await app.write(label, value);
    await app.press('Save');

    expect(app.customer.updateProfile).not.toHaveBeenCalled();
    const input = field(label);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(app.text(document.getElementById(input.getAttribute('aria-describedby') ?? ''))).toBe(words);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe(value);
  });

  it.each([
    ['a refusal', failure(400, AppErrorCode.InvalidCustomerProfile), 'Please check your name, age and phone number.'],
    ['a lost connection', lostAnswer, 'Check your connection and try again.'],
    ['a broken server', failure(500, AppErrorCode.Unknown), 'Please try again in a moment.'],
  ])('keeps what was typed after %s, without the server’s own words', async (_case, error, advice) => {
    const app = await openYou();
    await app.press('Edit');
    await app.write('Name', 'Mona Adel');
    app.customer.updateProfile.mockReturnValueOnce(throwError(() => ({ ...error, detail: 'SQL exploded' })));
    await app.press('Save');

    const alert = app.text(app.host.querySelector('main form [role="alert"]'));
    expect(alert).toContain('We couldn’t save that');
    expect(alert).toContain(advice);
    expect(app.text()).not.toContain('SQL');
    expect(field('Name').value).toBe('Mona Adel');

    await app.press('Save');
    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Adel');
  });

  it('sends one request for two quick taps', async () => {
    const app = await openYou();
    const answer = new Subject<ProfileResponse>();
    app.customer.updateProfile.mockReturnValueOnce(answer);
    await app.press('Edit');
    app.host.querySelector('main form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    app.host.querySelector('main form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await app.settle();

    expect(app.customer.updateProfile).toHaveBeenCalledTimes(1);
  });
});

describe('45: answers that get lost or come late', () => {
  it('shows the new name when only the answer about it got lost', async () => {
    const app = await openYou();
    app.customer.updateProfile.mockImplementationOnce(({ updateProfileRequest }) => {
      app.server.profile = { ...app.server.profile, ...updateProfileRequest };
      return throwError(() => lostAnswer);
    });
    await app.press('Edit');
    await app.write('Name', 'Mona Adel');
    await app.press('Save');

    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Adel');
    expect(app.text()).not.toContain('We couldn’t');
  });

  it('does not bring the old name back when an older read comes after the new one was saved', async () => {
    const app = await openYou();
    const slowRead = new Subject<ProfileResponse>();
    app.customer.getProfile.mockReturnValueOnce(slowRead);
    await app.press(`Remove ${BRAZIL}`);
    await app.until(() => app.sheet());
    await app.press('Remove it');
    const old = app.server.profile;
    await app.press('Edit');
    await app.write('Name', 'Mona Adel');
    await app.press('Save');
    slowRead.next(old);
    slowRead.complete();
    await app.settle();

    expect(app.text(app.host.querySelector('h1'))).toBe('Mona Adel');
    expect(doors(app)).toHaveLength(1);
  });
});

describe('45: the addresses', () => {
  it('shows building, street, floor and city, marks the default, and has no names such as Home or Work', async () => {
    const app = await openYou();

    expect(doors(app)).toHaveLength(2);
    expect(doors(app)[0]).toContain('7, Brazil Street');
    expect(doors(app)[0]).toContain('Floor 5, Cairo');
    expect(doors(app)[0]).not.toMatch(/Default\b/);
    expect(doors(app)[1]).toContain('14, 26 July Street');
    expect(doors(app)[1]).toContain('Floor 3, Cairo');
    expect(doors(app)[1]).toContain('Default');
    expect(app.text()).not.toMatch(/\b(Home|Work|Label)\b/);
  });

  it('leaves the floor out when there is none', async () => {
    const [first] = mona.addresses;
    const app = await openYou({ customer: new ProfileServer({ ...mona, addresses: first ? [{ ...first, floor: null }] : [] }) });
    expect(doors(app)[0]).toContain('7, Brazil Street');
    expect(doors(app)[0]).not.toContain('Floor');
  });

  it('makes another one the default, and shows what the server answered', async () => {
    const app = await openYou();
    await app.press(`Make it the default ${BRAZIL}`);

    expect(app.addresses.setDefaultAddress.mock.calls).toEqual([[{ addressId: 1 }]]);
    expect(doors(app)[0]).toMatch(/Default\b/);
    expect(app.button(`Make it the default ${BRAZIL}`)).toBeUndefined();
    expect(app.button('Make it the default 14, 26 July Street')).toBeDefined();
    expect(said(app)).toContain('7, Brazil Street is your default now.');
    expect(document.activeElement).toBe(cards(app)[0]);
  });

  it('shows the truth when the answer about the default got lost', async () => {
    const app = await openYou();
    app.addresses.setDefaultAddress.mockImplementationOnce(() => {
      const addresses = app.server.profile.addresses.map((address) => ({ ...address, isDefault: address.id === 1 }));
      app.server.profile = { ...app.server.profile, addresses };
      return throwError(() => lostAnswer);
    });
    await app.press(`Make it the default ${BRAZIL}`);

    expect(doors(app)[0]).toMatch(/Default\b/);
    expect(app.host.querySelector('main [role="alert"]')?.textContent?.trim()).toBeFalsy();
  });

  it('says what went wrong with an address, without the server’s own words', async () => {
    const app = await openYou();
    app.addresses.setDefaultAddress.mockReturnValueOnce(throwError(() => ({ ...lostAnswer, detail: 'ECONNREFUSED 7225' })));
    app.customer.getProfile.mockReturnValueOnce(throwError(() => lostAnswer));
    await app.press(`Make it the default ${BRAZIL}`);

    const alert = app.text(app.host.querySelector('main [role="alert"]'));
    expect(alert).toContain('We couldn’t change your default');
    expect(alert).toContain('Check your connection and try again.');
    expect(app.text()).not.toContain('ECONNREFUSED');
  });

  it('adds one without making it the default, and leaves the tray’s address alone', async () => {
    const app = await openYou({ tray: new TrayServer().holds(7, plate.id, 2) });
    await app.press('Add an address');
    await app.until(() => app.sheet());
    expect(app.text(app.sheet())).not.toContain('deliver here');
    expect(app.text(app.sheet())).not.toContain('Phone');
    await app.write('Street', ' Tahrir Street ');
    await app.write('Building', '9');
    await app.write('City', 'Giza');
    await app.press('Save address');
    await app.until(() => !app.sheet());

    expect(app.addresses.addAddress.mock.calls).toEqual([
      [{ addAddressRequest: { street: 'Tahrir Street', buildingNumber: '9', floor: null, city: 'Giza', makeDefault: false } }],
    ]);
    expect(doors(app)[2]).toContain('9, Tahrir Street');
    expect(said(app)).toContain('9, Tahrir Street is saved.');

    await app.goTo('/cart');
    await app.press('Send to the kitchen EGP 465');
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 2 }]);
  });

  it('makes the first one the default, because the server does not', async () => {
    const app = await openYou({ customer: noAddress() });
    expect(app.text()).toContain('No address yet');
    await app.press('Add an address');
    await app.until(() => app.sheet());
    await app.write('Street', '26 July Street');
    await app.write('Building', '14');
    await app.write('City', 'Cairo');
    await app.press('Save address');
    await app.until(() => !app.sheet());

    expect(app.server.profile.addresses).toEqual([
      { id: 90, street: '26 July Street', buildingNumber: '14', floor: null, city: 'Cairo', isDefault: true },
    ]);
    expect(doors(app)[0]).toContain('Default');
  });

  it('never saves a door twice after a lost answer, and does not call a saved door a failure', async () => {
    const customer = noAddress();
    const app = await openYou({ customer });
    await app.press('Add an address');
    await app.until(() => app.sheet());
    await app.write('Street', '26 July Street');
    await app.write('Building', '14');
    await app.write('City', 'Cairo');
    app.addresses.addAddress.mockImplementationOnce(({ addAddressRequest }) => {
      customer.save(addAddressRequest);
      return throwError(() => lostAnswer);
    });
    await app.press('Save address');
    await app.until(() => !app.sheet());

    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);
    expect(doors(app)).toHaveLength(1);
  });

  it('sends one address for two quick taps', async () => {
    const app = await openYou();
    await app.press('Add an address');
    await app.until(() => app.sheet());
    await app.write('Street', 'Tahrir Street');
    await app.write('Building', '9');
    await app.write('City', 'Giza');
    app.addresses.addAddress.mockReturnValueOnce(new Subject());
    app.sheet()?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    app.sheet()?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await app.settle();

    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);
  });

  it('says what is missing only after a field was left or the button was pressed', async () => {
    const app = await openYou();
    await app.press('Add an address');
    await app.until(() => app.sheet());
    expect(app.sheet()?.querySelector('[aria-invalid="true"]')).toBeNull();

    field('Street').dispatchEvent(new Event('blur'));
    await app.settle();
    expect(app.text(app.sheet())).toContain('Please write the street.');
    expect(app.text(app.sheet())).not.toContain('Please write the building.');

    await app.press('Save address');
    expect(app.text(app.sheet())).toContain('Please write the building.');
    expect(app.text(app.sheet())).toContain('Please write the city.');
    expect(app.addresses.addAddress).not.toHaveBeenCalled();
  });

  it('keeps the form and the words when saving failed', async () => {
    const app = await openYou();
    await app.press('Add an address');
    await app.until(() => app.sheet());
    await app.write('Street', 'Tahrir Street');
    await app.write('Building', '9');
    await app.write('City', 'Giza');
    app.addresses.addAddress.mockReturnValueOnce(throwError(() => failure(400, AppErrorCode.Unknown)));
    await app.press('Save address');

    expect(app.text(app.sheet())).toContain('We couldn’t save your address');
    expect(field('Street').value).toBe('Tahrir Street');
    await app.press('Cancel');
    await app.until(() => !app.sheet());
    expect(doors(app)).toHaveLength(2);
  });

  it('removes one only after "Remove it"', async () => {
    const app = await openYou();
    await app.press(`Remove ${BRAZIL}`);
    await app.until(() => app.sheet());
    expect(app.text(app.sheet())).toContain('7, Brazil Street');
    await app.press('Keep it');
    await app.until(() => !app.sheet());
    expect(app.addresses.removeAddress).not.toHaveBeenCalled();

    await app.press(`Remove ${BRAZIL}`);
    await app.until(() => app.sheet());
    await app.press('Remove it');
    await app.until(() => !app.sheet());
    expect(app.addresses.removeAddress.mock.calls).toEqual([[{ addressId: 1 }]]);
    expect(doors(app)).toHaveLength(1);
    expect(said(app)).toContain('7, Brazil Street is gone.');
    expect(app.text(document.activeElement)).toBe('Your addresses');
  });

  const remove = async (app: App, name: string): Promise<void> => {
    await app.press(name);
    await app.until(() => app.sheet());
    await app.press('Remove it');
    await app.until(() => !app.sheet());
  };

  it('asks for a new default when the default is gone, because the server names none', async () => {
    const app = await openYou();
    await remove(app, DEFAULT_26_JULY);

    expect(doors(app)).toHaveLength(1);
    expect(doors(app)[0]).not.toMatch(/Default\b/);
    expect(app.text()).toContain('You have no default now.');
    expect(app.button(`Make it the default ${BRAZIL}`)).toBeDefined();
  });

  it('shows the empty state after the last one, and the tray asks for a door again', async () => {
    const app = await openYou({
      customer: new ProfileServer({ ...withPhone, addresses: mona.addresses.slice(1) }),
      tray: new TrayServer().holds(7, plate.id, 2),
    });
    await remove(app, DEFAULT_26_JULY);
    expect(app.text()).toContain('No address yet');

    await app.goTo('/cart');
    expect(app.button('Add your address')).toBeDefined();
  });

  it('takes the address of this order off the tray too when it is removed', async () => {
    const app = await openApp('/cart', {
      signedIn: true,
      tray: new TrayServer().holds(7, plate.id, 2),
      customer: new ProfileServer(withPhone),
    });
    await app.press('Change the address');
    await app.until(() => app.sheet());
    Array.from(app.sheet()?.querySelectorAll('label') ?? []).find((label) => app.text(label).includes('Brazil'))?.querySelector('input')?.click();
    await app.press('Deliver here');
    await app.until(() => !app.sheet());

    await app.goTo('/profile');
    await remove(app, `Remove ${BRAZIL}`);
    await app.goTo('/cart');
    await app.press('Send to the kitchen EGP 465');
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 2 }]);
  });

  it('does not call a removal a failure when only reading the profile again failed', async () => {
    const app = await openYou();
    app.customer.getProfile.mockReturnValue(throwError(() => lostAnswer));
    await remove(app, `Remove ${BRAZIL}`);

    expect(doors(app)).toHaveLength(1);
    expect(app.text()).not.toContain('We couldn’t');
  });

  it.each([
    ['its answer got lost', lostAnswer],
    ['another device was faster', failure(404, AppErrorCode.AddressNotFound)],
  ])('is happy when the address is gone although %s', async (_case, error) => {
    const app = await openYou();
    app.addresses.removeAddress.mockImplementationOnce(() => {
      app.server.profile = { ...withPhone, addresses: withPhone.addresses.filter(({ id }) => id !== 1) };
      return throwError(() => error);
    });
    await remove(app, `Remove ${BRAZIL}`);

    expect(doors(app)).toHaveLength(1);
    expect(app.text()).not.toContain('We couldn’t');
  });

  it('keeps an address the server would not remove, and says so', async () => {
    const app = await openYou();
    app.addresses.removeAddress.mockReturnValueOnce(throwError(() => failure(500, AppErrorCode.Unknown)));
    await remove(app, `Remove ${BRAZIL}`);

    expect(doors(app)).toHaveLength(2);
    expect(app.text(app.host.querySelector('main [role="alert"]'))).toContain('We couldn’t remove that address');
  });
});

describe('the way out', () => {
  it.each([320, 390, 768, 1024, 1280])('is in "You" at %ipx, and nowhere else', async (width) => {
    const app = await openYou({ width });
    expect(app.button('Sign out')?.closest('main')).toBeTruthy();
    expect(app.host.querySelector('header')?.textContent).not.toContain('Sign out');
    await app.press('Sign out');
    expect(app.askedToSignOut).toHaveBeenCalledTimes(1);

    for (const path of ['/restaurants', '/orders', '/cart']) {
      await app.goTo(path);
      expect(app.button('Sign out')).toBeUndefined();
    }
  });

  it('leads to the market when the sign-in service cannot be reached', async () => {
    const app = await openYou();
    app.askedToSignOut.mockImplementationOnce(async () => {
      await app.signOut();
      throw new Error('no redirect');
    });
    await app.press('Sign out');
    await app.until(() => app.url() === '/restaurants');
    expect(app.text()).not.toContain('Mona');
  });

  it('shows nothing of the customer once the session is over, and a way back in', async () => {
    const app = await openYou();
    await app.signOut();

    expect(app.text()).not.toContain('Mona');
    expect(app.text()).not.toContain('26 July');
    expect(app.text(app.host.querySelector('main'))).toContain('You’re signed out');
    app.host.querySelector<HTMLButtonElement>('main tal-button button')?.click();
    expect(app.signIn).toHaveBeenCalledWith('/profile');
  });

  it.each(['Add an address', DEFAULT_26_JULY])('closes "%s" when the session is over', async (name) => {
    const app = await openYou();
    await app.press(name);
    await app.until(() => app.sheet());
    await app.signOut();

    expect(app.sheet()).toBeNull();
    expect(app.text(document.body)).not.toContain('26 July');
  });

  it.each(['/onboarding', '/profile-unavailable'])('is also clear on %s when the session is over', async (path) => {
    const error = path === '/onboarding' ? failure(404, AppErrorCode.ProfileNotCreated) : lostAnswer;
    const app = await openApp(path, { signedIn: true, profile: throwError(() => error) });
    await app.signOut();

    expect(app.text(app.host.querySelector('main'))).toContain('You’re signed out');
    app.host.querySelector<HTMLButtonElement>('main tal-button button')?.click();
    expect(app.signIn).toHaveBeenCalledWith(path);
  });

  it('never fills the form of another customer with the words of the one before', async () => {
    const app = await openYou();
    await app.press(`Make it the default ${BRAZIL}`);
    await app.press('Edit');
    const late = new Subject<ProfileResponse>();
    app.customer.updateProfile.mockReturnValueOnce(late);
    await app.press('Save');
    app.server.profile = { id: 13, fullName: 'Omar Said', age: 41, phoneNumber: null, addresses: [] };
    await app.signInAs('customer-2');
    expect(app.host.querySelector('main form')).toBeNull();
    late.error(lostAnswer);
    await app.settle();

    expect(said(app)).toBe('');
    await app.press('Edit');
    expect(field('Name').value).toBe('Omar Said');
    expect(app.text()).not.toContain('We couldn’t');
  });

  it('shows another customer nothing of the one before, not even an answer that comes late', async () => {
    const app = await openYou();
    const late = new Subject<ProfileResponse>();
    app.customer.updateProfile.mockReturnValueOnce(late);
    await app.press('Edit');
    await app.write('Name', 'Mona Late');
    await app.press('Save');

    app.server.profile = { id: 13, fullName: 'Omar Said', age: 41, phoneNumber: null, addresses: [] };
    await app.signInAs('customer-2');
    late.next({ ...withPhone, fullName: 'Mona Late' });
    late.complete();
    await app.settle();

    expect(app.text()).toContain('Omar Said');
    expect(app.text()).not.toContain('Mona');
    expect(app.text()).not.toContain('26 July');
  });
});

describe('46: onboarding is only for an account without a profile', () => {
  const missing = failure(404, AppErrorCode.ProfileNotCreated);
  /** An account that Identity knows and the Customer API doesn't, until it creates the profile. */
  const newcomer = (): ProfileServer => {
    const server = new ProfileServer({ ...mona, addresses: [] });
    let exists = false;
    server.api.getProfile.mockImplementation(() => (exists ? of(server.profile) : throwError(() => missing)));
    server.api.createProfile.mockImplementation(() => {
      exists = true;
      return of(server.profile);
    });
    return server;
  };
  const fill = async (app: App): Promise<void> => {
    await app.write('Name', ' Mona Adel ');
    await app.write('Age', '30');
    await app.write('Phone', '');
  };

  it('asks for name, age and phone, and leads back with the tray', async () => {
    const app = await openApp('/cart', { signedIn: true, customer: newcomer(), tray: new TrayServer().holds(7, plate.id, 2) });
    expect(app.url()).toBe('/onboarding?returnUrl=%2Fcart');
    expect(app.text(app.host.querySelector('h1'))).toBe('What should we call you?');
    await fill(app);
    await app.press('Save and go on');

    expect(app.customer.createProfile.mock.calls).toEqual([
      [{ createProfileRequest: { fullName: 'Mona Adel', age: 30, phoneNumber: null } }],
    ]);
    await app.until(() => app.url() === '/cart');
    expect(app.text()).toContain('Mixed Grill Plate');
  });

  it('lets the new customer order at once: the access from before the profile is renewed first', async () => {
    const customer = newcomer();
    const tray = new TrayServer().holds(7, plate.id, 2);
    let mayOrder = false;
    tray.api.getCart.mockImplementation(() =>
      mayOrder ? of(tray.cart()) : throwError(() => failure(403, AppErrorCode.Unknown, 'Forbidden')),
    );
    const app = await openApp('/onboarding?returnUrl=%2Fcart', { signedIn: true, customer, tray });
    app.renew.mockImplementation(async () => (mayOrder = true));
    await fill(app);
    await app.press('Save and go on');

    await app.until(() => app.url() === '/cart');
    expect(app.renew).toHaveBeenCalledTimes(1);
    expect(app.text()).toContain('Mixed Grill Plate');
    expect(app.signIn).not.toHaveBeenCalled();
  });

  it('goes through the sign-in page when the access can’t be renewed quietly', async () => {
    const app = await openApp('/onboarding?returnUrl=%2Fcart', { signedIn: true, customer: newcomer() });
    app.renew.mockResolvedValue(false);
    await fill(app);
    await app.press('Save and go on');

    await app.until(() => app.signIn.mock.calls.length > 0);
    expect(app.signIn).toHaveBeenCalledExactlyOnceWith('/cart');
  });

  it('is closed for a customer with a profile', async () => {
    const app = await openApp('/onboarding', { signedIn: true });
    expect(app.url()).toBe('/restaurants');
  });

  it.each(['/welcome', '/register', '/login'])('has no page at %s: a welcome screen doesn’t exist', async (path) => {
    const app = await openApp(path);
    expect(app.text(app.host.querySelector('main h1'))).toBe('This page isn’t here');
    expect(app.host.querySelector('main a')?.getAttribute('href')).toBe('/restaurants');
    expect(app.text(app.host.querySelector('main a'))).toBe('See who’s open');
  });

  it('starts a guest in the market', async () => {
    const app = await openApp('/');
    expect(app.url()).toBe('/restaurants');
  });

  it('keeps what was typed after a failure', async () => {
    const customer = newcomer();
    const app = await openApp('/onboarding', { signedIn: true, customer });
    await fill(app);
    customer.api.createProfile.mockReturnValueOnce(throwError(() => failure(500, AppErrorCode.Unknown)));
    await app.press('Save and go on');

    expect(app.text(app.host.querySelector('main form [role="alert"]'))).toContain('We couldn’t save that');
    expect(field('Name').value.trim()).toBe('Mona Adel');
    await app.press('Save and go on');
    await app.until(() => app.url() === '/restaurants');
  });

  it.each([
    ['the answer got lost', lostAnswer],
    ['another tab was faster', failure(409, AppErrorCode.ProfileAlreadyExists)],
  ])('goes on when the profile is there although %s', async (_case, error) => {
    const customer = newcomer();
    const app = await openApp('/onboarding', { signedIn: true, customer });
    await fill(app);
    customer.api.createProfile.mockImplementationOnce(() => {
      customer.api.getProfile.mockImplementation(() => of(customer.profile));
      return throwError(() => error);
    });
    await app.press('Save and go on');

    await app.until(() => app.url() === '/restaurants');
    expect(customer.api.createProfile).toHaveBeenCalledTimes(1);
  });

  it('only reads again, and does not create again, when the profile was made but could not be read', async () => {
    const customer = newcomer();
    const app = await openApp('/onboarding', { signedIn: true, customer });
    await fill(app);
    customer.api.getProfile.mockImplementation(() => throwError(() => lostAnswer));
    await app.press('Save and go on');
    expect(app.text(app.host.querySelector('main'))).toContain('Saved, but we couldn’t open your account');

    customer.api.getProfile.mockImplementation(() => of(customer.profile));
    await app.press('Try again');
    await app.until(() => app.url() === '/restaurants');
    expect(customer.api.createProfile).toHaveBeenCalledTimes(1);
  });

  it('has a way out, because "You" is closed without a profile', async () => {
    const app = await openApp('/onboarding', { signedIn: true, customer: newcomer() });
    await app.press('Sign out');
    expect(app.askedToSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('when the profile cannot be read', () => {
  it('says so, tries again, and then goes where the customer wanted to go', async () => {
    const customer = new ProfileServer(withPhone);
    customer.api.getProfile.mockImplementation(() => throwError(() => lostAnswer));
    const app = await openYou({ customer });
    expect(app.url()).toBe('/profile-unavailable?returnUrl=%2Fprofile');
    expect(app.text(app.host.querySelector('h1'))).toBe('We couldn’t open your account');
    expect(app.button('Sign out')).toBeDefined();

    await app.press('Try again');
    expect(app.text(app.host.querySelector('main [role="alert"]'))).toContain('Still nothing.');

    customer.api.getProfile.mockImplementation(() => of(customer.profile));
    await app.press('Try again');
    await app.until(() => app.url() === '/profile');
    expect(app.text()).toContain('Mona Abdel Rahman');
  });

  it('sends an account without a profile to onboarding', async () => {
    const customer = new ProfileServer(withPhone);
    customer.api.getProfile.mockImplementation(() => throwError(() => lostAnswer));
    const app = await openYou({ customer });
    customer.api.getProfile.mockImplementation(() => throwError(() => failure(404, AppErrorCode.ProfileNotCreated)));
    await app.press('Try again');
    await app.until(() => app.url() === '/onboarding?returnUrl=%2Fprofile');
  });
});
