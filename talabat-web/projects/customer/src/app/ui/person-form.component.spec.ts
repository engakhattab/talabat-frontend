import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppErrorCode } from '../core/errors/app-error';
import { Person, PersonFormComponent } from './person-form.component';

describe('PersonFormComponent', () => {
  let fixture: ComponentFixture<PersonFormComponent>;
  let emitted: Person[];
  const field = (name: string): HTMLInputElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`#person-${name}`);

  beforeEach(() => {
    emitted = [];
    fixture = TestBed.createComponent(PersonFormComponent);
    fixture.componentRef.setInput('submitLabel', 'Save');
    fixture.componentInstance.saved.subscribe((person) => emitted.push(person));
    fixture.detectChanges();
  });

  it('renders all form fields', () => {
    for (const name of ['name', 'age', 'phone']) expect(field(name)).toBeTruthy();
  });

  it('announces a server error in its own words', () => {
    fixture.componentRef.setInput('failure', {
      status: 400,
      code: AppErrorCode.InvalidCustomerProfile,
      title: 'Invalid profile',
      detail: 'Check your input',
      isNetworkError: false,
    });
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('We couldn’t save that');
    expect(alert?.textContent).not.toContain('Invalid profile');
  });

  it('associates invalid fields with their errors, and shows none before the button is pressed', () => {
    expect(field('name')?.getAttribute('aria-invalid')).toBeNull();
    const form = (fixture.nativeElement as HTMLElement).querySelector('form');
    form?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    fixture.detectChanges();

    for (const name of ['name', 'age']) {
      expect(field(name)?.getAttribute('aria-invalid')).toBe('true');
      expect(field(name)?.getAttribute('aria-describedby')).toBe(`person-${name}-error`);
      expect((fixture.nativeElement as HTMLElement).querySelector(`#person-${name}-error`)?.textContent).toContain('Please write your');
    }
    expect(emitted).toEqual([]);
  });
});
