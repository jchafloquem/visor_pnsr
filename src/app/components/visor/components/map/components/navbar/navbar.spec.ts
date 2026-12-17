import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Navbar } from './navbar';

describe('Navbar', () => {
  let fixture: ComponentFixture<Navbar>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Navbar] });
    fixture = TestBed.createComponent(Navbar);
    fixture.detectChanges();
  });

  it('exporta el componente de barra de navegación', () => {
    expect(fixture.componentInstance).toBeDefined();
  });

  it('muestra la identidad completa de SIGEPIR en la cabecera', () => {
    const header = fixture.nativeElement.querySelector('header.navbar-shell') as HTMLElement;

    expect(header.getAttribute('aria-label')).toContain('SIGEPIR');
    expect(header.textContent).toContain('SIGEPIR');
    expect(header.textContent).toContain('Sistema Georreferenciado de Seguimiento');
    expect(header.textContent).toContain('de Proyectos de Inversión y Riesgos');
  });
});
