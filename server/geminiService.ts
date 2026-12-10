import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CodeFinding,
  CodeLanguage,
  GenerateTestsResponse,
  RecommendedTest,
  SkillConfig,
} from '../src/types/qa.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY no está configurada. Verifica el panel Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth or 400 validation errors
      if (/API_KEY_INVALID|PERMISSION_DENIED|400|403|404/i.test(msg)) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastError;
}

export interface AiInspectionPayload {
  summary: string;
  findings: CodeFinding[];
  fixedCode: string;
  recommendedTests: RecommendedTest[];
}

export async function inspectCodeWithGemini(params: {
  code: string;
  language: CodeLanguage;
  filename: string;
  staticFindings: CodeFinding[];
  rules: string[];
}): Promise<AiInspectionPayload> {
  const ai = getAiClient();

  const staticSummary =
    params.staticFindings.length > 0
      ? params.staticFindings
          .map((f) => `- [${f.ruleId}] Línea ${f.line}: ${f.title} (${f.description})`)
          .join('\n')
      : 'Ningún hallazgo del analizador sintáctico/estático base.';

  const prompt = `Analiza el siguiente archivo (${params.filename}, lenguaje: ${params.language}) como un ingeniero QA principal.
Enfoque solicitado: ${params.rules.join(', ') || 'lógica, seguridad, tipos, casos borde y rendimiento'}.

Hallazgos estáticos ya detectados (no los dupliques exactamente igual; enfócate en bugs de lógica, condiciones de carrera, manejo de null/undefined, errores de borde, vulnerabilidades semánticas y mejoras):
${staticSummary}

Código con números de línea:
${params.code
  .split('\n')
  .map((l, idx) => `${idx + 1}: ${l}`)
  .join('\n')}

Responde estrictamente en español con el esquema JSON solicitado.
Para "fixedCode", devuelve el código completo corregido manteniendo las exportaciones originales para que las pruebas sigan funcionando.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Eres un Inspector QA Senior experto en análisis estático, seguridad aplicativa y automatización de pruebas. Reporta únicamente defectos reales y verificables con números de línea exactos.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Resumen técnico conciso de la salud del código en español.',
            },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  severity: {
                    type: Type.STRING,
                    description: 'critical | high | medium | low',
                  },
                  category: {
                    type: Type.STRING,
                    description: 'syntax | logic | security | performance | types | reliability',
                  },
                  ruleId: {
                    type: Type.STRING,
                    description: 'Código identificador corto, ej. QA-LOG-101',
                  },
                  line: {
                    type: Type.INTEGER,
                    description: 'Número de línea exacto (1-indexed)',
                  },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  suggestion: { type: Type.STRING },
                  codeSnippet: { type: Type.STRING },
                },
                required: ['severity', 'category', 'ruleId', 'line', 'title', 'description', 'suggestion'],
              },
            },
            fixedCode: {
              type: Type.STRING,
              description: 'Código fuente completo con todos los errores corregidos.',
            },
            recommendedTests: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  target: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['name', 'target', 'rationale'],
              },
            },
          },
          required: ['summary', 'findings', 'fixedCode', 'recommendedTests'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    summary?: string;
    findings?: Array<{
      severity?: string;
      category?: string;
      ruleId?: string;
      line?: number;
      title?: string;
      description?: string;
      suggestion?: string;
      codeSnippet?: string;
    }>;
    fixedCode?: string;
    recommendedTests?: RecommendedTest[];
  };

  const normalizeSeverity = (s?: string): CodeFinding['severity'] => {
    if (s === 'critical' || s === 'high' || s === 'medium' || s === 'low') return s;
    return 'medium';
  };

  const normalizeCategory = (c?: string): CodeFinding['category'] => {
    if (
      c === 'syntax' ||
      c === 'logic' ||
      c === 'security' ||
      c === 'performance' ||
      c === 'types' ||
      c === 'reliability'
    ) {
      return c;
    }
    return 'logic';
  };

  const findings: CodeFinding[] = (parsed.findings ?? []).map((f, idx) => ({
    id: `ai-${idx + 1}-${f.line ?? 1}`,
    severity: normalizeSeverity(f.severity),
    category: normalizeCategory(f.category),
    source: 'ai',
    ruleId: f.ruleId || `QA-AI-${String(idx + 1).padStart(3, '0')}`,
    line: typeof f.line === 'number' && f.line > 0 ? f.line : 1,
    title: f.title || 'Hallazgo de calidad',
    description: f.description || '',
    suggestion: f.suggestion || '',
    codeSnippet: f.codeSnippet,
  }));

  return {
    summary: parsed.summary || 'Inspección completada.',
    findings,
    fixedCode: parsed.fixedCode || params.code,
    recommendedTests: parsed.recommendedTests ?? [],
  };
}

export async function generateTestsWithGemini(params: {
  code: string;
  language: CodeLanguage;
  filename: string;
  findings: CodeFinding[];
}): Promise<GenerateTestsResponse> {
  const ai = getAiClient();

  const findingsContext =
    params.findings.length > 0
      ? params.findings
          .map((f) => `- Línea ${f.line} [${f.severity}]: ${f.title} -> ${f.description}`)
          .join('\n')
      : 'Sin hallazgos previos; cubre casos nominales y casos borde.';

  const prompt = `Genera una suite completa de pruebas automatizadas ejecutables para el archivo "${params.filename}" (${params.language}).

Reglas estrictas del entorno de ejecución (sandbox):
1. NO importes librerías externas (ni vitest, ni jest, ni node:assert). Las funciones \`describe\`, \`it\`, \`test\`, \`beforeEach\` y \`expect\` ya están disponibles de forma global, al igual que las funciones exportadas del módulo bajo prueba (o puedes usar \`const mod = require('./target');\`).
2. Matchers disponibles en \`expect(valor)\`: \`.toBe()\`, \`.toEqual()\`, \`.toStrictEqual()\`, \`.toBeCloseTo()\`, \`.toBeTruthy()\`, \`.toBeFalsy()\`, \`.toBeNull()\`, \`.toBeUndefined()\`, \`.toBeDefined()\`, \`.toBeGreaterThan()\`, \`.toBeLessThan()\`, \`.toContain()\`, \`.toHaveLength()\`, \`.toMatch()\`, \`.toHaveProperty()\`, \`.toThrow()\`, \`.not.*\`, \`.resolves.*\`, \`.rejects.toThrow()\`.
3. Incluye pruebas que verifiquen el comportamiento nominal Y pruebas de regresión específicas que fallen si los bugs detectados siguen presentes (por ejemplo, entradas nulas, arrays vacíos, valores negativos, casos de borde o inyección).
4. Escribe los títulos de \`describe\` e \`it\` en español claro.

Hallazgos detectados a cubrir con pruebas:
${findingsContext}

Código bajo prueba:
${params.code}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Genera pruebas unitarias limpias, deterministas y listas para ejecutarse en el sandbox integrado usando describe, it y expect.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            testCode: {
              type: Type.STRING,
              description: 'Código fuente completo de la suite de pruebas.',
            },
            testCountEstimate: {
              type: Type.INTEGER,
              description: 'Cantidad de casos it/test incluidos.',
            },
            rationale: {
              type: Type.STRING,
              description: 'Breve explicación de la cobertura generada en español.',
            },
          },
          required: ['testCode', 'testCountEstimate', 'rationale'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Partial<GenerateTestsResponse>;
  return {
    testCode: parsed.testCode || '// No se pudo generar código de prueba.',
    testCountEstimate: parsed.testCountEstimate ?? 0,
    rationale: parsed.rationale || 'Suite generada automáticamente.',
  };
}

export async function generateSkillMarkdownWithGemini(
  config: SkillConfig
): Promise<string> {
  const ai = getAiClient();

  const enabledList = Object.entries(config.capabilities)
    .filter(([, enabled]) => enabled)
    .map(([key]) => key)
    .join(', ');

  const slug =
    config.skillName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'qa-inspector';

  const prompt = `Redacta un archivo SKILL.md completo, profesional y accionable en español (con frontmatter YAML estándar \`name: "${slug}"\` y \`description\`) para el skill "${config.skillName}".

Configuración solicitada:
- Slug del skill: ${slug}
- Stack objetivo: ${config.targetStack}
- Nivel de rigor: ${config.strictness}
- Capacidades activas: ${enabledList}
- Reglas personalizadas del equipo: ${config.customRules || 'Ninguna adicional'}

El SKILL.md debe incluir obligatoriamente:
1. Frontmatter YAML válido (\`---\nname: "${slug}"\ndescription: >\n  ...\n---\`) que especifique cuándo activar el skill (incluyendo cuando el usuario pida "skill ${config.skillName}").
2. Requisitos bloqueantes que indiquen leer \`references/security-and-logic-rules.md\` y \`references/test-automation-matrix.md\` antes de emitir dictamen, y ejecutar \`node .agents/skills/${slug}/scripts/qa-check.mjs <ruta>\`.
3. Protocolo obligatorio de inspección en 4 fases (Análisis estático/tipos, Auditoría de seguridad y edge cases, Generación/ejecución de pruebas Red→Green y Verificación de parche).
4. Taxonomía de severidad (Crítico, Alto, Medio, Bajo) con criterios de bloqueo en CI/CD.
5. Contrato de reporte estructurado y checklist previo a aprobar cambios.
Devuelve únicamente el contenido Markdown puro del SKILL.md, sin bloques de código \`\`\`markdown envolventes.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Eres arquitecto de herramientas de calidad de software. Escribe especificaciones SKILL.md claras, concisas y listas para ser consumidas por agentes autónomos de código.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  let text = (response.text ?? '').trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();
  }
  return text;
}
