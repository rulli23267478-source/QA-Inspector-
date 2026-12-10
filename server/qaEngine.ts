import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import type {
  CodeFinding,
  CodeLanguage,
  RunTestsResponse,
  TestCaseResult,
} from '../src/types/qa.ts';

interface TranspileResult {
  ok: boolean;
  code?: string;
  error?: {
    message: string;
    line: number;
    column: number;
    snippet?: string;
  };
}

export async function transpileCode(
  source: string,
  language: CodeLanguage,
  filename = 'module.ts'
): Promise<TranspileResult> {
  try {
    const esbuild = await import('esbuild');
    const loader = language === 'typescript' ? 'tsx' : 'jsx';
    const result = await esbuild.transform(source, {
      loader,
      format: 'cjs',
      target: 'node22',
      sourcefile: filename,
    });
    return { ok: true, code: result.code };
  } catch (err: unknown) {
    const e = err as {
      errors?: Array<{
        text: string;
        location?: { line?: number; column?: number; lineText?: string };
      }>;
      message?: string;
    };
    const first = e?.errors?.[0];
    if (first) {
      return {
        ok: false,
        error: {
          message: first.text,
          line: first.location?.line ?? 1,
          column: (first.location?.column ?? 0) + 1,
          snippet: first.location?.lineText,
        },
      };
    }
    return {
      ok: false,
      error: {
        message: e?.message || 'Error de compilación desconocido',
        line: 1,
        column: 1,
      },
    };
  }
}

interface StaticRule {
  ruleId: string;
  severity: CodeFinding['severity'];
  category: CodeFinding['category'];
  pattern: RegExp;
  title: string;
  description: string;
  suggestion: string;
  excludeCommentLines?: boolean;
}

