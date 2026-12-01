import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Bienvenido } from './bienvenido';

describe('Bienvenido', () => {
  let component: Bienvenido;
  let fixture: ComponentFixture<Bienvenido>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Bienvenido],
    });
    fixture = TestBed.createComponent(Bienvenido);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should disable reports alongside repository and metadata', () => {
    expect(component.estaDeshabilitado('REPORTES')).toBe(true);
    expect(component.estaDeshabilitado('REPOSITORIO')).toBe(true);
    expect(component.estaDeshabilitado('METADATA')).toBe(true);
    expect(component.estaDeshabilitado('VISOR')).toBe(false);
  });

  it('renders vector icons for every quick-access card and the tour action', () => {
    const icons = fixture.nativeElement.querySelectorAll('.module-card svg.access-icon');

    expect(icons).toHaveLength(component.botones.length);
    expect(fixture.nativeElement.querySelector('.tour-card svg.tour-icon')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.module-card img.access-icon')).toHaveLength(0);
  });
});
