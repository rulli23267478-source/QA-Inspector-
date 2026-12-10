# Catálogo de Reglas de Seguridad, Lógica y Fiabilidad

Referencia técnica del Skill `qa-inspector` para auditar código TypeScript y JavaScript antes de aprobar cambios.

## 1. Seguridad Aplicativa (OWASP)

| Regla | Severidad | Patrón de Riesgo | Remediación Estándar |
| :--- | :--- | :--- | :--- |
| `QA-SEC-001` | Crítico | `eval(...)`, `new Function(...)`, `setTimeout(string)` | Reemplazar por tabla de despacho (`Map`/`Record`), parser dedicado o funciones tipadas. |
| `QA-SEC-002` | Crítico | `.innerHTML =`, `outerHTML =`, `dangerouslySetInnerHTML`, `document.write` | Usar `textContent`, bindings declarativos de React o sanitización estricta previa. |
| `QA-SEC-003` | Crítico | Interpolación `` `SELECT ... ${userInput}` `` en consultas SQL | Usar consultas parametrizadas (`$1`, `?`) u ORM con bindings seguros. |
| `QA-SEC-004` | Alto | Literales asignados a `apiKey`, `secret`, `password`, `token`, `privateKey` | Leer desde `process.env.*` en servidor; nunca exponer credenciales en cliente ni repositorio. |
| `QA-SEC-005` | Alto | Comparación de tokens/firmas con `==` o sin tiempo constante | Usar `===` y, para secretos/HMAC en backend, `crypto.timingSafeEqual`. |

## 2. Lógica, Límites y Concurrencia

| Regla | Severidad | Patrón de Riesgo | Remediación Estándar |
| :--- | :--- | :--- | :--- |
| `QA-LOG-001` | Alto | `array.forEach(async (x) => ...)` | Usar `for (const x of array)` si es secuencial o `await Promise.all(array.map(...))` si es paralelo. |
| `QA-LOG-002` | Bajo | Comparación abstracta `==` o `!=` (salvo `== null`) | Usar igualdad estricta `===` / `!==`. |
| `QA-LOG-003` | Alto | Bucles `for (let i = 0; i <= arr.length; i++)` | Corregir condición a `< arr.length` para evitar acceso `undefined` fuera de rango. |
| `QA-LOG-004` | Alto | División `total / items.length` sin validar `items.length === 0` | Retornar `0` o lanzar error explícito antes de dividir por cero (`NaN` / `Infinity`). |
| `QA-LOG-005` | Medio | Descuentos/cantidades sin acotar rango (`< 0` o `> 100`) | Validar invariantes de dominio al inicio de la función (`RangeError` / retorno controlado). |

## 3. Fiabilidad y Mantenibilidad

| Regla | Severidad | Patrón de Riesgo | Remediación Estándar |
| :--- | :--- | :--- | :--- |
| `QA-REL-001` | Medio | `catch (err) {}` vacío | Registrar el error con contexto, devolver estado de fallo tipado o relanzar. |
| `QA-REL-002` | Bajo | Declaración con `var` | Reemplazar por `const` (por defecto) o `let` (si requiere reasignación). |
| `QA-REL-003` | Medio | `JSON.parse(input)` sin `try/catch` en fronteras de entrada | Envolver en `try/catch` y validar estructura resultante antes de castear tipos. |
