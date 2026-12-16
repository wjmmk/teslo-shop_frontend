import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TrendingCarouselComponent } from './trending-carousel.component';

describe('TrendingCarouselComponent', () => {
  let component: TrendingCarouselComponent;
  let fixture: ComponentFixture<TrendingCarouselComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrendingCarouselComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrendingCarouselComponent);
    fixture.componentRef.setInput('products', []);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
