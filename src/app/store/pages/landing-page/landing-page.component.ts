import { NgOptimizedImage } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import { ProductsService } from '@products/services/products.service';
import { timer } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { TrendingCarouselComponent } from './components/trending-carousel/trending-carousel.component';

@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, NgOptimizedImage, TrendingCarouselComponent],
  templateUrl: './landing-page.component.html',
  styles: [`
    :host {
      display: block;
      position: relative;
    }
    .video-bg {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      background-color: #000;
    }
  `]
})
export class LandingPageComponent {
  productsService = inject(ProductsService);

  readonly productsResource = rxResource({
    loader: () => {
      // Fetch more products to make the carousel interesting (e.g., 8 instead of 4)
      return timer(0).pipe(
        switchMap(() => this.productsService.getAllProducts({ limit: 8, offset: 0 }))
      );
    }
  });
}
