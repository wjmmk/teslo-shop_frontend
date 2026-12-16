import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Product } from '@products/interfaces/product.interface';
import { ProductImagePipe } from '@products/pipes/product-image.pipe';
import { ProductsCartService } from '@products/services/products-cart.service';


@Component({
  selector: 'shopping-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, NgOptimizedImage, ProductImagePipe],
  templateUrl: './shopping-cart.component.html',
  styleUrl: './shopping-cart.component.css'
})
export class ShoppingCartComponent {
  productsCartService = inject(ProductsCartService);
  products = this.productsCartService.products;
  isOpen = this.productsCartService.isCartOpen;

  constructor(private router: Router) { }

  removeProduct(product: Product) {
    //console.log('Producto eliminado del carrito: ', product);
    this.productsCartService.removeProduct(product.id);
  }

  closeCart() {
    this.productsCartService.closeCart();
    /* this.router.navigate(['/']); */
  }

  checkout() {
    this.router.navigate(['/payment']);
  }
}
