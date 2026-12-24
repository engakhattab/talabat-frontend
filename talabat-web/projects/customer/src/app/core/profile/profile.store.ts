import { computed, effect, Injectable, inject, signal, untracked } from '@angular/core';
import {
  AddAddressRequest,
  AddressResponse,
  AddressesApiService,
  CustomerApiService,
  ProfileResponse,
  UpdateProfileRequest,
} from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { firstValueFrom } from 'rxjs';
import { AppError, AppErrorCode, isAppError, isUnclear } from '../errors/app-error';

export type ProfileLoadState = 'idle' | 'loading' | 'loaded' | 'missing' | 'error';

export type ProfileProbeResult =
  | { kind: 'loaded'; profile: ProfileResponse }
  | { kind: 'missing' }
  | { kind: 'error'; error: AppError };

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly customerApi = inject(CustomerApiService);
  private readonly addressesApi = inject(AddressesApiService);
  private readonly auth = inject(AuthStore);

  private readonly stateState = signal<ProfileLoadState>('idle');
  private readonly profileState = signal<ProfileResponse | null>(null);
  private readonly errorState = signal<AppError | null>(null);
  private readonly subjectState = signal<string | null>(null);

  // The signed-in subject; a computed so a new user object for the same subject does not re-probe.
  private readonly authSubject = computed(() => this.auth.user()?.subject ?? null);

  private inFlight: Promise<ProfileProbeResult> | undefined;
  private generation = 0;
  /** Counts what the server has told about changes, so a read that started before one doesn't undo it here. */
  private changes = 0;

  readonly state = this.stateState.asReadonly();
  readonly profile = this.profileState.asReadonly();
  readonly error = this.errorState.asReadonly();

  readonly hasProfile = computed(() => this.state() === 'loaded' && this.profile() !== null);
  readonly isMissing = computed(() => this.state() === 'missing');
  readonly canRetry = computed(() => this.state() === 'error');

  constructor() {
    // Track only the auth state (signed in, and which subject). ensureLoaded()/reset() read and write
    // the store's own signals; run them untracked so a state change (loading → error) cannot
    // re-trigger this effect (#56).
    effect(() => {
      const isAuthenticated = this.auth.isAuthenticated();
      this.authSubject();
      untracked(() => {
        if (isAuthenticated) {
          void this.ensureLoaded();
        } else {
          this.reset();
        }
      });
    });
  }

  reset(): void {
    this.stateState.set('idle');
    this.profileState.set(null);
    this.errorState.set(null);
    this.subjectState.set(null);
    this.inFlight = undefined;
    this.generation += 1;
  }

  async ensureLoaded(): Promise<ProfileProbeResult> {
    // authGuard and the profile-dependent guards run concurrently; on a reload the session is still
    // being restored, so wait for auth initialization before deciding there is no user.
    if (!this.auth.user()) {
      await this.auth.initialize();
    }
    const user = this.auth.user();
    if (!user) {
      return this.terminalError({
        status: 401,
        code: AppErrorCode.Unknown,
        title: 'Not authenticated',
        isNetworkError: false,
      });
    }

    if (this.subjectState() !== user.subject) {
      this.resetForSubjectChange(user.subject);
    }

    const currentState = this.state();
    if (currentState === 'loaded' || currentState === 'missing') {
      return currentState === 'loaded'
        ? { kind: 'loaded', profile: this.profile()! }
        : { kind: 'missing' };
    }

    if (currentState === 'loading' && this.inFlight) {
      return this.inFlight;
    }

    return this.runProbe();
  }

  async retry(): Promise<ProfileProbeResult> {
    if (!this.auth.user()) {
      return this.terminalError({
        status: 401,
        code: AppErrorCode.Unknown,
        title: 'Not authenticated',
        isNetworkError: false,
      });
    }

    if (this.state() !== 'error') {
      return this.ensureLoaded();
    }

    this.inFlight = undefined;
    return this.runProbe();
  }

  async refreshAfterCreation(): Promise<ProfileProbeResult> {
    this.inFlight = undefined;
    this.stateState.set('loading');
    this.errorState.set(null);
    return this.runProbe();
  }

  async updateProfile(request: UpdateProfileRequest): Promise<ProfileResponse> {
    this.ensureLoadedProfile();
    const generation = this.generation;
    try {
      const profile = await firstValueFrom(
        this.customerApi.updateProfile({ updateProfileRequest: request }),
      );
      this.applyIfCurrent(profile, generation);
      return profile;
    } catch (error: unknown) {
      const profile = await this.readAfterUnclear(error, generation);
      const isSaved =
        profile?.fullName === request.fullName && profile.age === request.age && profile.phoneNumber === request.phoneNumber;
      if (!isSaved) throw error;
      return profile;
    }
  }

  async addAddress(request: AddAddressRequest): Promise<AddressResponse> {
    this.ensureLoadedProfile();
    const generation = this.generation;
    const created = await firstValueFrom(
      this.addressesApi.addAddress({ addAddressRequest: request }),
    );
    if (generation !== this.generation) return created;
    // The server has it now. Reading the profile again only brings the rest up to date (the old default, for one), so a
    // read that fails is no reason to say that saving did: whoever believed that would save the address twice.
    const addresses = this.profileState()?.addresses ?? [];
    this.applyAddresses([...addresses.map((other) => (created.isDefault ? { ...other, isDefault: false } : other)), created]);
    await this.reloadProfile().catch(() => undefined);
    return created;
  }

  /** Reads the profile again, for whoever has to know what is saved now. */
  async refresh(): Promise<ProfileResponse> {
    this.ensureLoadedProfile();
    return this.reloadProfile();
  }

  async setDefaultAddress(addressId: number): Promise<void> {
    this.ensureLoadedProfile();
    const generation = this.generation;
    try {
      this.applyIfCurrent(await firstValueFrom(this.addressesApi.setDefaultAddress({ addressId })), generation);
    } catch (error: unknown) {
      const addresses = (await this.readAfterUnclear(error, generation))?.addresses;
      if (!addresses?.some(({ id, isDefault }) => id === addressId && isDefault)) throw error;
    }
  }

  /** Nobody else becomes the default when the default goes: the server names none. */
  async removeAddress(addressId: number): Promise<void> {
    this.ensureLoadedProfile();
    const generation = this.generation;
    try {
      await firstValueFrom(this.addressesApi.removeAddress({ addressId }));
    } catch (error: unknown) {
      const addresses = (await this.readAfterUnclear(error, generation))?.addresses;
      if (!addresses || addresses.some(({ id }) => id === addressId)) throw error;
      return;
    }
    if (generation !== this.generation) return;
    // It is gone on the server. As after adding, a read that fails doesn't make that a failure.
    this.applyAddresses((this.profileState()?.addresses ?? []).filter(({ id }) => id !== addressId));
    await this.reloadProfile().catch(() => undefined);
  }

  /**
   * The profile as it is now, after a change that may have worked although it failed here: its answer got lost, or
   * another device was faster. `undefined` when the server plainly said no, or cannot be asked.
   */
  private async readAfterUnclear(error: unknown, generation: number): Promise<ProfileResponse | undefined> {
    const isGone = isAppError(error) && error.code === AppErrorCode.AddressNotFound;
    if (generation !== this.generation || (!isGone && !isUnclear(error))) return undefined;
    return this.reloadProfile().catch(() => undefined);
  }

  private resetForSubjectChange(subject: string): void {
    this.stateState.set('idle');
    this.profileState.set(null);
    this.errorState.set(null);
    this.subjectState.set(subject);
    this.inFlight = undefined;
    this.generation += 1;
  }

  private runProbe(): Promise<ProfileProbeResult> {
    const capturedGeneration = this.generation;
    this.stateState.set('loading');
    this.errorState.set(null);

    const probe = firstValueFrom(this.customerApi.getProfile()).then(
      (profile) => this.handleSuccess(profile, capturedGeneration),
      (error: unknown) => this.handleError(error as AppError, capturedGeneration),
    );

    this.inFlight = probe;
    return probe;
  }

  private handleSuccess(profile: ProfileResponse, capturedGeneration: number): ProfileProbeResult {
    if (capturedGeneration !== this.generation) {
      const current = this.state();
      if (current === 'loaded') return { kind: 'loaded', profile: this.profile()! };
      if (current === 'missing') return { kind: 'missing' };
      if (current === 'error') return { kind: 'error', error: this.error()! };
      return { kind: 'missing' };
    }

    this.inFlight = undefined;
    this.profileState.set(profile);
    this.stateState.set('loaded');
    return { kind: 'loaded', profile };
  }

  private handleError(error: AppError, capturedGeneration: number): ProfileProbeResult {
    if (capturedGeneration !== this.generation) {
      const current = this.state();
      if (current === 'loaded') return { kind: 'loaded', profile: this.profile()! };
      if (current === 'missing') return { kind: 'missing' };
      if (current === 'error') return { kind: 'error', error: this.error()! };
      return { kind: 'missing' };
    }

    this.inFlight = undefined;

    if (error.status === 404 && error.code === AppErrorCode.ProfileNotCreated) {
      this.stateState.set('missing');
      return { kind: 'missing' };
    }

    this.errorState.set(error);
    this.stateState.set('error');
    return { kind: 'error', error };
  }

  private terminalError(error: AppError): ProfileProbeResult {
    this.errorState.set(error);
    this.stateState.set('error');
    return { kind: 'error', error };
  }

  private ensureLoadedProfile(): void {
    if (this.state() !== 'loaded' || this.profileState() === null) {
      throw new Error('ProfileStore mutations require a loaded profile.');
    }
  }

  private applyProfile(profile: ProfileResponse): void {
    this.profileState.set(profile);
    this.stateState.set('loaded');
    this.errorState.set(null);
  }

  /** Somebody else may have signed in while the answer was on its way. */
  private applyIfCurrent(profile: ProfileResponse, generation: number): void {
    if (generation !== this.generation) return;
    this.changes += 1;
    this.applyProfile(profile);
  }

  private applyAddresses(addresses: AddressResponse[]): void {
    this.changes += 1;
    this.profileState.update((profile) => profile && { ...profile, addresses });
  }

  private async reloadProfile(): Promise<ProfileResponse> {
    const generation = this.generation;
    const changes = this.changes;
    const profile = await firstValueFrom(this.customerApi.getProfile());
    if (changes === this.changes) this.applyIfCurrent(profile, generation);
    return profile;
  }
}
