import { Component, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './about.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './about.css',
})
export class About {
  currentYear: number = new Date().getFullYear();
  onLogin(): void {
    console.log('Iniciar sesión');
  }
  onGuestAccess(): void {
    console.log('Consulta como invitado');
  }
}
