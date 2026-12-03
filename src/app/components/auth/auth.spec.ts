// Scaffolding CLI obsoleto: reemplazar por pruebas de integración al retomar
// la cobertura del módulo de bienvenida.
import Auth from './auth';

describe('Auth', () => {
  it('exporta el componente raíz de autenticación', () => {
    expect(Auth).toBeDefined();
  });
});
