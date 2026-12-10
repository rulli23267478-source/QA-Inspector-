import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  RotateCcw,
  Sparkles,
  Terminal,
} from 'lucide-react';
import type { SkillConfig } from '../types/qa';
import {
  buildInstallScriptPs1,
  buildInstallScriptSh,
  getSkillSlug,
} from '../utils/skillTemplate';

interface SkillBuilderViewProps {
  config: SkillConfig;
  onChangeConfig: (next: SkillConfig) => void;
  markdown: string;
  onResetMarkdown: () => void;
  onRefineWithAi: () => void;
  isRefining: boolean;
  error: string | null;
}

type PackageFileKey =
  | 'SKILL.md'
  | 'references/security-and-logic-rules.md'
  | 'references/test-automation-matrix.md'
  | 'scripts/qa-check.mjs';

const PACKAGE_FILES: Array<{ key: PackageFileKey; label: string }> = [
  { key: 'SKILL.md', label: 'SKILL.md' },
  { key: 'references/security-and-logic-rules.md', label: 'references/security-and-logic-rules.md' },
  { key: 'references/test-automation-matrix.md', label: 'references/test-automation-matrix.md' },
  { key: 'scripts/qa-check.mjs', label: 'scripts/qa-check.mjs' },
];

const CAPABILITY_ITEMS: Array<{
  key: keyof SkillConfig['capabilities'];
  label: string;
  desc: string;
}> = [
  {
    key: 'staticAnalysis',
    label: 'Análisis estático y sintaxis',
    desc: 'Detecta errores de compilación, coerción débil y alcance inseguro.',
  },
  {
    key: 'securityAudit',
    label: 'Auditoría de seguridad OWASP',
    desc: 'Localiza ejecución dinámica, XSS, SQL injection y secretos literales.',
  },
  {
    key: 'unitTestAutomation',
    label: 'Automatización de pruebas unitarias',
    desc: 'Genera y ejecuta suites describe/it/expect en sandbox.',
  },
  {
    key: 'edgeCaseFuzzing',
    label: 'Detección de casos borde',
    desc: 'Valida arreglos vacíos, nulos, división por cero y concurrencia.',
  },
  {
    key: 'autoFixPatch',
    label: 'Síntesis de parche seguro',
    desc: 'Propone correcciones compatibles con las exportaciones vigentes.',
  },
  {
    key: 'regressionGuard',
    label: 'Guardia de regresión',
    desc: 'Exige pruebas que reproduzcan cada defecto antes de aprobar.',
  },
];

