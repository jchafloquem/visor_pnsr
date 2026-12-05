import { CommonModule } from '@angular/common';
import { Component, computed, EventEmitter, inject, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PnsrApiService } from '../../../../../../services/pnsr-api.service';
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
  readonly loaded = this.pnsrMap.hasLoaded;
  @Output() located = new EventEmitter<void>();
  readonly selectedProjectName = signal<string | null>(null);

  readonly departments = computed(() => this.uniqueValues((item) => item.project.depa));
  readonly provinces = computed(() => this.uniqueValues((item) => item.project.prov));
  readonly districts = computed(() => this.uniqueValues((item) => item.project.dist));
  readonly years = computed(() => this.uniqueValues((item) => item.project.anio));
  readonly searchResults = computed(() => this.pnsrMap.filteredProjects().slice(0, 8));
  readonly nameSuggestions = computed(() => {
    const query = this.pnsrMap.filters().nomProyecto.trim();
    if (query.length < 3 || this.selectedProjectName() === query) return [];
    return this.pnsrMap.filteredProjects().slice(0, 8);
  });

  async loadProjects(): Promise<void> {
    if (this.loaded()) this.api.clearCache();
    try {
      await this.pnsrMap.load();
    } catch {
      return;
    }
  }

  setFilter(field: 'depa' | 'prov' | 'dist' | 'anio' | 'nomProyecto' | 'search', value: string): void {
    if (!value.trim()) this.pnsrMap.closePopup();
    this.pnsrMap.setFilters({ [field]: value });
  }

  setProjectName(value: string): void {
    this.selectedProjectName.set(null);
    this.setFilter('nomProyecto', value);
  }

  selectProjectName(name: string): void {
    this.pnsrMap.setFilters({ nomProyecto: name });
    this.selectedProjectName.set(name);
  }

  clearFilters(): void {
    this.selectedProjectName.set(null);
    this.pnsrMap.closePopup();
    this.pnsrMap.setFilters({ depa: '', prov: '', dist: '', anio: '', nomProyecto: '', search: '' });
  }

  locateProject(project: PnsrPositionedProject): void {
    this.pnsrMap.locateProject(project);
    this.located.emit();
  }

  private uniqueValues(getValue: (item: PnsrPositionedProject) => unknown): string[] {
    return [...new Set(this.pnsrMap.projects()
      .map(getValue)
      .filter((value): value is string | number => value !== null && value !== undefined && String(value).trim() !== '')
      .map((value) => String(value)))]
      .sort((a, b) => a.localeCompare(b, 'es'));
  }
}
