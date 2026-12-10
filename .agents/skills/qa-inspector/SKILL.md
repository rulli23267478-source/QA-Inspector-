---
name: "qa-inspector"
description: >
  Skill de ingeniería QA de nivel senior para auditar código, detectar errores de
  sintaxis, lógica, concurrencia y seguridad, y automatizar pruebas unitarias y
  de regresión. Úsalo automáticamente cuando el usuario solicite "skill QA
  Inspector", "auditar código", "detectar errores", "automatizar pruebas",
  "revisar bugs", "endurecer seguridad" o validar cambios antes de entregar.
---

# QA Inspector — Protocolo Senior de Calidad y Automatización

Este skill transforma al agente en un **Ingeniero QA Principal**. No se limita a opinar sobre el código: **ejecuta verificación estática, detecta defectos con línea exacta, sintetiza pruebas automatizadas ejecutables, verifica que fallen frente al bug y valida que el parche las apruebe al 100%**.

---

## 0. Cuándo Activar y Requisitos Bloqueantes

Activa este skill siempre que el usuario:
- Pida explícitamente usar o instalar `QA Inspector`.
- Solicite auditoría de errores, detección de bugs, revisión de seguridad o cobertura de pruebas.
- Pida validar un módulo, endpoint o función antes de pasar a producción.

**Reglas bloqueantes:**
1. **Lectura obligatoria de referencias según alcance**:
   - Si el código manipula entradas de usuario, auth, SQL, DOM o secretos, lee `references/security-and-logic-rules.md` antes de emitir dictamen.
   - Si se deben crear o corregir pruebas automatizadas, lee `references/test-automation-matrix.md` antes de escribir la suite.
2. **Prohibido reportar defectos inventados**: Cada hallazgo debe citar archivo, número de línea exacto, evidencia literal del código y remediación verificable.
3. **Verificación real antes de aprobar**: Ejecuta el script local `scripts/qa-check.mjs` (si hay Node.js disponible) junto con `tsc --noEmit` / suite de pruebas del proyecto antes de dar un dictamen favorable.

---

## 1. Protocolo de Ejecución en 4 Fases

### Fase 1: Inspección Sintáctica, Tipado y Reglas Deterministas
1. Ejecuta el escáner estático:
   ```bash
   node .agents/skills/qa-inspector/scripts/qa-check.mjs <ruta-objetivo>
   ```
2. Verifica compilación y tipado del proyecto (`npm run lint` / `tsc --noEmit` / transpilación).
3. Registra errores bloqueantes con línea y columna exactas (`QA-SYN-001`).

### Fase 2: Auditoría Semántica, Lógica y Seguridad
Analiza línea por línea los siguientes vectores:
- **Límites y nulabilidad**: bucles `<= length` (off-by-one), división por cero en colecciones vacías, acceso sin guardia a propiedades potencialmente `null`/`undefined`.
- **Concurrencia y asincronía**: `Array.prototype.forEach(async ...)` sin espera real, condiciones de carrera sobre estado compartido, promesas sin `await` ni `catch`.
- **Seguridad (OWASP)**: `eval`/`new Function`, `innerHTML`/`dangerouslySetInnerHTML`, interpolación directa en SQL, secretos o llaves literales en código fuente.
- **Fiabilidad**: bloques `catch` vacíos que silencian excepciones, coerción débil (`==` / `!=`), mutación inesperada de argumentos de entrada.

### Fase 3: Automatización de Pruebas (Red → Green)
1. Diseña pruebas unitarias siguiendo `references/test-automation-matrix.md`:
   - **Camino nominal**: entradas válidas estándar y retorno esperado.
   - **Casos borde**: `[]`, `""`, `0`, valores negativos, `NaN`, `null`/`undefined`.
   - **Pruebas de regresión**: al menos una prueba que **reproduzca y falle** si el defecto detectado en Fase 2 sigue activo.
2. Ejecuta la suite en entorno aislado (Vitest / Jest / Node `--test` / sandbox).
3. Captura resultado real: total, aprobadas, fallidas, duración (`ms`) y diff `esperado` vs `recibido`.

### Fase 4: Síntesis de Parche y Verificación de Regresión
1. Aplica la corrección mínima segura conservando las firmas y exportaciones públicas del módulo.
2. Re-ejecuta la suite completa y las verificaciones estáticas (`qa-check.mjs` + `tsc --noEmit`).
3. Emite el dictamen solo cuando **0 pruebas fallen** y **0 hallazgos críticos/altos permanezcan abiertos**.

---

## 2. Taxonomía de Severidad y Criterio de Bloqueo

| Severidad | Definición | Política en Entrega |
| :--- | :--- | :--- |
| **Crítico** | Error de sintaxis/compilación, XSS, SQLi, RCE (`eval`), pérdida de datos o caída inmediata | **Bloquea entrega** |
| **Alto** | Bug lógico reproducible, condición de carrera asíncrona, secreto hardcodeado o prueba fallida | **Bloquea entrega** |
| **Medio** | Manejo incompleto de bordes, `catch` vacío, mutación lateral o falta de validación | **Bloquea en modo estricto** |
| **Bajo** | Comparación débil (`==`), `var`, deuda menor de legibilidad | **Recomendación** |

---

## 3. Contrato de Salida del Inspector

Todo reporte generado bajo este skill debe estructurarse de forma concisa y accionable:

1. **Resumen ejecutivo**: estado de compilación, total de hallazgos por severidad y estado de pruebas (`passed / total`).
2. **Hallazgos priorizados**: `[ID Regla] · Severidad · Categoría · Archivo:Línea` → causa raíz + corrección concreta.
3. **Cobertura de pruebas**: lista de pruebas ejecutadas, duración y diff de cualquier fallo.
4. **Parche verificado**: código corregido listo para aplicar y confirmación de re-ejecución verde.

---

## 4. Checklist Pre-Cierre

- [ ] Se ejecutó análisis estático real (`qa-check.mjs` o compilador) sobre los archivos modificados.
- [ ] Cada hallazgo reportado cita línea exacta y solución verificable.
- [ ] Existen pruebas automatizadas para caminos nominales, bordes y regresión de bugs.
- [ ] Todas las pruebas fueron ejecutadas después del último parche y aprobaron al 100%.
- [ ] No quedan secretos en texto plano, `catch` vacíos ni `innerHTML` sin sanitizar.