const STATIC_RULES: StaticRule[] = [
  {
    ruleId: 'QA-SEC-001',
    severity: 'critical',
    category: 'security',
    pattern: /\b(eval|Function)\s*\(/,
    title: 'Ejecución dinámica de código (eval / Function)',
    description:
      'El uso de eval() o el constructor Function() permite inyección de código arbitrario si recibe datos externos.',
    suggestion:
      'Reemplaza la evaluación dinámica por funciones tipadas, tablas de despacho (Map/Record) o parsers seguros.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-SEC-002',
    severity: 'critical',
    category: 'security',
    pattern: /(\.innerHTML\s*=|dangerouslySetInnerHTML\s*:|document\.write\s*\()/,
    title: 'Superficie potencial de XSS en manipulación del DOM',
    description:
      'Asignar HTML sin sanitizar directamente al DOM expone la aplicación a ataques Cross-Site Scripting (XSS).',
    suggestion:
      'Usa textContent o enlaces seguros del framework, o sanitiza estrictamente el HTML antes de renderizar.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-SEC-003',
    severity: 'critical',
    category: 'security',
    pattern: /(SELECT|INSERT|UPDATE|DELETE)\b[^`"']*\$\{[^}]+\}/i,
    title: 'Posible inyección SQL por interpolación de cadenas',
    description:
      'Se detectó interpolación directa de variables (${...}) dentro de una consulta SQL.',
    suggestion:
      'Utiliza consultas parametrizadas o placeholders preparados ($1, ?) en lugar de interpolar strings.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-SEC-004',
    severity: 'high',
    category: 'security',
    pattern: /\b(apiKey|secret|password|token|privateKey)\s*[:=]\s*['"`][A-Za-z0-9_\-+=/.]{8,}['"`]/i,
    title: 'Posible credencial o secreto codificado en duro',
    description:
      'Se detectó una cadena literal asignada a un identificador sensible (apiKey, secret, password o token).',
    suggestion:
      'Mueve las credenciales a variables de entorno del servidor (process.env) y nunca las incluyas en el código fuente.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-REL-001',
    severity: 'medium',
    category: 'reliability',
    pattern: /catch\s*(\([^)]*\))?\s*\{\s*\}/,
    title: 'Bloque catch vacío silencia excepciones',
    description:
      'Capturar un error sin registrarlo, manejarlo ni relanzarlo oculta fallos críticos en producción.',
    suggestion:
      'Registra el error con contexto, retorna un estado de fallo explícito o propaga una excepción controlada.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-LOG-001',
    severity: 'medium',
    category: 'logic',
    pattern: /\.forEach\s*\(\s*async\b/,
    title: 'Async callback dentro de Array.prototype.forEach',
    description:
      'forEach no espera promesas; las operaciones asíncronas se ejecutan sin control de concurrencia ni propagación de errores.',
    suggestion:
      'Reemplaza forEach(async ...) por un bucle for...of secuencial o Promise.all(items.map(...)).',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-LOG-002',
    severity: 'low',
    category: 'logic',
    pattern: /[^!=<>]==[^=]|[^!]!=[^=]/,
    title: 'Comparación débil (== o !=)',
    description:
      'La igualdad abstracta realiza coerción implícita de tipos, produciendo resultados inesperados con 0, "", false o null.',
    suggestion:
      'Usa operadores de igualdad estricta (=== y !==) para evitar coerciones ambiguas.',
    excludeCommentLines: true,
  },
  {
    ruleId: 'QA-REL-002',
    severity: 'low',
    category: 'reliability',
    pattern: /\bvar\s+[a-zA-Z_$]/,
    title: 'Declaración con alcance de función (var)',
    description:
      'var ignora el alcance de bloque y sufre hoisting, facilitando bugs por reasignación accidental.',
    suggestion: 'Usa const por defecto o let cuando la variable requiera reasignación.',
    excludeCommentLines: true,
  },
];

export async function runStaticAnalysis(
  source: string,
  language: CodeLanguage,
  filename: string
): Promise<{ compiledOk: boolean; findings: CodeFinding[] }> {
  const findings: CodeFinding[] = [];
  const transpile = await transpileCode(source, language, filename);

  if (!transpile.ok && transpile.error) {
    findings.push({
      id: `static-syntax-${transpile.error.line}`,
      severity: 'critical',
      category: 'syntax',
      source: 'static',
      ruleId: 'QA-SYN-001',
      line: transpile.error.line,
      column: transpile.error.column,
      title: 'Error de sintaxis o compilación',
      description: transpile.error.message,
      suggestion:
        'Corrige la sintaxis en la línea señalada para permitir la compilación y ejecución de pruebas.',
      codeSnippet: transpile.error.snippet,
    });
  }

  const lines = source.split('\n');
  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    const isComment =
      trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*');

    for (const rule of STATIC_RULES) {
      if (rule.excludeCommentLines && isComment) continue;
      if (rule.pattern.test(rawLine)) {
        // Allow intentional `== null` / `!= null` check
        if (rule.ruleId === 'QA-LOG-002' && /[!=]=\s*null\b/.test(rawLine)) {
          continue;
        }
        findings.push({
          id: `static-${rule.ruleId}-${index + 1}`,
          severity: rule.severity,
          category: rule.category,
          source: 'static',
          ruleId: rule.ruleId,
          line: index + 1,
          title: rule.title,
          description: rule.description,
          suggestion: rule.suggestion,
          codeSnippet: trimmed.slice(0, 140),
        });
      }
    }
  });

  // Multi-line check: empty catch across newlines
  const emptyCatchMulti = /catch\s*(\([^)]*\))?\s*\{\s*\n\s*\}/g;
  let match: RegExpExecArray | null;
  while ((match = emptyCatchMulti.exec(source)) !== null) {
    const lineNum = source.slice(0, match.index).split('\n').length;
    const alreadyExists = findings.some(
      (f) => f.ruleId === 'QA-REL-001' && f.line === lineNum
    );
    if (!alreadyExists) {
      findings.push({
        id: `static-QA-REL-001-ml-${lineNum}`,
        severity: 'medium',
        category: 'reliability',
        source: 'static',
        ruleId: 'QA-REL-001',
        line: lineNum,
        title: 'Bloque catch vacío silencia excepciones',
        description:
          'Capturar un error sin registrarlo ni manejarlo oculta fallos de ejecución.',
        suggestion: 'Registra el error o propaga una respuesta de error controlada.',
        codeSnippet: 'catch (...) { }',
      });
    }
  }

  return {
    compiledOk: transpile.ok,
    findings,
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (a instanceof RegExp && b instanceof RegExp) {
    return a.source === b.source && a.flags === b.flags;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((val, i) => deepEqual(val, b[i]));
  }
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
  );
}

function formatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (typeof val === 'function') return `[Function ${val.name || 'anonymous'}]`;
  if (val instanceof Error) return `${val.name}: ${val.message}`;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

class QAAsssertionError extends Error {
  expected?: string;
  actual?: string;
  constructor(message: string, expected?: unknown, actual?: unknown) {
    super(message);
    this.name = 'AssertionError';
    if (expected !== undefined) this.expected = formatValue(expected);
    if (actual !== undefined) this.actual = formatValue(actual);
  }
}

function buildExpect() {
  const makeMatchers = (actual: unknown, inverted: boolean) => {
    const assertCond = (
      cond: boolean,
      msg: string,
      negMsg: string,
      expectedVal?: unknown
    ) => {
      const passed = inverted ? !cond : cond;
      if (!passed) {
        throw new QAAsssertionError(
          inverted ? negMsg : msg,
          expectedVal,
          actual
        );
      }
    };

    const matchers = {
      toBe(expected: unknown) {
        assertCond(
          Object.is(actual, expected),
          `Se esperaba ${formatValue(expected)}, pero se recibió ${formatValue(actual)}`,
          `No se esperaba recibir ${formatValue(expected)}`,
          expected
        );
      },
      toEqual(expected: unknown) {
        assertCond(
          deepEqual(actual, expected),
          `Los valores no son equivalentes. Esperado: ${formatValue(expected)}, Recibido: ${formatValue(actual)}`,
          `Se esperaba que los valores fueran distintos de ${formatValue(expected)}`,
          expected
        );
      },
      toStrictEqual(expected: unknown) {
        assertCond(
          deepEqual(actual, expected),
          `Desajuste estricto. Esperado: ${formatValue(expected)}, Recibido: ${formatValue(actual)}`,
          `Se esperaba que no coincidiera estrictamente con ${formatValue(expected)}`,
          expected
        );
      },
      toBeCloseTo(expected: number, precision = 2) {
        const diff = Math.abs(Number(actual) - expected);
        const tolerance = Math.pow(10, -precision) / 2;
        assertCond(
          typeof actual === 'number' && !Number.isNaN(actual) && diff < tolerance,
          `Se esperaba ${actual} cercano a ${expected} (precisión ${precision})`,
          `No se esperaba ${actual} tan cercano a ${expected}`,
          expected
        );
      },
      toBeTruthy() {
        assertCond(
          Boolean(actual),
          `Se esperaba un valor truthy, pero se recibió ${formatValue(actual)}`,
          `Se esperaba un valor falsy, pero se recibió ${formatValue(actual)}`,
          true
        );
      },
      toBeFalsy() {
        assertCond(
          !actual,
          `Se esperaba un valor falsy, pero se recibió ${formatValue(actual)}`,
          `Se esperaba un valor truthy, pero se recibió ${formatValue(actual)}`,
          false
        );
      },
      toBeNull() {
        assertCond(
          actual === null,
          `Se esperaba null, pero se recibió ${formatValue(actual)}`,
          `No se esperaba null`,
          null
        );
      },
      toBeUndefined() {
        assertCond(
          actual === undefined,
          `Se esperaba undefined, pero se recibió ${formatValue(actual)}`,
          `No se esperaba undefined`,
          undefined
        );
      },
      toBeDefined() {
        assertCond(
          actual !== undefined,
          `Se esperaba un valor definido, pero fue undefined`,
          `Se esperaba undefined, pero se recibió ${formatValue(actual)}`,
          'defined'
        );
      },
      toBeGreaterThan(expected: number) {
        assertCond(
          typeof actual === 'number' && actual > expected,
          `Se esperaba ${formatValue(actual)} > ${expected}`,
          `No se esperaba ${formatValue(actual)} > ${expected}`,
          `> ${expected}`
        );
      },
      toBeGreaterThanOrEqual(expected: number) {
        assertCond(
          typeof actual === 'number' && actual >= expected,
          `Se esperaba ${formatValue(actual)} >= ${expected}`,
          `No se esperaba ${formatValue(actual)} >= ${expected}`,
          `>= ${expected}`
        );
      },
      toBeLessThan(expected: number) {
        assertCond(
          typeof actual === 'number' && actual < expected,
          `Se esperaba ${formatValue(actual)} < ${expected}`,
          `No se esperaba ${formatValue(actual)} < ${expected}`,
          `< ${expected}`
        );
      },
      toBeLessThanOrEqual(expected: number) {
        assertCond(
          typeof actual === 'number' && actual <= expected,
          `Se esperaba ${formatValue(actual)} <= ${expected}`,
          `No se esperaba ${formatValue(actual)} <= ${expected}`,
          `<= ${expected}`
        );
      },
      toContain(item: unknown) {
        const contains =
          typeof actual === 'string'
            ? actual.includes(String(item))
            : Array.isArray(actual)
              ? actual.some((el) => deepEqual(el, item))
              : false;
        assertCond(
          contains,
          `Se esperaba que ${formatValue(actual)} contuviera ${formatValue(item)}`,
          `No se esperaba que ${formatValue(actual)} contuviera ${formatValue(item)}`,
          item
        );
      },
      toHaveLength(len: number) {
        const actualLen =
          actual && typeof (actual as { length?: unknown }).length === 'number'
            ? (actual as { length: number }).length
            : -1;
        assertCond(
          actualLen === len,
          `Longitud esperada ${len}, pero fue ${actualLen}`,
          `No se esperaba longitud ${len}`,
          len
        );
      },
      toMatch(pattern: RegExp | string) {
        const str = String(actual);
        const matches =
          pattern instanceof RegExp ? pattern.test(str) : str.includes(pattern);
        assertCond(
          matches,
          `Se esperaba que "${str}" coincidiera con ${String(pattern)}`,
          `No se esperaba que "${str}" coincidiera con ${String(pattern)}`,
          String(pattern)
        );
      },
      toHaveProperty(keyPath: string, value?: unknown) {
        const parts = keyPath.split('.');
        let cursor: unknown = actual;
        let exists = cursor !== null && typeof cursor === 'object';
        for (const p of parts) {
          if (cursor && typeof cursor === 'object' && p in (cursor as Record<string, unknown>)) {
            cursor = (cursor as Record<string, unknown>)[p];
          } else {
            exists = false;
            break;
          }
        }
        const ok =
          exists && (arguments.length < 2 || deepEqual(cursor, value));
        assertCond(
          ok,
          `Propiedad "${keyPath}" ausente o con valor distinto en ${formatValue(actual)}`,
          `No se esperaba la propiedad "${keyPath}"`,
          arguments.length >= 2 ? value : keyPath
        );
      },
      toThrow(expectedErr?: string | RegExp) {
        if (typeof actual !== 'function') {
          throw new QAAsssertionError('toThrow requiere una función como entrada');
        }
        let threw = false;
        let thrownError: unknown;
        try {
          (actual as () => unknown)();
        } catch (err) {
          threw = true;
          thrownError = err;
        }
        const msg =
          thrownError instanceof Error ? thrownError.message : String(thrownError ?? '');
        let matchesExpected = threw;
        if (threw && expectedErr !== undefined) {
          matchesExpected =
            expectedErr instanceof RegExp
              ? expectedErr.test(msg)
              : msg.includes(expectedErr);
        }
        assertCond(
          matchesExpected,
          threw
            ? `Lanzó "${msg}", pero se esperaba que coincidiera con ${String(expectedErr)}`
            : `Se esperaba que la función lanzara una excepción, pero finalizó sin errores`,
          `No se esperaba que la función lanzara una excepción (lanzó "${msg}")`,
          expectedErr ?? 'Error'
        );
      },
    };
    return matchers;
  };

  return function expect(actual: unknown) {
    const base = makeMatchers(actual, false);
    return {
      ...base,
      not: makeMatchers(actual, true),
      resolves: {
        async toBe(expected: unknown) {
          const val = await actual;
          makeMatchers(val, false).toBe(expected);
        },
        async toEqual(expected: unknown) {
          const val = await actual;
          makeMatchers(val, false).toEqual(expected);
        },
        async toBeTruthy() {
          const val = await actual;
          makeMatchers(val, false).toBeTruthy();
        },
      },
      rejects: {
        async toThrow(expectedErr?: string | RegExp) {
          let threw = false;
          let errMsg = '';
          try {
            await actual;
          } catch (err) {
            threw = true;
            errMsg = err instanceof Error ? err.message : String(err);
          }
          if (!threw) {
            throw new QAAsssertionError(
              'Se esperaba que la promesa fuera rechazada, pero se resolvió correctamente'
            );
          }
          if (expectedErr !== undefined) {
            const ok =
              expectedErr instanceof RegExp
                ? expectedErr.test(errMsg)
                : errMsg.includes(expectedErr);
            if (!ok) {
              throw new QAAsssertionError(
                `Promesa rechazada con "${errMsg}", se esperaba ${String(expectedErr)}`,
                String(expectedErr),
                errMsg
              );
            }
          }
        },
      },
    };
  };
}

