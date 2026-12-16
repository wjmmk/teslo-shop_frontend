import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product } from '@products/interfaces/product.interface';
import { ProductImagePipe } from '@products/pipes/product-image.pipe';

@Component({
  selector: 'product-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, ProductImagePipe, RouterLink, CurrencyPipe],
  templateUrl: './product-table.component.html'
})
export class ProductTableComponent {
  products = input.required<Product[]>();
 }
