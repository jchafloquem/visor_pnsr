import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

import { UbicacionCoordenadas } from './coordenadas';

describe('UbicacionCoordenadas', () => {
  let component: UbicacionCoordenadas;
  let fixture: ComponentFixture<UbicacionCoordenadas>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UbicacionCoordenadas],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(UbicacionCoordenadas);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('allows valid geographic coordinates outside the former district coverage', () => {
    component.latitud = -15;
    component.longitud = -70;
    const navigate = vi.spyOn(component, 'irACoordenada');

    component.buscarPorCoordGeograficas();

    expect(navigate).toHaveBeenCalledOnce();
    expect(component.errorMensaje).toBeNull();
  });
});