export async function runTestsInSandbox(
  sourceCode: string,
  testCode: string,
  language: CodeLanguage
): Promise<RunTestsResponse> {
  const startAll = performance.now();
  const logs: string[] = [];

  const compiledModule = await transpileCode(sourceCode, language, 'target.ts');
  if (!compiledModule.ok || !compiledModule.code) {
    return {
      compiledOk: false,
      compileError: compiledModule.error
        ? `Línea ${compiledModule.error.line}: ${compiledModule.error.message}`
        : 'Error de compilación en el código fuente',
      total: 0,
      passed: 0,
      failed: 0,
      durationMs: Math.round(performance.now() - startAll),
      results: [],
      logs,
      executedAt: new Date().toISOString(),
    };
  }

  const compiledTests = await transpileCode(testCode, language, 'target.test.ts');
  if (!compiledTests.ok || !compiledTests.code) {
    return {
      compiledOk: false,
      compileError: compiledTests.error
        ? `Error en suite de pruebas (línea ${compiledTests.error.line}): ${compiledTests.error.message}`
        : 'Error de compilación en la suite de pruebas',
      total: 0,
      passed: 0,
      failed: 0,
      durationMs: Math.round(performance.now() - startAll),
      results: [],
      logs,
      executedAt: new Date().toISOString(),
    };
  }

  const sandboxConsole = {
    log: (...args: unknown[]) => logs.push(args.map((a) => formatValue(a)).join(' ')),
    warn: (...args: unknown[]) => logs.push(`[WARN] ${args.map((a) => formatValue(a)).join(' ')}`),
    error: (...args: unknown[]) => logs.push(`[ERR] ${args.map((a) => formatValue(a)).join(' ')}`),
    info: (...args: unknown[]) => logs.push(args.map((a) => formatValue(a)).join(' ')),
  };

  // Step 1: Execute target module inside isolated VM context
  const targetModule: { exports: Record<string, unknown> } = { exports: {} };
  const targetContext = vm.createContext({
    module: targetModule,
    exports: targetModule.exports,
    console: sandboxConsole,
    setTimeout,
    clearTimeout,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Number,
    String,
    Boolean,
    Symbol,
    URL,
    URLSearchParams,
    crypto: globalThis.crypto,
    require: (id: string) => {
      throw new Error(`Importación externa no permitida en el sandbox: "${id}"`);
    },
  });

  try {
    const script = new vm.Script(compiledModule.code, { filename: 'target.js' });
    script.runInContext(targetContext, { timeout: 1500 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      compiledOk: false,
      compileError: `Error en tiempo de ejecución al inicializar el módulo: ${msg}`,
      total: 0,
      passed: 0,
      failed: 0,
      durationMs: Math.round(performance.now() - startAll),
      results: [],
      logs,
      executedAt: new Date().toISOString(),
    };
  }

  const exportedSymbols =
    targetModule.exports && typeof targetModule.exports === 'object'
      ? targetModule.exports
      : {};

  // Step 2: Collect tests inside isolated test context
  interface QueuedTest {
    suite: string;
    name: string;
    fn: () => unknown | Promise<unknown>;
    beforeEachFns: Array<() => unknown | Promise<unknown>>;
  }

  const suiteStack: string[] = [];
  const beforeEachStack: Array<Array<() => unknown | Promise<unknown>>> = [[]];
  const queuedTests: QueuedTest[] = [];

  const describe = (name: string, fn: () => void) => {
    suiteStack.push(name);
    beforeEachStack.push([]);
    try {
      fn();
    } finally {
      suiteStack.pop();
      beforeEachStack.pop();
    }
  };

  const beforeEach = (fn: () => unknown | Promise<unknown>) => {
    beforeEachStack[beforeEachStack.length - 1]?.push(fn);
  };

  const registerTest = (name: string, fn: () => unknown | Promise<unknown>) => {
    const suite = suiteStack.length > 0 ? suiteStack.join(' › ') : 'Suite Principal';
    const hooks = beforeEachStack.flat();
    queuedTests.push({ suite, name, fn, beforeEachFns: hooks });
  };

  const testGlobals: Record<string, unknown> = {
    describe,
    it: registerTest,
    test: registerTest,
    beforeEach,
    expect: buildExpect(),
    console: sandboxConsole,
    setTimeout,
    clearTimeout,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Array,
    Object,
    Map,
    Set,
    Number,
    String,
    Boolean,
    module: { exports: {} },
    exports: {},
    require: (id: string) => {
      if (
        id === './target' ||
        id === './module' ||
        id === './index' ||
        id.startsWith('./')
      ) {
        return exportedSymbols;
      }
      throw new Error(`Módulo externo no disponible en sandbox: "${id}"`);
    },
  };

  // Expose module exports directly in test scope for convenience
  for (const [k, v] of Object.entries(exportedSymbols)) {
    if (!(k in testGlobals)) {
      testGlobals[k] = v;
    }
  }
  // Also expose top-level functions/vars from targetContext if not exported via `export`
  for (const key of Object.keys(targetContext)) {
    if (
      !(key in testGlobals) &&
      key !== 'module' &&
      key !== 'exports' &&
      key !== 'require'
    ) {
      testGlobals[key] = targetContext[key];
    }
  }

  const testContext = vm.createContext(testGlobals);

  try {
    const testScript = new vm.Script(compiledTests.code, { filename: 'target.test.js' });
    testScript.runInContext(testContext, { timeout: 1500 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      compiledOk: false,
      compileError: `Error al registrar las pruebas: ${msg}`,
      total: 0,
      passed: 0,
      failed: 0,
      durationMs: Math.round(performance.now() - startAll),
      results: [],
      logs,
      executedAt: new Date().toISOString(),
    };
  }

  // Step 3: Execute each queued test with async timeout protection
  const results: TestCaseResult[] = [];
  for (let i = 0; i < queuedTests.length; i++) {
    const t = queuedTests[i];
    const t0 = performance.now();
    try {
      for (const hook of t.beforeEachFns) {
        await Promise.race([
          Promise.resolve(hook()),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Tiempo límite en beforeEach (1500ms)')), 1500)
          ),
        ]);
      }
      await Promise.race([
        Promise.resolve(t.fn()),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Tiempo límite de ejecución excedido (1500ms)')), 1500)
        ),
      ]);
      results.push({
        id: `test-${i + 1}`,
        suite: t.suite,
        name: t.name,
        status: 'passed',
        durationMs: Number((performance.now() - t0).toFixed(2)),
      });
    } catch (err: unknown) {
      const qaErr = err as QAAsssertionError;
      results.push({
        id: `test-${i + 1}`,
        suite: t.suite,
        name: t.name,
        status: 'failed',
        durationMs: Number((performance.now() - t0).toFixed(2)),
        errorMessage: qaErr?.message || String(err),
        expected: qaErr?.expected,
        actual: qaErr?.actual,
      });
    }
  }

  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.length - passed;

  return {
    compiledOk: true,
    total: results.length,
    passed,
    failed,
    durationMs: Number((performance.now() - startAll).toFixed(2)),
    results,
    logs: logs.slice(0, 60),
    executedAt: new Date().toISOString(),
  };
}
