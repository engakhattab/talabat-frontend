import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SwitchComponent } from './switch.component';

/** Test catalogue 5 (specs/009): the switch of DESIGN.md §5.3 and board 32. */
describe('SwitchComponent', () => {
  let fixture: ComponentFixture<SwitchComponent>;
  let asked: boolean[];

  function show(inputs: { readonly checked: boolean; readonly disabled?: boolean; readonly busy?: boolean }): void {
    fixture = TestBed.createComponent(SwitchComponent);
    fixture.componentRef.setInput('label', 'Lentil Soup');
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    asked = [];
    fixture.componentInstance.switched.subscribe((on) => asked.push(on));
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const control = (): HTMLButtonElement => {
    const button = host().querySelector<HTMLButtonElement>('[role="switch"]');
    if (!button) throw new Error('there is no switch');
    return button;
  };

  it.each([
    [true, 'true', 'On'],
    [false, 'false', 'Off'],
  ] as const)('exposes its state and says it in a word (checked: %s)', (checked, state, word) => {
    show({ checked });

    expect(control().getAttribute('aria-checked')).toBe(state);
    expect(control().getAttribute('aria-label')).toBe('Lentil Soup');
    expect(control().textContent.trim()).toBe(word);
  });

  it('asks for the other state and stays as it is until the app changes it', () => {
    show({ checked: true });

    control().click();
    fixture.detectChanges();
    expect(asked).toEqual([false]);
    expect(control().getAttribute('aria-checked')).toBe('true');

    fixture.componentRef.setInput('checked', false);
    fixture.detectChanges();
    control().click();
    expect(asked).toEqual([false, true]);
  });

  it('leaves Space and Enter to the native button, which clicks for both', () => {
    show({ checked: true });

    // The test DOM doesn't turn a key into a click; a browser does it for a button, unless a handler stops the key.
    expect(control().tagName).toBe('BUTTON');
    expect(control().type).toBe('button');
    for (const key of [' ', 'Enter']) {
      const press = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      control().dispatchEvent(press);
      expect(press.defaultPrevented).toBe(false);
    }
  });

  it('keeps the keyboard focus while the server answers, and cannot be pressed twice', () => {
    show({ checked: true });
    document.body.append(host());
    control().focus();

    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    control().click();

    expect(asked).toEqual([]);
    expect(control().getAttribute('aria-busy')).toBe('true');
    expect(control().getAttribute('aria-disabled')).toBe('true');
    // A browser takes the focus away from a disabled button, so a busy one must not be disabled.
    expect(control().disabled).toBe(false);
    expect(document.activeElement).toBe(control());
  });

  it('cannot be pressed or reached when it is disabled', () => {

    show({ checked: true, disabled: true });
    control().click();
    expect(control().disabled).toBe(true);
    expect(asked).toEqual([]);
    expect(control().hasAttribute('aria-busy')).toBe(false);
  });
});
