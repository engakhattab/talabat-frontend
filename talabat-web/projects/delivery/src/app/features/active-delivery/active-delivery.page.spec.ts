import { Dialog } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ActiveDeliveryResponse,
  AgentStatusApiService,
  DeliveriesApiService,
  DeliveryAgentStatusResponse,
  DeliveryIdResponse,
  FailDeliveryRequestParams,
  PendingDeliveryResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

type Answer = ActiveDeliveryResponse | DeliveryError;
type Command = ReturnType<typeof vi.fn<(params: { deliveryId: number }) => Observable<DeliveryIdResponse>>>;

/**
 * The active delivery screen through the real routes (design D7, D8, D15, D16, D17, action matrix; seam 1; test
 * catalogue T6 #46–#61). The generated clients return what the Delivery API would, already mapped to the app's typed
 * `DeliveryError`; the auth store is a double for a signed-in agent. Dialogs are the real CDK dialogs.
 */
describe('Active delivery screen', () => {
  let router: Router;
  let harness: RouterTestingHarness;
  let statusApi: {
    getCurrentDeliveryAgentStatus: ReturnType<typeof vi.fn<() => Observable<DeliveryAgentStatusResponse>>>;
    goOnline: ReturnType<typeof vi.fn<() => Observable<void>>>;
    goOffline: ReturnType<typeof vi.fn<() => Observable<void>>>;
  };
  let deliveriesApi: {
    getActiveDelivery: ReturnType<typeof vi.fn<() => Observable<ActiveDeliveryResponse>>>;
    getPendingDeliveries: ReturnType<typeof vi.fn<() => Observable<PendingDeliveryResponse[]>>>;
    assignDelivery: Command;
    arrivedAtRestaurant: Command;
    pickUpOrder: Command;
    outForDelivery: Command;
    deliverOrder: Command;
    releaseDelivery: Command;
    failDelivery: ReturnType<typeof vi.fn<(params: FailDeliveryRequestParams) => Observable<DeliveryIdResponse>>>;
  };

  function failure(code: DeliveryErrorCode, status: number, isNetworkError = false): DeliveryError {
    return { status, code, title: 'Refused', isNetworkError };
  }

  const noActive = (): DeliveryError => failure(DeliveryErrorCode.DeliveryNotFound, 404);

  /** Each element answers one active-delivery read, in order; the last one answers every read after it. */
  function activeReads(...answers: Answer[]): () => Observable<ActiveDeliveryResponse> {
    let call = 0;
    return () => {
      const answer = answers[Math.min(call, answers.length - 1)];
      call += 1;
      if (answer === undefined) throw new Error('activeReads needs at least one answer');
      return 'code' in answer ? throwError(() => answer) : of(answer);
    };
  }

  async function open(active: () => Observable<ActiveDeliveryResponse>): Promise<void> {
    const ok = ({ deliveryId }: { deliveryId: number }): Observable<DeliveryIdResponse> => of({ id: deliveryId });
    statusApi = {
      getCurrentDeliveryAgentStatus: vi.fn(() => of<DeliveryAgentStatusResponse>({ status: 'Available' })),
      goOnline: vi.fn(() => of(undefined)),
      goOffline: vi.fn(() => of(undefined)),
    };
    deliveriesApi = {
      getActiveDelivery: vi.fn(active),
      getPendingDeliveries: vi.fn(() => of([])),
      assignDelivery: vi.fn(ok),
      arrivedAtRestaurant: vi.fn(ok),
      pickUpOrder: vi.fn(ok),
      outForDelivery: vi.fn(ok),
      deliverOrder: vi.fn(ok),
      releaseDelivery: vi.fn(ok),
      failDelivery: vi.fn(({ deliveryId }: FailDeliveryRequestParams) => of({ id: deliveryId })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthStore,
          useValue: {
            initialized: signal(true).asReadonly(),
            isAuthenticated: signal(true).asReadonly(),
            busy: signal(false).asReadonly(),
            user: signal({ subject: 'agent-1', displayName: 'Test Agent', roles: ['DeliveryAgent'] }).asReadonly(),
            error: signal(null).asReadonly(),
            initialize: vi.fn().mockResolvedValue(undefined),
            signIn: vi.fn().mockResolvedValue(undefined),
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        { provide: AgentStatusApiService, useValue: statusApi },
        { provide: DeliveriesApiService, useValue: deliveriesApi },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/active');
    await settle();
  }

  /**
   * Lets the doubles' promise chains finish, then renders. With fake timers the zoneless scheduler's own timer is
   * fake too, so `whenStable` would wait for it forever: flush it and render directly instead.
   */
  async function settle(): Promise<void> {
    for (let round = 0; round < 2; round += 1) {
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
      for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
      if (vi.isFakeTimers()) harness.fixture.detectChanges();
      else await harness.fixture.whenStable();
    }
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function screen(): HTMLElement | null {
    return root().querySelector('[data-testid="active-delivery"]');
  }

  function button(label: string | RegExp, within: ParentNode = root()): HTMLButtonElement | undefined {
    return Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((element) => {
      const text = element.textContent?.trim() ?? '';
      return typeof label === 'string' ? text === label : label.test(text);
    });
  }

  afterEach(() => {
    TestBed.inject(Dialog).closeAll();
    vi.useRealTimers();
  });

  describe('states', () => {
    it('shows a loading state while the active delivery is read', async () => {
      await open(() => new Observable<ActiveDeliveryResponse>());

      expect(screen()?.querySelector('[role="status"]')?.textContent).toContain('Loading your delivery');
    });

    it('shows a retryable error when the active delivery cannot be read, and loads it on Try again', async () => {
      await open(activeReads(failure(DeliveryErrorCode.Unknown, 0, true), activeDelivery()));

      expect(screen()?.querySelector('[role="alert"]')).not.toBeNull();

      button('Try again', screen() ?? root())?.click();
      await settle();

      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(screen()?.textContent).toContain('Koshary Abou Tarek');
    });

    it('shows "no active delivery" with a way to the queue when the agent has none', async () => {
      await open(activeReads(noActive()));

      expect(screen()?.textContent).toMatch(/no active delivery/i);
      expect(screen()?.querySelector('[role="alert"]')).toBeNull();
      const toQueue = screen()?.querySelector<HTMLAnchorElement>('a[href="/queue"]');
      expect(toQueue).not.toBeNull();

      toQueue?.click();
      await settle();
      expect(router.url).toBe('/queue');
    });
  });

  describe('details', () => {
    it('shows the restaurant and pickup address, the drop-off address, a tel: link and the status in words', async () => {
      await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant' })));

      const text = screen()?.textContent ?? '';
      expect(text).toContain('Koshary Abou Tarek');
      expect(text).toContain('16 Maarouf Street');
      expect(text).toContain('Building 4');
      expect(text).toContain('Floor 1');
      expect(text).toContain('Cairo');
      expect(text).toContain('9 Road 233');
      expect(text).toContain('Building 12');
      expect(text).toContain('Floor 3');
      expect(text).toContain('Maadi');
      expect(text).toContain('At the restaurant');
      expect(text).not.toContain('ArrivedAtRestaurant');

      const phone = screen()?.querySelector<HTMLAnchorElement>('a[href^="tel:"]');
      expect(phone?.getAttribute('href')).toBe('tel:+201001234567');
      expect(phone?.textContent).toContain('+201001234567');
    });

    it('leaves out a missing floor and says when there is no phone number', async () => {
      await open(activeReads(activeDelivery({ pickupFloor: null, dropOffFloor: null, customerPhoneNumber: null })));

      expect(screen()?.textContent).not.toMatch(/Floor/);
      expect(screen()?.querySelector('a[href^="tel:"]')).toBeNull();
      expect(screen()?.textContent).toMatch(/no phone number/i);
    });
  });

  /** The one large lifecycle action (design action matrix), or null. */
  function primaryButton(): HTMLButtonElement | null {
    return root().querySelector<HTMLButtonElement>('[data-testid="primary-action"] button');
  }

  /** Every button in the secondary area, which sits apart from the primary action. */
  function secondaryLabels(): string[] {
    return Array.from(root().querySelectorAll('[data-testid="secondary-action"] button')).map(
      (element) => element.textContent?.trim() ?? '',
    );
  }

  function kitchenLine(): string {
    return root().querySelector('[data-testid="kitchen-status"]')?.textContent?.trim() ?? '';
  }

  describe('action matrix', () => {
    it('Assigned: primary "Arrived at restaurant" at the large size; Release shown; failure hidden', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));

      expect(primaryButton()?.textContent?.trim()).toBe('Arrived at restaurant');
      expect(primaryButton()?.disabled).toBe(false);
      expect(primaryButton()?.className).toContain('tal-button--size-lg');
      expect(secondaryLabels()).toEqual(['Release this delivery']);
    });

    it.each(['AwaitingRestaurant', 'Accepted', 'Preparing'] as const)(
      'ArrivedAtRestaurant with the kitchen at %s: "Picked up" disabled with the kitchen status; Release shown',
      async (fulfillmentStatus) => {
        await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus })));

        expect(primaryButton()?.textContent?.trim()).toBe('Picked up');
        expect(primaryButton()?.disabled).toBe(true);
        expect(kitchenLine()).toMatch(/not ready/i);
        expect(kitchenLine()).not.toContain(fulfillmentStatus);
        expect(secondaryLabels()).toEqual(['Release this delivery']);
      },
    );

    it('ArrivedAtRestaurant with ReadyForPickup: "Picked up" enabled, no waiting line', async () => {
      await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'ReadyForPickup' })));

      expect(primaryButton()?.textContent?.trim()).toBe('Picked up');
      expect(primaryButton()?.disabled).toBe(false);
      expect(kitchenLine()).toBe('');
    });

    it('PickedUp: primary "Out for delivery"; failure shown; Release hidden', async () => {
      await open(activeReads(activeDelivery({ status: 'PickedUp', fulfillmentStatus: 'HandedOver' })));

      expect(primaryButton()?.textContent?.trim()).toBe('Out for delivery');
      expect(secondaryLabels()).toEqual(['Report a failure']);
    });

    it('OutForDelivery: primary "Delivered"; failure shown; Release hidden', async () => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' })));

      expect(primaryButton()?.textContent?.trim()).toBe('Delivered');
      expect(secondaryLabels()).toEqual(['Report a failure']);
    });

    it('keeps the secondary action out of the primary action area', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));

      const primary = root().querySelector('[data-testid="primary-action"]');
      const secondary = root().querySelector('[data-testid="secondary-action"]');
      expect(primary).not.toBeNull();
      expect(secondary).not.toBeNull();
      expect(primary?.contains(secondary ?? null)).toBe(false);
      expect(secondary?.contains(primary ?? null)).toBe(false);
    });

    it.each(['Delivered', 'Failed', 'Cancelled', 'PendingAssignment', 'SomethingNew'])(
      'a %s status is read-only with Reload and no lifecycle action',
      async (status) => {
        await open(
          activeReads(
            activeDelivery({ status: status as ActiveDeliveryResponse['status'] }),
            activeDelivery({ status: 'Assigned' }),
          ),
        );

        expect(primaryButton()).toBeNull();
        expect(secondaryLabels()).toEqual([]);
        expect(screen()?.textContent).not.toContain('SomethingNew');

        button('Reload', screen() ?? root())?.click();
        await settle();

        expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
        expect(primaryButton()?.textContent?.trim()).toBe('Arrived at restaurant');
      },
    );
  });

  function notice(): string {
    return root().querySelector('[data-testid="active-notice"]')?.textContent?.trim() ?? '';
  }

  describe('forward actions', () => {
    it.each([
      ['Arrived at restaurant', 'Assigned', 'Preparing', 'arrivedAtRestaurant', 'ArrivedAtRestaurant', 'At the restaurant'],
      ['Picked up', 'ArrivedAtRestaurant', 'ReadyForPickup', 'pickUpOrder', 'PickedUp', 'Picked up'],
      ['Out for delivery', 'PickedUp', 'HandedOver', 'outForDelivery', 'OutForDelivery', 'On the way to the customer'],
    ] as const)(
      '"%s" is single-flight, then re-reads the delivery and moves focus to the new step',
      async (label, from, kitchen, command, to, words) => {
        await open(
          activeReads(
            activeDelivery({ status: from, fulfillmentStatus: kitchen }),
            activeDelivery({ status: to, fulfillmentStatus: kitchen }),
          ),
        );

        const primary = button(label, root().querySelector('[data-testid="primary-action"]') ?? root());
        primary?.click();
        primary?.click();
        await settle();

        expect(deliveriesApi[command]).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
        expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
        const heading = root().querySelector('[data-testid="step-heading"]');
        expect(heading?.textContent).toContain(words);
        expect(document.activeElement).toBe(heading);
      },
    );

    it('disables every action while one runs', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(new Observable<DeliveryIdResponse>());

      primaryButton()?.click();
      await settle();

      expect(primaryButton()?.disabled).toBe(true);
      expect(primaryButton()?.getAttribute('aria-busy')).toBe('true');
      const release = button('Release this delivery');
      expect(release?.disabled).toBe(true);
    });

    it('re-reads and shows the kitchen status when the pickup is refused with FulfillmentNotReady', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'ReadyForPickup' }),
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'Preparing' }),
        ),
      );
      deliveriesApi.pickUpOrder.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.FulfillmentNotReady, 409)),
      );

      primaryButton()?.click();
      await settle();

      expect(notice()).toMatch(/kitchen has not marked the order ready/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(kitchenLine()).toContain('Kitchen is preparing');
      expect(primaryButton()?.disabled).toBe(true);
    });

    it.each([
      DeliveryErrorCode.InvalidDeliveryStatusTransitionException,
      DeliveryErrorCode.DeliveryTerminalStateException,
      DeliveryErrorCode.DeliveryNotAssignedException,
      DeliveryErrorCode.ConcurrencyConflict,
    ])('explains a step refused with %s and shows the re-read state', async (code) => {
      await open(
        activeReads(activeDelivery({ status: 'Assigned' }), activeDelivery({ status: 'ArrivedAtRestaurant' })),
      );
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(throwError(() => failure(code, 409)));

      primaryButton()?.click();
      await settle();

      expect(notice()).toMatch(/this delivery changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(root().querySelector('[data-testid="step-heading"]')?.textContent).toContain('At the restaurant');
    });

    it('shows "no active delivery" when the re-read after a refusal finds none', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' }), noActive()));
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryNotAssignedException, 409)),
      );

      primaryButton()?.click();
      await settle();

      expect(screen()?.textContent).toMatch(/no active delivery/i);
    });

    it('never retries a step that failed on the network; it re-reads the delivery instead', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await open(activeReads(activeDelivery({ status: 'PickedUp', fulfillmentStatus: 'HandedOver' })));
      deliveriesApi.outForDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.Unknown, 0, true)));

      primaryButton()?.click();
      await settle();

      expect(notice()).toMatch(/could not reach the server/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);

      await vi.advanceTimersByTimeAsync(120_000);
      expect(deliveriesApi.outForDelivery).toHaveBeenCalledOnce();
      expect(primaryButton()?.disabled).toBe(false);
    });
  });

  function queueNotice(): string {
    return root().querySelector('[data-testid="queue-notice"]')?.textContent?.trim() ?? '';
  }

  describe('delivered', () => {
    it('confirms the hand-over, re-reads the Availability and goes back to the queue', async () => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' })));
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;

      primaryButton()?.click();
      primaryButton()?.click();
      await settle();

      expect(deliveriesApi.deliverOrder).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/delivered/i);
    });

    it('stays on the delivery and re-reads it when Delivered is refused', async () => {
      await open(
        activeReads(activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' })),
      );
      deliveriesApi.deliverOrder.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryStatusTransitionException, 409)),
      );

      primaryButton()?.click();
      await settle();

      expect(router.url).toBe('/active');
      expect(notice()).toMatch(/this delivery changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });
  });

  /** Dialogs render in the CDK overlay container, outside the harness root. */
  function dialog(testId: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  describe('release', () => {
    async function openRelease(): Promise<void> {
      button('Release this delivery')?.click();
      await settle();
    }

    it('asks for confirmation with Keep the delivery focused; keeping it makes no call', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));

      await openRelease();

      const confirm = dialog('release-dialog');
      expect(confirm).not.toBeNull();
      expect(confirm?.textContent).toMatch(/release this delivery\?/i);
      const keep = button('Keep the delivery', confirm ?? document);
      expect(document.activeElement).toBe(keep);

      keep?.click();
      await settle();

      expect(dialog('release-dialog')).toBeNull();
      expect(deliveriesApi.releaseDelivery).not.toHaveBeenCalled();
      expect(router.url).toBe('/active');
    });

    it('releases once on confirm, re-reads the Availability and goes back to the queue', async () => {
      await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant' })));
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;

      await openRelease();
      const confirm = button('Release', dialog('release-dialog') ?? document);
      confirm?.click();
      confirm?.click();
      await settle();

      expect(deliveriesApi.releaseDelivery).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(dialog('release-dialog')).toBeNull();
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/released/i);
    });

    it('explains a refused release, closes the dialog and shows the re-read delivery', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'ArrivedAtRestaurant' }),
          activeDelivery({ status: 'PickedUp', fulfillmentStatus: 'HandedOver' }),
        ),
      );
      deliveriesApi.releaseDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryStatusTransitionException, 409)),
      );

      await openRelease();
      button('Release', dialog('release-dialog') ?? document)?.click();
      await settle();

      expect(dialog('release-dialog')).toBeNull();
      expect(router.url).toBe('/active');
      expect(notice()).toMatch(/this delivery changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(secondaryLabels()).toEqual(['Report a failure']);
    });
  });

  describe('failure report', () => {
    const failureDialog = (): HTMLElement | null => dialog('failure-dialog');

    function reasons(): HTMLInputElement[] {
      return Array.from(failureDialog()?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []);
    }

    function reason(code: string): HTMLInputElement | undefined {
      return reasons().find((input) => input.value === code);
    }

    function noteField(): HTMLTextAreaElement | null {
      return failureDialog()?.querySelector<HTMLTextAreaElement>('textarea') ?? null;
    }

    async function choose(code: string): Promise<void> {
      reason(code)?.click();
      await settle();
    }

    async function type(text: string): Promise<void> {
      const field = noteField();
      if (field === null) throw new Error('no note field');
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await settle();
    }

    async function submit(): Promise<void> {
      button('Report the failure', failureDialog() ?? document)?.click();
      await settle();
    }

    async function openReport(status: 'PickedUp' | 'OutForDelivery' = 'OutForDelivery'): Promise<void> {
      await open(activeReads(activeDelivery({ status, fulfillmentStatus: 'HandedOver' })));
      button('Report a failure')?.click();
      await settle();
    }

    it('offers exactly the four agent reasons in words, none chosen', async () => {
      await openReport();

      expect(reasons().map((input) => input.value)).toEqual([
        'CustomerUnreachable',
        'WrongAddress',
        'CustomerRefused',
        'Other',
      ]);
      expect(reasons().some((input) => input.checked)).toBe(false);
      const text = failureDialog()?.textContent ?? '';
      expect(text).toContain('Customer unreachable');
      expect(text).toContain('Wrong address');
      expect(text).toContain('Customer refused');
      expect(text).not.toContain('CustomerUnreachable');
    });

    it('asks for a reason before sending anything', async () => {
      await openReport();

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/choose a reason/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();
    });

    it('requires a note for Other', async () => {
      await openReport();
      await choose('Other');
      await type('   ');

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/write a short note/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();
    });

    it('limits the note to 500 characters', async () => {
      await openReport();
      await choose('Other');
      await type('x'.repeat(501));

      expect(failureDialog()?.textContent).toContain('501/500');
      await submit();
      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/500 characters/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();

      await type('x'.repeat(500));
      expect(failureDialog()?.textContent).toContain('500/500');
      await submit();
      expect(deliveriesApi.failDelivery).toHaveBeenCalledOnce();
    });

    it('sends the code and the trimmed note once, re-reads the Availability and goes back to the queue', async () => {
      await openReport('PickedUp');
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;
      await choose('Other');
      await type('  Gate locked, guard refused entry  ');

      button('Report the failure', failureDialog() ?? document)?.click();
      button('Report the failure', failureDialog() ?? document)?.click();
      await settle();

      expect(deliveriesApi.failDelivery).toHaveBeenCalledExactlyOnceWith({
        deliveryId: 501,
        failDeliveryBody: { reasonCode: 'Other', note: 'Gate locked, guard refused entry' },
      });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(failureDialog()).toBeNull();
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/failure reported/i);
    });

    it('sends a null note when a coded reason has no note', async () => {
      await openReport();
      await choose('CustomerUnreachable');

      await submit();

      expect(deliveriesApi.failDelivery).toHaveBeenCalledExactlyOnceWith({
        deliveryId: 501,
        failDeliveryBody: { reasonCode: 'CustomerUnreachable', note: null },
      });
    });

    it.each([
      DeliveryErrorCode.ReasonNoteRequiredException,
      DeliveryErrorCode.ReasonNoteTooLongException,
      DeliveryErrorCode.ReasonCodeNotAllowedException,
      DeliveryErrorCode.ReasonCodeRequiredException,
    ])('keeps the dialog and the entered text when the server refuses it with %s', async (code) => {
      await openReport();
      deliveriesApi.failDelivery.mockReturnValue(throwError(() => failure(code, 400)));
      await choose('Other');
      await type('Building has no number');

      await submit();

      expect(failureDialog()).not.toBeNull();
      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/could not accept this report/i);
      expect(reason('Other')?.checked).toBe(true);
      expect(noteField()?.value).toBe('Building has no number');
      expect(router.url).toBe('/active');
    });

    it('keeps the text after a network failure and does not retry', async () => {
      await openReport();
      deliveriesApi.failDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.Unknown, 0, true)));
      await choose('WrongAddress');

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/could not reach the server/i);
      expect(reason('WrongAddress')?.checked).toBe(true);
      expect(deliveriesApi.failDelivery).toHaveBeenCalledOnce();
    });

    it('closes the dialog, explains and re-reads when the delivery changed meanwhile', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' }),
          noActive(),
        ),
      );
      button('Report a failure')?.click();
      await settle();
      deliveriesApi.failDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryTerminalStateException, 409)),
      );
      await choose('CustomerRefused');

      await submit();

      expect(failureDialog()).toBeNull();
      expect(notice()).toMatch(/this delivery changed/i);
      expect(screen()?.textContent).toMatch(/no active delivery/i);
    });
  });

  describe('polling', () => {
    let visibility: DocumentVisibilityState = 'visible';

    function setVisibility(state: DocumentVisibilityState): void {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    }

    async function advance(ms: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(ms);
      await settle();
    }

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, 'visibilityState');
    });

    it('re-reads every activeDeliveryPollMs and turns "Picked up" on when the kitchen is ready', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'Preparing' }),
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'ReadyForPickup' }),
        ),
      );
      expect(primaryButton()?.disabled).toBe(true);

      await advance(9_999);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(primaryButton()?.disabled).toBe(false);
      expect(kitchenLine()).toBe('');

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(3);
    });

    it('pauses while the tab is hidden and re-reads at once when it is visible again', async () => {
      await open(activeReads(activeDelivery()));

      setVisibility('hidden');
      await advance(60_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await advance(0);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });

    it('stops when the agent leaves the screen', async () => {
      await open(activeReads(activeDelivery()));

      await router.navigateByUrl('/history');
      await advance(0);
      await advance(120_000);
      setVisibility('hidden');
      setVisibility('visible');
      await advance(120_000);

      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a terminal status', activeDelivery({ status: 'Delivered', fulfillmentStatus: 'HandedOver' })],
      ['no active delivery', failure(DeliveryErrorCode.DeliveryNotFound, 404)],
    ] as const)('stops on %s', async (_case, answer) => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' }), answer));

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      await advance(120_000);
      setVisibility('hidden');
      setVisibility('visible');
      await advance(0);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });

    it('keeps the shown delivery when a poll fails, says so, and backs off', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'Assigned' }),
          failure(DeliveryErrorCode.Unknown, 0, true),
          activeDelivery({ status: 'Assigned' }),
        ),
      );

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(primaryButton()?.textContent?.trim()).toBe('Arrived at restaurant');
      expect(screen()?.textContent).toMatch(/couldn't refresh/i);

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(3);
      expect(screen()?.textContent).not.toMatch(/couldn't refresh/i);
    });
  });

  describe('#32 access unavailable', () => {
    it('shows the access-unavailable view with Sign out only when the active read is refused (403)', async () => {
      await open(activeReads(failure(DeliveryErrorCode.AccessDenied, 403)));
      await settle();
      const main = root().querySelector('main');
      const auth = TestBed.inject(AuthStore);

      expect(main?.querySelector('h1')?.textContent?.trim()).toBe('Access unavailable');
      expect(main?.textContent).not.toContain('Check your connection');
      expect(Array.from(main?.querySelectorAll('button') ?? []).map((b) => b.textContent?.trim())).toEqual(['Sign out']);
      button('Sign out', main ?? root())?.click();
      expect(auth.signOut).toHaveBeenCalledOnce();
      expect(auth.signIn).not.toHaveBeenCalled();
    });
  });
});

function activeDelivery(overrides: Partial<ActiveDeliveryResponse> = {}): ActiveDeliveryResponse {
  return {
    id: 501,
    orderId: 9001,
    restaurantId: 12,
    status: 'Assigned',
    restaurantName: 'Koshary Abou Tarek',
    pickupStreet: '16 Maarouf Street',
    pickupCity: 'Cairo',
    pickupBuildingNumber: '4',
    pickupFloor: '1',
    dropOffStreet: '9 Road 233',
    dropOffCity: 'Maadi',
    dropOffBuildingNumber: '12',
    dropOffFloor: '3',
    customerPhoneNumber: '+201001234567',
    assignedAt: '2026-12-10T12:05:00Z',
    fulfillmentStatus: 'Preparing',
    orderTotal: 285,
    dishCount: 3,
    customerFirstName: 'Mona',
    ...overrides,
  };
}
