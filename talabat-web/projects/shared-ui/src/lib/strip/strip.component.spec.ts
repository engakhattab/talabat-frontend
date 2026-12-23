import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { StripComponent } from './strip.component';

@Component({
  imports: [StripComponent],
  template: `
    <tal-strip heading="Cairo Grill is cooking" detail="Order #35">
      <span strip-start>ring</span>
      <button strip-end type="button">+1 more</button>
    </tal-strip>
  `,
})
class StripHost {}

/** DESIGN.md §5.3, Strip. */
describe('StripComponent', () => {
  it('reads in order: the picture, the words, then what can be pressed', () => {
    const fixture = TestBed.createComponent(StripHost);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim();

    expect(text).toBe('ring Cairo Grill is cooking Order #35 +1 more');
  });

  it('leaves out the second line when there is none', () => {
    const fixture = TestBed.createComponent(StripComponent);
    fixture.componentRef.setInput('heading', '#35 is delivered');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('#35 is delivered');
  });
});
