import { Component, computed, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ProductCarouselComponent } from '@products/components/product-carousel/product-carousel.component';
import { Gender, Product, Size } from '@products/interfaces/product.interface';
import { ProductsService } from '@products/services/products.service';
import { FormErrorLabelComponent } from '@shared/components/form-error-label/form-error-label.component';
import { firstValueFrom } from 'rxjs';
import { FormUtils } from '@utils/form-utils';

@Component({
  selector: 'product-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductCarouselComponent, ReactiveFormsModule, FormErrorLabelComponent],
  templateUrl: './product-details.component.html'
})
export class ProductDetailsComponent implements OnInit {

  product = input.required<Product>();
  tempImages = signal<string[]>([]); // Obtengo las imagenes temporales sin procesar.
  imageFileList: FileList | undefined = undefined; // Controlo la lista de imagenes procesadas.

  imageToUpload = computed(() => {
    const currentImages = [...this.product().images, ...this.tempImages()];
    return currentImages;
  })

  wasSaved = signal(false);
  fb = inject(FormBuilder);
  router = inject(Router);
  productsService = inject(ProductsService);

  ngOnInit(): void {
    this.setFormValue(this.product());

  }

  productForm = this.fb.group({
    title: ['', Validators.required],
    description: ['', Validators.required],
    slug: [
      '',
      [Validators.required, Validators.pattern(FormUtils.slugPattern)]
    ],
    price: [0, [Validators.required, Validators.min(0)]],
    stock: [0, [Validators.required, Validators.min(0)]],
    sizes: [['']],
    images: [[] as string[]],
    tags: [''],
    gender: [
      'men',
      [Validators.required, Validators.pattern(/men|women|kid|unisex/)],
    ],
  });

  sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

  async onSubmit() {
    if (this.productForm.invalid) {
      return;
    } else {
      const formValue = this.productForm.value;
      this.productForm.markAllAsTouched();

      const productLike: Partial<Product> = {
        title: formValue.title ?? '',
        description: formValue.description ?? '',
        slug: formValue.slug ?? '',
        price: formValue.price ?? 0,
        stock: formValue.stock ?? 0,
        sizes: (formValue.sizes ?? []) as Size[],
        images: formValue.images ?? [],
        gender: (formValue.gender ?? Gender.Men) as Gender,
        tags:
          typeof formValue.tags === 'string'
            ? formValue.tags
              ?.toLowerCase()
              .split(',')
              .map((tag) => tag.trim())
            : [],
      };

      // Logica para crear un nuevo producto.
      if (this.product().id === 'new') {
          const product = await firstValueFrom(
            this.productsService.createProduct(productLike, this.imageFileList)
          );
          this.router.navigate(['/admin/products', product.id]);
      } else { // Logica para actualizar un producto existente.
          await firstValueFrom(
            this.productsService.updateProduct(this.product().id, productLike, this.imageFileList)
          );
      }
      this.wasSaved.set(true);
      setTimeout(() => {
        this.wasSaved.set(false);
      }, 2000);
      this.productForm.reset(this.toFormValue(this.product()));
    }
  }

  onSizeClicked(size: string) {
    const currentSizes = this.productForm.value.sizes ?? [];

    if (currentSizes.includes(size)) {
      currentSizes.splice(currentSizes.indexOf(size), 1);
    } else { currentSizes.push(size); }

    this.productForm.patchValue({ sizes: currentSizes });
  }

  setFormValue(formLike: Product) {
    this.productForm.reset(this.toFormValue(formLike));
  }

  /** Maps a Product to the shape of the form (tags are edited as a comma separated string). */
  private toFormValue(product: Product) {
    return { ...product, tags: product.tags?.join(', ') ?? '' };
  }

  // Manejo de las imagenes.
  onFilesSelected(event: Event) {
    if (!event) return;

    const fileList = (event.target as HTMLInputElement).files;
    this.imageFileList = fileList ?? undefined;

    if (fileList && fileList.length < 5) {
      /* alert('No se pueden seleccionar más de 5 imágenes'); */
      const imageUrlss = Array.from(fileList).map((file) => URL.createObjectURL(file));
      this.tempImages.set(imageUrlss);

      return;
    }
  }
}
