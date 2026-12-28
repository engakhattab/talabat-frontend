import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FloorTilesComponent } from './floor-tiles.component';

@Component({ imports: [FloorTilesComponent], template: `<tal-floor-tiles /><tal-floor-tiles />` })
class TwoFloors {}

describe('FloorTilesComponent', () => {
  it('is hidden from screen readers, and two on one page keep their own pattern', async () => {
    const fixture = TestBed.createComponent(TwoFloors);
    await fixture.whenStable();
    const floors = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tal-floor-tiles'));

    expect(floors.map((floor) => floor.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    const ids = floors.map((floor) => floor.querySelector('pattern')?.id);
    expect(new Set(ids).size).toBe(2);
    expect(floors.map((floor) => floor.querySelector('rect')?.getAttribute('fill'))).toEqual(ids.map((id) => `url(#${id})`));
  });
});
