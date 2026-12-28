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

  const control = (): HTMLButtonElement => {
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[role="switch"]');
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

  it('cannot be pressed while the server answers, or when it is off limits', () => {
    show({ checked: true, busy: true });
    control().click();
    expect(asked).toEqual([]);
    expect(control().getAttribute('aria-busy')).toBe('true');

    show({ checked: true, disabled: true });
    control().click();
    expect(asked).toEqual([]);
    expect(control().hasAttribute('aria-busy')).toBe(false);
  });
});
