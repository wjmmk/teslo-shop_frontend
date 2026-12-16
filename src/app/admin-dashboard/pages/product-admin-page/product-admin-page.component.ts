import { Component, effect, inject, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ProductsService } from '@products/services/products.service';
import { map } from 'rxjs';
import { ProductDetailsComponent } from './product-details/product-details.component';


@Component({
  selector: 'product-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductDetailsComponent],
  templateUrl: './product-admin-page.component.html'
})
export class ProductAdminPageComponent {
  activatedRoute = inject(ActivatedRoute);
  productsService = inject(ProductsService);
  router = inject(Router);

  productId = toSignal(
    this.activatedRoute.params.pipe(
      map(params => params['id'])
    )
  );

  // Traemos la informacion del producto por id y se le pasa al Componente Product-Details.
  // Se puede usar el rxResource para manejar el estado de carga y error.
  productResource = rxResource({
    request: () => ({ id: this.productId() }),
    loader: ({ request }) => {
      return this.productsService.getProductById(request.id);
    }
  });

  // Sacar de la ruta si el id no existe.
  redirectEffect = effect(() => {
    if(this.productResource.error()) {
      this.router.navigate(['/admin/products']);
      return;
    }
  })
}