export const SkillBuilderView: React.FC<SkillBuilderViewProps> = ({
  config,
  onChangeConfig,
  markdown,
  onResetMarkdown,
  onRefineWithAi,
  isRefining,
  error,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState<PackageFileKey>('SKILL.md');
  const [installScope, setInstallScope] = useState<'local' | 'global'>('local');
  const [packageFiles, setPackageFiles] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetch('/api/qa/skill-package')
      .then((r) => r.json())
      .then((data: { files?: Record<string, string> }) => {
        if (active && data.files) {
          setPackageFiles(data.files);
        }
      })
      .catch(() => {
        // Fallback smoothly if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const slug = getSkillSlug(config.skillName);

  const mergedPackageFiles: Record<string, string> = {
    'SKILL.md': markdown,
    'references/security-and-logic-rules.md':
      packageFiles['references/security-and-logic-rules.md'] ||
      '# Referencia de Reglas de Seguridad y Lógica\n',
    'references/test-automation-matrix.md':
      packageFiles['references/test-automation-matrix.md'] ||
      '# Matriz de Automatización de Pruebas\n',
    'scripts/qa-check.mjs':
      packageFiles['scripts/qa-check.mjs'] || '// CLI scanner qa-check.mjs\n',
  };

  const activeContent = mergedPackageFiles[activeFile] ?? markdown;
  const lineCount = activeContent.split('\n').length;

  const installDir =
    installScope === 'global'
      ? `~/.agents/skills/${slug}`
      : `.agents/skills/${slug}`;

  const quickInstallCommand =
    installScope === 'global'
      ? `bash install-${slug}.sh --global`
      : `bash install-${slug}.sh`;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const triggerDownload = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBashInstaller = () => {
    const sh = buildInstallScriptSh(slug, mergedPackageFiles);
    triggerDownload(`install-${slug}.sh`, sh, 'text/x-shellscript;charset=utf-8');
  };

  const handleDownloadPs1Installer = () => {
    const ps1 = buildInstallScriptPs1(slug, mergedPackageFiles);
    triggerDownload(`install-${slug}.ps1`, ps1, 'text/plain;charset=utf-8');
  };

  const toggleCapability = (key: keyof SkillConfig['capabilities']) => {
    onChangeConfig({
      ...config,
      capabilities: {
        ...config.capabilities,
        [key]: !config.capabilities[key],
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Paquete Instalable — Skill QA Inspector
          </h2>
          <p className="text-sm text-slate-400">
            Configura el skill completo (SKILL.md, referencias técnicas y script CLI) e instálalo en tu repositorio o CLI de agentes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerDownload('SKILL.md', markdown, 'text/markdown;charset=utf-8')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-slate-400" />
            Descargar SKILL.md
          </button>

          <button
            type="button"
            onClick={handleDownloadPs1Installer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            Instalador Windows (.ps1)
          </button>

          <button
            type="button"
            onClick={handleDownloadBashInstaller}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar Instalador (.sh)
          </button>
        </div>
      </div>

      {/* Installation guide strip */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-100">
              Instalación en 1 paso para tu proyecto o entorno de agentes
            </h3>
          </div>

          <div className="flex items-center bg-slate-950 border border-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setInstallScope('local')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                installScope === 'local'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Proyecto actual (.agents/skills)
            </button>
            <button
              type="button"
              onClick={() => setInstallScope('global')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                installScope === 'global'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Global usuario (~/.agents/skills)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-lg space-y-1.5">
            <div className="font-semibold text-slate-100">01. Descarga el instalador</div>
            <p className="text-slate-400 leading-relaxed">
              Descarga <span className="font-mono text-slate-200">install-{slug}.sh</span> (macOS/Linux) o{' '}
              <span className="font-mono text-slate-200">.ps1</span> (Windows) con los 4 archivos del skill empaquetados.
            </p>
          </div>

          <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-100">02. Ejecuta en la raíz del repo</span>
              <button
                type="button"
                onClick={() => handleCopy(quickInstallCommand, 'cmd')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                {copiedKey === 'cmd' ? (
                  <>
                    <Check className="w-3 h-3" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copiar
                  </>
                )}
              </button>
            </div>
            <pre className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 text-slate-100 rounded font-mono text-xs overflow-x-auto">
              {quickInstallCommand}
            </pre>
          </div>

          <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-100">03. Activa o ejecuta el CLI</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(`node ${installDir}/scripts/qa-check.mjs src --strict`, 'cli')
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                {copiedKey === 'cli' ? (
                  <>
                    <Check className="w-3 h-3" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copiar
                  </>
                )}
              </button>
            </div>
            <pre className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 text-slate-100 rounded font-mono text-xs overflow-x-auto">
              node {installDir}/scripts/qa-check.mjs src --strict
            </pre>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Config Panel */}
        <div className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="skill-name" className="block text-xs font-semibold text-slate-300">
              Nombre del Skill
            </label>
            <input
              id="skill-name"
              type="text"
              value={config.skillName}
              onChange={(e) => onChangeConfig({ ...config, skillName: e.target.value })}
              className="w-full px-3 py-2 text-sm text-slate-100 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="target-stack" className="block text-xs font-semibold text-slate-300">
                Stack objetivo
              </label>
              <select
                id="target-stack"
                value={config.targetStack}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    targetStack: e.target.value as SkillConfig['targetStack'],
                  })
                }
                className="w-full px-3 py-2 text-xs font-medium text-slate-100 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <option value="typescript-react">TypeScript + React</option>
                <option value="node-express">Node.js + Express</option>
                <option value="fullstack-web">Full-Stack TypeScript</option>
                <option value="generic-js">JavaScript General</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="strictness" className="block text-xs font-semibold text-slate-300">
                Nivel de rigor
              </label>
              <select
                id="strictness"
                value={config.strictness}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    strictness: e.target.value as SkillConfig['strictness'],
                  })
                }
                className="w-full px-3 py-2 text-xs font-medium text-slate-100 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <option value="standard">Estándar</option>
                <option value="strict">Estricto</option>
                <option value="paranoid">Cero Tolerancia</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-1 border-t border-slate-800">
            <div className="text-xs font-semibold text-slate-300 pt-2">
              Capacidades automatizadas
            </div>
            <div className="divide-y divide-slate-800">
              {CAPABILITY_ITEMS.map((item) => {
                const checked = config.capabilities[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex items-start gap-3 py-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCapability(item.key)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-blue-500 focus:ring-blue-500"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-xs font-semibold text-slate-100">
                        {item.label}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {item.desc}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-800">
            <label htmlFor="custom-rules" className="block text-xs font-semibold text-slate-300">
              Reglas adicionales del equipo (opcional)
            </label>
            <textarea
              id="custom-rules"
              rows={3}
              value={config.customRules}
              onChange={(e) => onChangeConfig({ ...config, customRules: e.target.value })}
              placeholder="Ej. Exigir cobertura mínima de 3 aserciones por función exportada y prohibir console.log en producción."
              className="w-full px-3 py-2 text-xs text-slate-100 bg-slate-950 border border-slate-700 placeholder:text-slate-600 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onRefineWithAi}
              disabled={isRefining}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isRefining ? 'Generando con IA...' : 'Enriquecer SKILL.md con IA'}
            </button>

            <button
              type="button"
              onClick={onResetMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Plantilla base
            </button>
          </div>
        </div>

        {/* Right Multi-File Skill Package Viewer */}
        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 pt-3 pb-2 border-b border-slate-800 bg-slate-900 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-slate-200 truncate">
                {installDir}/{activeFile}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-slate-400 font-mono tabular-nums">
                  {lineCount} líneas
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(activeContent, 'file')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-md hover:bg-slate-700 cursor-pointer"
                >
                  {copiedKey === 'file' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-400" />
                      Copiar archivo
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg overflow-x-auto">
              {PACKAGE_FILES.map((file) => (
                <button
                  key={file.key}
                  type="button"
                  onClick={() => setActiveFile(file.key)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFile === file.key
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {file.label}
                </button>
              ))}
            </div>
          </div>

          <pre className="p-5 bg-slate-950 text-slate-100 font-mono text-xs leading-6 overflow-x-auto max-h-[590px] whitespace-pre-wrap">
            {activeContent}
          </pre>
        </div>
      </div>
    </div>
  );
};
