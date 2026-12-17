import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Manual } from './manual';

describe('Manual', () => {
  let component: Manual;
  let fixture: ComponentFixture<Manual>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Manual] });
    fixture = TestBed.createComponent(Manual);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('presenta el recorrido de pantalla y explica dónde están sus zonas', () => {
    expect(fixture.nativeElement.textContent).toContain('Manual de SIGEPIR');
    expect(fixture.nativeElement.textContent).toContain('Barra vertical del borde izquierdo');
    expect(fixture.nativeElement.textContent).toContain('Barra flotante del borde inferior');
    expect(fixture.nativeElement.querySelector('.screen-map')).not.toBeNull();
  });

  it('navega por las áreas y registra secciones revisadas', () => {
    component.nextSection();
    expect(component.activeSection()).toBe('locate');

    component.markCurrentSectionReviewed();
    expect(component.reviewedSectionCount()).toBe(1);
    expect(component.sectionProgress()).toBe(25);

    component.previousSection();
    expect(component.activeSection()).toBe('screen');
  });

  it('busca herramientas por nombre, ubicación o función y abre el resultado', () => {
    component.setSearchQuery('CCPP');
    const projectEntry = component.searchResults().find(entry => entry.id === 'projects');

    expect(projectEntry?.title).toBe('Proyectos PNSR');
    expect(projectEntry?.location).toContain('Menú izquierdo');

    component.selectEntry(projectEntry!);
    expect(component.activeSection()).toBe('locate');
    expect(component.selectedEntry().id).toBe('projects');
    expect(component.searchQuery()).toBe('');
  });

  it('encuentra términos sin acentos y permite seleccionar herramientas', () => {
    component.setSearchQuery('busqueda por coordenadas');
    const coordinateEntry = component.searchResults().find(entry => entry.id === 'coordinate-search');

    expect(coordinateEntry).toBeDefined();
    component.selectEntry(coordinateEntry!);
    expect(component.selectedEntry().purpose).toContain('latitud y longitud');
  });
});
