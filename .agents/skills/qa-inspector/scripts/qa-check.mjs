#!/usr/bin/env node
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import vm from 'node:vm';

const RULES = [
  {
    id: 'QA-SEC-001',
    severity: 'critical',
    rawOnly: false,
    pattern: /\b(eval|Function)\s*\(/,
    message: 'Ejecución dinámica de código (eval / Function).',
  },
  {
    id: 'QA-SEC-002',
    severity: 'critical',
    rawOnly: false,
    pattern: /(\.innerHTML\s*=|dangerouslySetInnerHTML\s*:|document\.write\s*\()/,
    message: 'Manipulación insegura de HTML (riesgo XSS).',
  },
  {
    id: 'QA-SEC-003',
    severity: 'critical',
    rawOnly: true,
    pattern: /(SELECT|INSERT|UPDATE|DELETE)\b[^`"']*\$\{[^}]+\}/i,
    message: 'Interpolación directa en consulta SQL (riesgo SQLi).',
  },
  {
    id: 'QA-SEC-004',
    severity: 'high',
    rawOnly: true,
    pattern: /\b(apiKey|secret|password|token|privateKey)\s*[:=]\s*['"][A-Za-z0-9_\-+=/.]{8,}['"]/i,
    message: 'Posible credencial literal codificada en duro.',
  },
  {
    id: 'QA-LOG-001',
    severity: 'high',
    rawOnly: false,
    pattern: /\.forEach\s*\(\s*async\b/,
    message: 'Uso de async dentro de forEach() sin esperar promesas.',
  },
  {
    id: 'QA-LOG-003',
    severity: 'high',
    rawOnly: false,
    pattern: /for\s*\([^;]+;\s*[a-zA-Z_$][\w$]*\s*<=\s*[a-zA-Z_$][\w$.]*\.length\s*;/,
    message: 'Posible desbordamiento de índice (<= length en bucle).',
  },
  {
    id: 'QA-REL-001',
    severity: 'medium',
    rawOnly: false,
    pattern: /catch\s*(\([^)]*\))?\s*\{\s*\}/,
    message: 'Bloque catch vacío que silencia excepciones.',
  },
  {
    id: 'QA-LOG-002',
    severity: 'low',
    rawOnly: false,
    pattern: /[^!=<>]==[^=]|[^!]!=[^=]/,
    message: 'Comparación abstracta (== / !=); prefiere === / !==.',
  },
  {
    id: 'QA-REL-002',
    severity: 'low',
    rawOnly: false,
    pattern: /\bvar\s+[a-zA-Z_$]/,
    message: 'Declaración con var; usa const o let.',
  },
];

const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', '.git', '.next', '.agents']);
const TARGET_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);

function collectFiles(entryPath, out = []) {
  if (!fs.existsSync(entryPath)) return out;
  const stat = fs.statSync(entryPath);
  if (stat.isFile()) {
    if (TARGET_EXTS.has(path.extname(entryPath))) {
      out.push(entryPath);
    }
    return out;
  }
  if (stat.isDirectory()) {
    for (const item of fs.readdirSync(entryPath)) {
      if (IGNORE_DIRS.has(item)) continue;
      collectFiles(path.join(entryPath, item), out);
    }
  }
  return out;
}

/**
 * Replaces comments, quoted strings, template literals, and regex literals
 * with spaces (preserving newlines) so code rules never false-positive on
 * prose, sample strings, or regex definitions.
 */
function maskNonCodeLiterals(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  let prevSignificant = '';

  const isRegexAllowedBefore = (ch) =>
    !ch || '=(!&|?:,;{}[]+-*%^~<>'.includes(ch);

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Line comment
    if (ch === '/' && next === '/') {
      while (i < len && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < len) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += quote;
      i++;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          out += '  ';
          i += 2;
          continue;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < len) {
        out += quote;
        i++;
      }
      prevSignificant = quote;
      continue;
    }

    // Template literal
    if (ch === '`') {
      out += '`';
      i++;
      while (i < len && source[i] !== '`') {
        if (source[i] === '\\' && i + 1 < len) {
          out += '  ';
          i += 2;
          continue;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < len) {
        out += '`';
        i++;
      }
      prevSignificant = '`';
      continue;
    }

    // Regex literal heuristic
    if (ch === '/' && isRegexAllowedBefore(prevSignificant)) {
      let j = i + 1;
      let inClass = false;
      let valid = false;
      while (j < len && source[j] !== '\n') {
        if (source[j] === '\\') {
          j += 2;
          continue;
        }
        if (source[j] === '[') inClass = true;
        else if (source[j] === ']') inClass = false;
        else if (source[j] === '/' && !inClass) {
          valid = true;
          break;
        }
        j++;
      }
      if (valid) {
        out += '/';
        i++;
        while (i < j) {
          out += ' ';
          i++;
        }
        out += '/';
        i++;
        while (i < len && /[a-z]/i.test(source[i])) {
          out += source[i];
          i++;
        }
        prevSignificant = '/';
        continue;
      }
    }

    out += ch;
    if (!/\s/.test(ch)) {
      prevSignificant = ch;
    }
    i++;
  }

  return out;
}

async function checkSyntax(filePath, raw) {
  const ext = path.extname(filePath);
  if (ext === '.ts' || ext === '.tsx' || ext === '.jsx') {
    try {
      const req = createRequire(path.resolve(process.cwd(), 'package.json'));
      const esbuild = req('esbuild');
      await esbuild.transform(raw, {
        loader: ext.slice(1),
        sourcefile: filePath,
      });
      return null;
    } catch (err) {
      if (err && err.errors && err.errors[0]) {
        const first = err.errors[0];
        return {
          file: filePath,
          line: first.location?.line ?? 1,
          ruleId: 'QA-SYN-001',
          severity: 'critical',
          message: `Error de sintaxis: ${first.text}`,
          snippet: first.location?.lineText?.trim() || '',
        };
      }
      if (ext === '.tsx' || ext === '.jsx') return null;
    }
  }

  try {
    let jsCode = raw;
    if (ext === '.ts') {
      const origEmitWarning = process.emitWarning;
      process.emitWarning = (warning, ...args) => {
        if (typeof warning === 'string' && warning.includes('stripTypeScriptTypes')) return;
        if (warning && typeof warning === 'object' && warning.name === 'ExperimentalWarning') return;
        return origEmitWarning.call(process, warning, ...args);
      };
      try {
        const mod = await import('node:module');
        if (typeof mod.stripTypeScriptTypes === 'function') {
          jsCode = mod.stripTypeScriptTypes(raw);
        } else {
          return null;
        }
      } finally {
        process.emitWarning = origEmitWarning;
      }
    }
    if (!/\b(import|export)\b/.test(jsCode)) {
      new vm.Script(jsCode, { filename: filePath });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      file: filePath,
      line: 1,
      ruleId: 'QA-SYN-001',
      severity: 'critical',
      message: `Error de sintaxis: ${msg}`,
      snippet: '',
    };
  }
  return null;
}

async function scanFile(filePath) {
  const findings = [];
  const raw = fs.readFileSync(filePath, 'utf8');

  const syntaxErr = await checkSyntax(filePath, raw);
  if (syntaxErr) findings.push(syntaxErr);

  const masked = maskNonCodeLiterals(raw);
  const rawLines = raw.split('\n');
  const maskedLines = masked.split('\n');

  for (let idx = 0; idx < rawLines.length; idx++) {
    const rawLine = rawLines[idx];
    const codeLine = maskedLines[idx] ?? '';
    const trimmed = rawLine.trim();

    for (const rule of RULES) {
      const target = rule.rawOnly ? rawLine : codeLine;
      if (rule.pattern.test(target)) {
        if (rule.id === 'QA-LOG-002' && /[!=]=\s*null\b/.test(target)) continue;
        findings.push({
          file: filePath,
          line: idx + 1,
          ruleId: rule.id,
          severity: rule.severity,
          message: rule.message,
          snippet: trimmed.slice(0, 120),
        });
      }
    }
  }

  return findings;
}

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const strictMode = args.includes('--strict');
const targetArg = args.find((a) => !a.startsWith('--')) || '.';

const files = collectFiles(path.resolve(process.cwd(), targetArg));
const nestedFindings = await Promise.all(files.map(scanFile));
const allFindings = nestedFindings.flat();

const blocking = allFindings.filter((f) =>
  strictMode
    ? f.severity === 'critical' || f.severity === 'high' || f.severity === 'medium'
    : f.severity === 'critical' || f.severity === 'high'
);

if (asJson) {
  console.log(
    JSON.stringify(
      {
        scannedFiles: files.length,
        totalFindings: allFindings.length,
        blockingCount: blocking.length,
        findings: allFindings,
      },
      null,
      2
    )
  );
} else {
  console.log(`QA Inspector · ${files.length} archivos escaneados · ${allFindings.length} hallazgos`);
  for (const f of allFindings) {
    const rel = path.relative(process.cwd(), f.file);
    console.log(`[${f.severity.toUpperCase()}] ${f.ruleId} ${rel}:${f.line} — ${f.message}`);
  }
}

process.exit(blocking.length > 0 ? 1 : 0);
