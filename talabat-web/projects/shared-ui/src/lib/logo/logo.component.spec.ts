import { TestBed } from '@angular/core/testing';

import { LogoComponent } from './logo.component';

/** Board 50: the ring is the O of the name, so the drawing is hidden and the whole word is text. */
describe('LogoComponent', () => {
  it('is read once, as the word Otlob', () => {
    const fixture = TestBed.createComponent(LogoComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const readAloud = Array.from(host.querySelectorAll<HTMLElement>('span'))
      .filter((element) => element.children.length === 0 && !element.closest('[aria-hidden="true"]'))
      .map((element) => element.textContent);

    expect(readAloud).toEqual(['Otlob']);
    expect(host.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
