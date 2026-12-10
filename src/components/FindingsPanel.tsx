import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Info,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { CodeFinding, InspectResponse, SeverityLevel } from '../types/qa';

interface FindingsPanelProps {
  inspection: InspectResponse | null;
  isLoading: boolean;
  error: string | null;
  onSelectLine: (line: number) => void;
  onApplyFix: (fixedCode: string) => void;
  onRunAudit: () => void;
  onGenerateTestsFromFindings: () => void;
}

type FilterMode = 'all' | 'critical_high' | 'security' | 'logic_syntax';

const SEVERITY_META: Record<
  SeverityLevel,
  { label: string; textClass: string; icon: React.ReactNode }
> = {
  critical: {
    label: 'Crítico',
    textClass: 'text-red-400',
    icon: <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" />,
  },
  high: {
    label: 'Alto',
    textClass: 'text-red-300',
    icon: <ShieldAlert className="w-4 h-4 text-red-300 shrink-0" />,
  },
  medium: {
    label: 'Medio',
    textClass: 'text-amber-400',
    icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  },
  low: {
    label: 'Bajo',
    textClass: 'text-slate-300',
    icon: <Info className="w-4 h-4 text-slate-400 shrink-0" />,
  },
};

const CATEGORY_LABELS: Record<CodeFinding['category'], string> = {
  syntax: 'Sintaxis',
  logic: 'Lógica',
  security: 'Seguridad',
  performance: 'Rendimiento',
  types: 'Tipos',
  reliability: 'Fiabilidad',
};

export const FindingsPanel: React.FC<FindingsPanelProps> = ({
  inspection,
  isLoading,
  error,
  onSelectLine,
  onApplyFix,
  onRunAudit,
  onGenerateTestsFromFindings,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [activeTab, setActiveTab] = useState<'findings' | 'patch'>('findings');

  if (isLoading) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-800">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2 animate-pulse">
              <div className="h-3 w-20 bg-slate-800 rounded" />
              <div className="h-6 w-14 bg-slate-800 rounded" />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="py-3 border-b border-slate-800 space-y-2 animate-pulse">
              <div className="h-4 w-56 bg-slate-800 rounded" />
              <div className="h-3 w-full bg-slate-800/70 rounded" />
              <div className="h-3 w-4/5 bg-slate-800/70 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-slate-900 border border-red-500/40 rounded-xl p-6">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">
              No se pudo completar la inspección
            </h3>
            <p className="text-sm text-slate-300">{error}</p>
            <button
              type="button"
              onClick={onRunAudit}
              className="mt-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Reintentar auditoría
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!inspection) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
        <div className="max-w-md mx-auto space-y-3">
          <h3 className="text-base font-semibold text-slate-100">
            Listo para auditar el módulo
          </h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Ejecuta el inspector para detectar errores de sintaxis, fallos de lógica,
            vulnerabilidades de seguridad y generar un parche corregido verificable.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onRunAudit}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Auditar código ahora
            </button>
          </div>
        </div>
      </div>
    );
  }

  const criticalHighCount = inspection.findings.filter(
    (f) => f.severity === 'critical' || f.severity === 'high'
  ).length;

  const filteredFindings = inspection.findings.filter((f) => {
    if (filter === 'critical_high') {
      return f.severity === 'critical' || f.severity === 'high';
    }
    if (filter === 'security') return f.category === 'security';
    if (filter === 'logic_syntax') {
      return f.category === 'logic' || f.category === 'syntax' || f.category === 'reliability';
    }
    return true;
  });

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800 border-b border-slate-800 bg-slate-950/40">
        <div className="px-5 py-4">
          <div className="text-xs text-slate-400">Compilación</div>
          <div className="mt-1 flex items-center gap-2">
            {inspection.compiledOk ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-sm font-semibold text-emerald-400">Válida</span>
              </>
            ) : (
              <>
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" />
                <span className="text-sm font-semibold text-red-400">Con error</span>
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-400">Hallazgos totales</div>
          <div className="mt-1 text-lg font-semibold text-slate-100 tabular-nums font-mono">
            {inspection.findings.length}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-400">Críticos / Altos</div>
          <div
            className={`mt-1 text-lg font-semibold tabular-nums font-mono ${
              criticalHighCount > 0 ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {criticalHighCount}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs text-slate-400">Tiempo de análisis</div>
          <div className="mt-1 text-lg font-semibold text-slate-100 tabular-nums font-mono">
            {inspection.durationMs} ms
          </div>
        </div>
      </div>

      {/* Summary & controls */}
      <div className="px-5 py-4 border-b border-slate-800 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            {inspection.summary}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGenerateTestsFromFindings}
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Automatizar pruebas para estos hallazgos
            </button>
          </div>
        </div>

        {inspection.aiWarning && (
          <div className="px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <span>
              Análisis estático completado; la inspección semántica con IA devolvió aviso:{' '}
              {inspection.aiWarning}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('findings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'findings'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Diagnóstico ({inspection.findings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('patch')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'patch'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Parche corregido
            </button>
          </div>

          {activeTab === 'findings' && (
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg overflow-x-auto">
              {(
                [
                  ['all', 'Todos'],
                  ['critical_high', 'Críticos y Altos'],
                  ['security', 'Seguridad'],
                  ['logic_syntax', 'Lógica y Sintaxis'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === key
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'findings' ? (
        <div>
          {filteredFindings.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <p className="text-sm font-medium text-slate-100">
                Sin hallazgos en esta categoría
              </p>
              <p className="text-xs text-slate-400">
                El analizador no detectó defectos bajo el filtro actual.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {filteredFindings.map((finding) => {
                const meta = SEVERITY_META[finding.severity];
                return (
                  <li key={finding.id} className="px-5 py-4 hover:bg-slate-800/40 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {meta.icon}
                        <span className={`text-xs font-semibold ${meta.textClass}`}>
                          {meta.label}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-300">
                          {CATEGORY_LABELS[finding.category]}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-slate-400">
                          {finding.ruleId}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-400">
                          {finding.source === 'static' ? 'Motor estático' : 'Inspector IA'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectLine(finding.line)}
                        className="inline-flex items-center gap-1 text-xs font-mono font-medium text-blue-400 hover:text-blue-300 tabular-nums cursor-pointer"
                      >
                        Línea {finding.line}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h4 className="mt-1.5 text-sm font-semibold text-slate-100">
                      {finding.title}
                    </h4>
                    <p className="mt-1 text-sm text-slate-300 leading-relaxed">
                      {finding.description}
                    </p>

                    {finding.codeSnippet && (
                      <pre className="mt-2.5 px-3 py-2 bg-slate-950 border border-slate-800 text-slate-200 rounded-lg text-xs font-mono overflow-x-auto">
                        {finding.codeSnippet}
                      </pre>
                    )}

                    <p className="mt-2.5 text-xs text-slate-300">
                      <span className="font-semibold text-slate-100">Corrección sugerida: </span>
                      {finding.suggestion}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-100">
                Código corregido propuesto
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Aplica este parche en el editor y ejecuta la suite de pruebas para verificar que todas pasen.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyFix(inspection.fixedCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              Aplicar parche al editor
            </button>
          </div>
          <pre className="p-4 bg-slate-950 border border-slate-800 text-slate-100 rounded-xl font-mono text-xs leading-6 overflow-x-auto max-h-[420px]">
            {inspection.fixedCode}
          </pre>
        </div>
      )}
    </div>
  );
};
