import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { NavbarComponent } from "../../../store/components/navbar/navbar.component";
import { FooterComponent } from "../../../store/components/footer/footer.component";

@Component({
  selector: 'auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, NavbarComponent, FooterComponent],
  templateUrl: './auth-layout.component.html',
})
export class AuthLayoutComponent { }
