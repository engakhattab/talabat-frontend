import { TestBed } from '@angular/core/testing';

import { PlateComponent } from './plate.component';

/** DESIGN.md §5.2: a whole plate, never a cut ring, and never without words. */
describe('PlateComponent', () => {
  function show(open: boolean, label: string, labelHidden = false): HTMLElement {
    const fixture = TestBed.createComponent(PlateComponent);
    fixture.componentRef.setInput('open', open);
    fixture.componentRef.setInput('label', label);
    fixture.componentRef.setInput('labelHidden', labelHidden);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows a dish on an open plate and a bar on a closed one, with the words beside it', () => {
    const open = show(true, 'Open till 11:00 PM');
    expect(open.querySelector('[data-plate="dish"]')).not.toBeNull();
    expect(open.textContent).toContain('Open till 11:00 PM');
    expect(open.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

    const closed = show(false, 'Closed for now');
    expect(closed.querySelector('[data-plate="dish"]')).toBeNull();
    expect(closed.querySelector('[data-plate="bar"]')).not.toBeNull();
    expect(closed.textContent).toContain('Closed for now');
  });

  it('is never cut into segments, so nobody reads it as an order', () => {
    expect(show(true, 'Open').querySelector('[data-segment]')).toBeNull();
  });

  it('carries the words as its name when they are not printed beside it', () => {
    const picture = show(false, 'Opens at 10:00 AM', true).querySelector('svg');

    expect(picture?.getAttribute('role')).toBe('img');
    expect(picture?.getAttribute('aria-label')).toBe('Opens at 10:00 AM');
  });
});
