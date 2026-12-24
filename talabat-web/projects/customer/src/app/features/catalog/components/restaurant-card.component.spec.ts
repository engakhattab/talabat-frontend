import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RestaurantOpenState, RestaurantSummaryDto } from '@talabat/api-customer';

import { RestaurantCardComponent } from './restaurant-card.component';

@Component({ template: '' })
class AnchorTargetComponent {}

describe('RestaurantCardComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RestaurantCardComponent],
      providers: [provideRouter([{ path: '**', component: AnchorTargetComponent }])],
    }).compileComponents();
  });

  it('restaurant card renders the restaurant image with an empty alt and the name as the heading', () => {
    const imageUrl = 'https://api.example.test/images/restaurants/koshary.webp';
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', { ...restaurant, imageUrl });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const image = host.querySelector('img') as HTMLImageElement;
    expect(image).toBeTruthy();
    // The API owns the URL: the card renders it byte for byte, never building one.
    expect(image.getAttribute('src')).toBe(imageUrl);
    expect(image.getAttribute('alt')).toBe('');
    expect(host.querySelector('h3')?.textContent?.trim()).toBe(restaurant.name);
  });

  it('restaurant card renders the soft placeholder without an icon when imageUrl is null', () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', restaurant);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const placeholder = host.querySelector('[data-image-placeholder]');
    expect(host.querySelector('img')).toBeNull();
    expect(placeholder).toBeTruthy();
    expect(placeholder?.classList.contains('bg-soft')).toBe(true);
    expect(placeholder?.querySelector('svg')).toBeNull();
  });

  it('uses an accessible fallback when the restaurant has no image', () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', restaurant);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[role="img"]')?.getAttribute('aria-label'),
    ).toContain(restaurant.name);
  });

  it('replaces a broken image with the fallback', () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', {
      ...restaurant,
      imageUrl: 'https://example.test/menu.jpg',
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('img') as HTMLImageElement).dispatchEvent(
      new Event('error'),
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="img"]')).toBeTruthy();
  });

  it('renders a keyboard-accessible anchor with absolute routerLink to /restaurants/:id', () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', restaurant);
    fixture.detectChanges();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor).toBeTruthy();
    expect(anchor.getAttribute('href')).toBe('/restaurants/1');
  });

  it('emits select output with restaurant ID when clicked', async () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', restaurant);
    fixture.detectChanges();

    const selectSpy = vi.fn();
    fixture.componentInstance.select.subscribe(selectSpy);

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    anchor.click();

    expect(selectSpy).toHaveBeenCalledWith(1);
    await fixture.whenStable();
  });
});

const restaurant: RestaurantSummaryDto = {
  id: 1,
  name: 'Test Restaurant',
  description: 'Test description',
  imageUrl: null,
  isActive: true,
  opensAt: '10:00:00',
  closesAt: '23:00:00',
  openState: RestaurantOpenState.Open,
};
