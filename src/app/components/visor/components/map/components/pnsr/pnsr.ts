import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PnsrApiService } from '../../../../../../services/pnsr-api.service';
import { PnsrAuthService } from '../../../../../../services/pnsr-auth.service';
import { PnsrMapService } from '../../../../../../services/pnsr-map.service';
import type { PnsrPositionedProject } from '../../../../../../services/pnsr.models';

@Component({
  selector: 'app-pnsr',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './pnsr.html',
  styleUrl: './pnsr.css',
})
export class PnsrComponent {
  readonly pnsrMap = inject(PnsrMapService);
  readonly api = inject(PnsrApiService);
  readonly auth = inject(PnsrAuthService);
  readonly loaded = signal(false);

  readonly departments = computed(() => this.uniqueValues((item) => item.project.depa));
  readonly provinces = computed(() => this.uniqueValues((item) => item.project.prov));
  readonly districts = computed(() => this.uniqueValues((item) => item.project.dist));
  readonly years = computed(() => this.uniqueValues((item) => item.project.anio));

  async loadProjects(): Promise<void> {
    try {
      await this.pnsrMap.load();
      this.loaded.set(true);
    } catch {
      return;
    }
  }

  async authenticateAndLoad(): Promise<void> {
    this.api.error.set(null);
    try {
      await this.auth.login(this.usuario, this.clave);
      this.usuario = '';
      this.clave = '';
      await this.loadProjects();
    } catch {
      return;
    }
  }

  usuario = '';
  clave = '';

  setFilter(field: 'depa' | 'prov' | 'dist' | 'anio' | 'search', value: string): void {
    this.pnsrMap.setFilters({ [field]: value });
  }

  clearFilters(): void {
    this.pnsrMap.setFilters({ depa: '', prov: '', dist: '', anio: '', search: '' });
  }

  logout(): void {
    this.auth.logout();
    this.api.clearCache();
    this.api.error.set(null);
    this.pnsrMap.clear();
    this.loaded.set(false);
  }

  private uniqueValues(getValue: (item: PnsrPositionedProject) => unknown): string[] {
    return [...new Set(this.pnsrMap.projects()
      .map(getValue)
      .filter((value): value is string | number => value !== null && value !== undefined && String(value).trim() !== '')
      .map((value) => String(value)))]
      .sort((a, b) => a.localeCompare(b, 'es'));
  }
}
