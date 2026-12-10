import React from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Play,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import { CodeEditorPanel } from './CodeEditorPanel';
import type { CodeLanguage, RunTestsResponse } from '../types/qa';

interface TestRunnerPanelProps {
  filename: string;
  language: CodeLanguage;
  testCode: string;
  onTestCodeChange: (val: string) => void;
  testResult: RunTestsResponse | null;
  isRunning: boolean;
  isGenerating: boolean;
  error: string | null;
  rationale: string | null;
  onRunTests: () => void;
  onGenerateTests: () => void;
}

export const TestRunnerPanel: React.FC<TestRunnerPanelProps> = ({
  filename,
  language,
  testCode,
  onTestCodeChange,
  testResult,
  isRunning,
  isGenerating,
  error,
  rationale,
  onRunTests,
  onGenerateTests,
}) => {
  const testFilename = filename.replace(/\.(ts|tsx|js|jsx)$/, '.test.$1');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Automatización y Ejecución de Pruebas
          </h2>
          <p className="text-sm text-slate-400">
            Genera pruebas unitarias y ejecútalas en el sandbox aislado contra tu código fuente.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onGenerateTests}
            disabled={isGenerating || isRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            {isGenerating ? 'Generando suite...' : 'Generar suite con IA'}
          </button>

          <button
            type="button"
            onClick={onRunTests}
            disabled={isRunning || isGenerating}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {isRunning ? 'Ejecutando...' : 'Ejecutar pruebas'}
          </button>
        </div>
      </div>

      {rationale && (
        <div className="px-4 py-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-xs text-slate-200">
          <span className="font-semibold text-blue-300">Estrategia generada: </span>
          {rationale}
        </div>
      )}

      {error && (
        <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6">
          <CodeEditorPanel
            title="Suite de pruebas"
            filename={testFilename}
            language={language}
            value={testCode}
            onChange={onTestCodeChange}
            placeholder="describe('módulo', () => { it('funciona', () => { expect(true).toBe(true); }); });"
            minHeightClass="h-[460px]"
          />
        </div>

        <div className="xl:col-span-6 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          {isRunning ? (
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-800 animate-pulse">
                <div className="h-10 bg-slate-800 rounded" />
                <div className="h-10 bg-slate-800 rounded" />
                <div className="h-10 bg-slate-800 rounded" />
              </div>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 bg-slate-800/70 rounded animate-pulse" />
              ))}
            </div>
          ) : !testResult ? (
            <div className="p-10 text-center space-y-3">
              <Terminal className="w-6 h-6 text-slate-500 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-100">
                Sin ejecución reciente
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Presiona "Ejecutar pruebas" para compilar el módulo y correr cada aserción en tiempo real.
              </p>
              <button
                type="button"
                onClick={onRunTests}
                className="mt-1 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors cursor-pointer"
              >
                Correr pruebas ahora
              </button>
            </div>
          ) : !testResult.compiledOk ? (
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-2 text-red-400">
                <XCircle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-semibold">Error de compilación o registro</h3>
              </div>
              <pre className="p-3.5 bg-slate-950 border border-slate-800 text-red-300 rounded-lg font-mono text-xs whitespace-pre-wrap">
                {testResult.compileError}
              </pre>
            </div>
          ) : (
            <div>
              {/* Summary Row */}
              <div className="grid grid-cols-4 divide-x divide-slate-800 border-b border-slate-800 bg-slate-950/40">
                <div className="px-4 py-3">
                  <div className="text-xs text-slate-400">Total</div>
                  <div className="mt-0.5 text-base font-semibold text-slate-100 font-mono tabular-nums">
                    {testResult.total}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-xs text-slate-400">Aprobadas</div>
                  <div className="mt-0.5 text-base font-semibold text-emerald-400 font-mono tabular-nums">
                    {testResult.passed}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-xs text-slate-400">Fallidas</div>
                  <div
                    className={`mt-0.5 text-base font-semibold font-mono tabular-nums ${
                      testResult.failed > 0 ? 'text-red-400' : 'text-slate-100'
                    }`}
                  >
                    {testResult.failed}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-xs text-slate-400">Duración</div>
                  <div className="mt-0.5 text-base font-semibold text-slate-100 font-mono tabular-nums">
                    {testResult.durationMs} ms
                  </div>
                </div>
              </div>

              {/* High-Density Test Results Table */}
              {testResult.results.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No se registraron casos `it(...)` o `test(...)` en la suite.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/30 text-xs font-medium text-slate-400">
                        <th className="py-2.5 px-4">Estado</th>
                        <th className="py-2.5 px-4">Caso de prueba</th>
                        <th className="py-2.5 px-4 text-right">Tiempo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-xs">
                      {testResult.results.map((r) => (
                        <React.Fragment key={r.id}>
                          <tr className="hover:bg-slate-800/40">
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              {r.status === 'passed' ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  Pasó
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
                                  <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                  Falló
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-slate-100">{r.name}</div>
                              <div className="text-slate-400 mt-0.5">{r.suite}</div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                              {r.durationMs} ms
                            </td>
                          </tr>
                          {r.status === 'failed' && r.errorMessage && (
                            <tr className="bg-red-500/10">
                              <td colSpan={3} className="px-4 py-3">
                                <div className="font-mono text-xs text-red-300 whitespace-pre-wrap">
                                  {r.errorMessage}
                                </div>
                                {(r.expected !== undefined || r.actual !== undefined) && (
                                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                                    {r.expected !== undefined && (
                                      <div className="px-2.5 py-1.5 bg-slate-950 border border-emerald-500/30 rounded text-emerald-300">
                                        Esperado: {r.expected}
                                      </div>
                                    )}
                                    {r.actual !== undefined && (
                                      <div className="px-2.5 py-1.5 bg-slate-950 border border-red-500/30 rounded text-red-300">
                                        Recibido: {r.actual}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {testResult.logs.length > 0 && (
                <div className="border-t border-slate-800 p-4 bg-slate-950/50">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Salida de consola del sandbox
                  </div>
                  <pre className="p-3 bg-slate-950 border border-slate-800 text-slate-200 rounded-lg font-mono text-xs overflow-x-auto max-h-36">
                    {testResult.logs.join('\n')}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
