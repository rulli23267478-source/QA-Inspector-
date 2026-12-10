# Matriz de Automatización de Pruebas (QA Inspector)

Guía de diseño de suites deterministas para el Skill `qa-inspector`.

## 1. Estructura Obligatoria (Arrange · Act · Assert)

Cada caso `it(...)` debe probar **una única responsabilidad** con entradas explícitas y aserciones precisas:

```ts
describe('NombreDelModulo', () => {
  it('calcula el caso nominal con entradas válidas', () => {
    // Arrange
    const items = [{ price: 100, qty: 2 }];
    // Act
    const result = calculateTotal(items, 10);
    // Assert
    expect(result.total).toBeCloseTo(180, 2);
  });
});
```

## 2. Cobertura Mínima Exigida por Unidad

1. **Camino nominal (Happy Path)**: verifica el comportamiento esperado con datos válidos representativos.
2. **Fronteras numéricas y colecciones vacías**:
   - Arreglos vacíos `[]`
   - Cadenas vacías `""` o con espacios `"   "`
   - Cero `0`, negativos `-1`, porcentajes `100` y `> 100`
   - Precisión decimal (`toBeCloseTo` en cálculos monetarios)
3. **Validación de errores y contratos defensivos**:
   - Entradas inválidas deben lanzar errores tipados (`expect(() => fn(bad)).toThrow(RangeError)`).
   - Promesas rechazadas deben verificarse con `await expect(asyncFn()).rejects.toThrow(...)`.
4. **Regresión de seguridad**:
   - Cadenas con payloads XSS (`<script>`) deben salir escapadas o rechazadas.
   - Entradas tipo SQLi (`' OR '1'='1`) no deben alterar la estructura de consulta.
5. **Concurrencia y asincronía**:
   - Verifica que funciones `async` no retornen antes de completar todas las operaciones internas.

## 3. Reglas de Determinismo

- Prohibido depender de reloj real no controlado (`Date.now()` sin inyección), red externa o aleatoriedad sin semilla en pruebas unitarias.
- Inyectar dependencias de tiempo o workers mediante parámetros opcionales para pruebas rápidas (< 50ms por caso).
- Toda corrección de bug debe quedar respaldada por una prueba que **fallaba antes del parche** y **pasa después del parche**.
