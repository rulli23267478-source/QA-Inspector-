import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { runStaticAnalysis, runTestsInSandbox } from './server/qaEngine.ts';
import {
  generateSkillMarkdownWithGemini,
  generateTestsWithGemini,
  inspectCodeWithGemini,
} from './server/geminiService.ts';
import type { CodeLanguage, InspectResponse, SkillConfig } from './src/types/qa.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'qa-inspector' });
  });

  app.post('/api/qa/inspect', async (req, res) => {
    const start = performance.now();
    try {
      const {
        code,
        language = 'typescript',
        filename = 'module.ts',
        rules = ['logic', 'security', 'types', 'reliability'],
        useAi = true,
      } = req.body as {
        code?: string;
        language?: CodeLanguage;
        filename?: string;
        rules?: string[];
        useAi?: boolean;
      };

      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'Debes proporcionar código fuente para inspeccionar.' });
        return;
      }

      const staticResult = await runStaticAnalysis(code, language, filename);
      let findings = [...staticResult.findings];
      let summary = staticResult.compiledOk
        ? 'Compilación limpia sin errores sintácticos.'
        : 'Se detectaron errores de sintaxis o compilación.';
      let fixedCode = code;
      let recommendedTests: InspectResponse['recommendedTests'] = [];
      let aiWarning: string | undefined;

      if (useAi) {
        try {
          const aiResult = await inspectCodeWithGemini({
            code,
            language,
            filename,
            staticFindings: staticResult.findings,
            rules,
          });
          findings = [...staticResult.findings, ...aiResult.findings];
          summary = aiResult.summary;
          fixedCode = aiResult.fixedCode || code;
          recommendedTests = aiResult.recommendedTests;
        } catch (aiErr: unknown) {
          const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
          aiWarning = msg;
        }
      }

      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.line - b.line);

      const payload: InspectResponse = {
        summary,
        compiledOk: staticResult.compiledOk,
        findings,
        fixedCode,
        recommendedTests,
        aiWarning,
        analyzedAt: new Date().toISOString(),
        durationMs: Number((performance.now() - start).toFixed(1)),
      };
      res.json(payload);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error interno al inspeccionar código';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/qa/generate-tests', async (req, res) => {
    try {
      const {
        code,
        language = 'typescript',
        filename = 'module.ts',
        findings = [],
      } = req.body as {
        code?: string;
        language?: CodeLanguage;
        filename?: string;
        findings?: InspectResponse['findings'];
      };

      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'El código fuente es obligatorio para generar pruebas.' });
        return;
      }

      const generated = await generateTestsWithGemini({
        code,
        language,
        filename,
        findings,
      });
      res.json(generated);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo generar la suite de pruebas';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/qa/run-tests', async (req, res) => {
    try {
      const {
        code,
        testCode,
        language = 'typescript',
      } = req.body as {
        code?: string;
        testCode?: string;
        language?: CodeLanguage;
      };

      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'El módulo bajo prueba no puede estar vacío.' });
        return;
      }
      if (typeof testCode !== 'string' || !testCode.trim()) {
        res.status(400).json({ error: 'La suite de pruebas no puede estar vacía.' });
        return;
      }

      const result = await runTestsInSandbox(code, testCode, language);
      res.json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al ejecutar el sandbox de pruebas';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/qa/generate-skill', async (req, res) => {
    try {
      const config = req.body as SkillConfig;
      if (!config || !config.skillName) {
        res.status(400).json({ error: 'La configuración del Skill es obligatoria.' });
        return;
      }
      const markdown = await generateSkillMarkdownWithGemini(config);
      res.json({ markdown });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al generar el SKILL.md con IA';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/qa/skill-package', (_req, res) => {
    try {
      const skillDir = path.resolve(__dirname, '.agents/skills/qa-inspector');
      const readSafe = (relPath: string): string => {
        const full = path.join(skillDir, relPath);
        return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
      };

      res.json({
        skillName: 'qa-inspector',
        files: {
          'SKILL.md': readSafe('SKILL.md'),
          'references/security-and-logic-rules.md': readSafe('references/security-and-logic-rules.md'),
          'references/test-automation-matrix.md': readSafe('references/test-automation-matrix.md'),
          'scripts/qa-check.mjs': readSafe('scripts/qa-check.mjs'),
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo leer el paquete del Skill';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`QA Inspector server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
