import { normalizePhone } from './phone';

describe('normalizePhone', () => {
  it('acepta móviles españoles sin prefijo', () => {
    expect(normalizePhone('612 34 56 78')).toBe('+34612345678');
  });

  it('acepta números con prefijo internacional', () => {
    expect(normalizePhone('+34 612-345-678')).toBe('+34612345678');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  });

  it('rechaza textos que no son teléfonos', () => {
    expect(normalizePhone('hola')).toBeNull();
    expect(normalizePhone('123')).toBeNull();
    expect(normalizePhone('')).toBeNull();
  });
});
