import type { SkillConfig } from '../types/qa';

const STACK_LABELS: Record<SkillConfig['targetStack'], string> = {
  'typescript-react': 'TypeScript + React + Vite',
  'node-express': 'Node.js + Express + APIs REST',
  'fullstack-web': 'Full-Stack TypeScript (React + Express)',
  'generic-js': 'JavaScript / Node.js Multipropósito',
};

const STRICTNESS_LABELS: Record<SkillConfig['strictness'], string> = {
  standard: 'Estándar (bloquea errores críticos y altos)',
  strict: 'Estricto (bloquea críticos, altos y cobertura incompleta)',
  paranoid: 'Cero Tolerancia (bloquea cualquier hallazgo o falta de aserciones borde)',
};

export function getSkillSlug(skillName: string): string {
  return (
    skillName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'qa-inspector'
  );
}

export function buildSkillMarkdown(config: SkillConfig): string {
  const slug = getSkillSlug(config.skillName);
  const activeSections: string[] = [];

  if (config.capabilities.staticAnalysis) {
    activeSections.push(
      `- **Análisis Estático y Tipos**: Verifica compilación sin errores sintácticos, igualdad estricta (\`===\`), eliminación de \`var\`, ausencia de bloques \`catch\` vacíos y control de nulabilidad.`
    );
  }
  if (config.capabilities.securityAudit) {
    activeSections.push(
      `- **Auditoría de Seguridad (OWASP)**: Detecta ejecución dinámica (\`eval\`, \`new Function\`), superficies XSS (\`innerHTML\`, \`dangerouslySetInnerHTML\`), interpolación SQL sin parametrizar y secretos hardcodeados.`
    );
  }
  if (config.capabilities.unitTestAutomation) {
    activeSections.push(
      `- **Automatización de Pruebas Unitarias**: Genera y ejecuta suites deterministas (\`describe\`, \`it\`, \`expect\`) validando caminos nominales, errores controlados y contratos de retorno.`
    );
  }
  if (config.capabilities.edgeCaseFuzzing) {
    activeSections.push(
      `- **Detección de Casos Borde**: Prueba explícitamente arreglos vacíos, valores límite (\`0\`, negativos, \`NaN\`, \`Infinity\`), entradas \`null\`/\`undefined\` y condiciones de carrera en promesas.`
    );
  }
  if (config.capabilities.autoFixPatch) {
    activeSections.push(
      `- **Síntesis de Parche Seguro**: Propone código corregido preservando las firmas exportadas para permitir verificación inmediata sin romper consumidores.`
    );
  }
  if (config.capabilities.regressionGuard) {
    activeSections.push(
      `- **Guardia de Regresión**: Exige al menos una prueba de regresión por cada defecto corregido antes de emitir dictamen favorable.`
    );
  }

  const customBlock = config.customRules.trim()
    ? `\n### Reglas Específicas del Equipo\n\n${config.customRules
        .trim()
        .split('\n')
        .map((line) => (line.trim().startsWith('-') ? line.trim() : `- ${line.trim()}`))
        .join('\n')}\n`
    : '';

  return `---
name: "${slug}"
description: >
  Skill de ingeniería QA de nivel senior para ${STACK_LABELS[config.targetStack]}.
  Detecta errores sintácticos, fallos de lógica, condiciones de carrera,
  vulnerabilidades de seguridad y automatiza pruebas unitarias y de regresión.
  Actívalo automáticamente cuando el usuario solicite "skill ${config.skillName}",
  "auditar código", "detectar errores" o "automatizar pruebas".
---

# ${config.skillName} — Protocolo Senior de Calidad y Automatización

Skill especializado para entornos **${STACK_LABELS[config.targetStack]}** bajo política **${STRICTNESS_LABELS[config.strictness]}**.

## 0. Requisitos Bloqueantes de Activación

1. **Lectura de referencias**:
   - Ante entradas externas, SQL, DOM o secretos, leer \`references/security-and-logic-rules.md\`.
   - Al generar o reparar suites de prueba, leer \`references/test-automation-matrix.md\`.
2. **Evidencia exacta**: Cada hallazgo debe citar archivo, número de línea exacto y remediación concreta.
3. **Verificación real**: Ejecutar \`scripts/qa-check.mjs\` y la suite de pruebas antes de aprobar cambios.

## Capacidades Activas

${activeSections.join('\n')}
${customBlock}
## Protocolo Obligatorio de Inspección (4 Fases)

### Fase 1: Verificación Sintáctica y Escaneo Estático
1. Ejecuta el escáner determinista del skill:
   \`\`\`bash
   node .agents/skills/${slug}/scripts/qa-check.mjs <ruta-objetivo> ${config.strictness === 'standard' ? '' : '--strict'}
   \`\`\`
2. Valida tipos y compilación (\`tsc --noEmit\` / transpilador).

### Fase 2: Auditoría Semántica, Lógica y Seguridad
1. Revisa límites de bucle (\`< length\` vs \`<= length\`), divisiones por cero y nulabilidad.
2. Verifica promesas sin espera (\`forEach(async ...)\`), condiciones de carrera y manejo de excepciones.
3. Audita vectores OWASP (\`QA-SEC-001\` a \`QA-SEC-005\`).

### Fase 3: Automatización y Ejecución de Pruebas (Red → Green)
1. Genera pruebas unitarias cubriendo camino nominal, casos borde y regresión de los defectos hallados.
2. Ejecuta la suite en entorno aislado (\`sandbox\`) capturando \`expected\` vs \`actual\`.

### Fase 4: Verificación de Parche y Dictamen
1. Aplica el código corregido conservando las exportaciones públicas.
2. Re-ejecuta \`qa-check.mjs\` y la suite completa hasta obtener 100% de pruebas aprobadas.

## Taxonomía de Severidad y Criterio de Bloqueo

| Severidad | Criterio | Acción en Pipeline |
| :--- | :--- | :--- |
| **Crítico** | Error de compilación, XSS, SQLi, \`eval\`, pérdida de datos o caída en runtime | **Bloquea entrega** |
| **Alto** | Bug lógico reproducible, race condition o secreto expuesto | **Bloquea entrega** |
| **Medio** | Manejo incompleto de bordes, \`catch\` vacío o degradación | ${config.strictness === 'standard' ? 'Advertencia documentada' : '**Bloquea entrega**'} |
| **Bajo** | Estilo defensivo, \`var\` o comparación no estricta | ${config.strictness === 'paranoid' ? '**Bloquea entrega**' : 'Recomendación'} |

## Contrato de Salida del Inspector

- **Resumen ejecutivo** del estado de compilación, hallazgos por severidad y cobertura.
- **Hallazgos priorizados** (\`ruleId\`, \`severity\`, \`line\`, \`description\`, \`suggestion\`).
- **Resultados de pruebas** (\`passed / total\`, \`durationMs\`, diffs de aserciones).
- **Parche verificado** con re-ejecución en verde.
`;
}

function toUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text.replace(/\r\n/g, '\n'));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function buildInstallScriptSh(
  slug: string,
  files: Record<string, string>
): string {
  const mkDelimiter = (idx: number) => `EOF_QA_INSPECTOR_FILE_${idx}`;
  const blocks = Object.entries(files)
    .map(([relPath, content], idx) => {
      const delim = mkDelimiter(idx + 1);
      const normalized = content.replace(/\r\n/g, '\n');
      const safeContent = normalized.endsWith('\n') ? normalized : `${normalized}\n`;
      return `mkdir -p "$TARGET_DIR/$(dirname "${relPath}")"
cat << '${delim}' > "$TARGET_DIR/${relPath}"
${safeContent}${delim}`;
    })
    .join('\n\n');

  return `#!/usr/bin/env bash
set -euo pipefail

# Instalador automático del Skill "${slug}"
# Uso local (en tu proyecto): bash install-${slug}.sh
# Uso global (usuario):      bash install-${slug}.sh --global

if [[ "\${1:-}" == "--global" ]]; then
  BASE_DIR="\${HOME}/.agents/skills"
else
  BASE_DIR=".agents/skills"
fi

TARGET_DIR="\${BASE_DIR}/${slug}"
echo "Instalando Skill '${slug}' en: \$TARGET_DIR"

${blocks}

chmod +x "$TARGET_DIR/scripts/qa-check.mjs" 2>/dev/null || true

echo ""
echo "Instalación completada en: \$TARGET_DIR"
echo "Prueba el escáner ejecutando:"
echo "  node \$TARGET_DIR/scripts/qa-check.mjs src"
`;
}

export function buildInstallScriptPs1(
  slug: string,
  files: Record<string, string>
): string {
  const blocks = Object.entries(files)
    .map(([relPath, content]) => {
      const winRel = relPath.replace(/\//g, '\\');
      const b64 = toUtf8Base64(content);
      return `$filePath = Join-Path $TargetDir '${winRel}'
$parentDir = Split-Path -Parent $filePath
if (-not (Test-Path $parentDir)) { New-Item -ItemType Directory -Force -Path $parentDir | Out-Null }
$bytes = [System.Convert]::FromBase64String('${b64}')
[System.IO.File]::WriteAllBytes($filePath, $bytes)`;
    })
    .join('\n\n');

  return `# Instalador PowerShell para el Skill "${slug}"
param(
  [switch]$Global
)

$BaseDir = if ($Global) { Join-Path $HOME '.agents\\skills' } else { '.agents\\skills' }
$TargetDir = Join-Path $BaseDir '${slug}'

Write-Host "Instalando Skill '${slug}' en: $TargetDir"

${blocks}

Write-Host ""
Write-Host "Instalacion completada. Ejecuta:"
Write-Host "  node $TargetDir\\scripts\\qa-check.mjs src"
`;
}
