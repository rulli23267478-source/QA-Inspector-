import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCode2,
  FlaskConical,
  History,
  Menu,
  Play,
  ScanSearch,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CodeEditorPanel } from './components/CodeEditorPanel';
import { FindingsPanel } from './components/FindingsPanel';
import { TestRunnerPanel } from './components/TestRunnerPanel';
import { SkillBuilderView } from './components/SkillBuilderView';
import { CODE_PRESETS } from './data/presets';
import { buildSkillMarkdown } from './utils/skillTemplate';
import type {
  CodeLanguage,
  GenerateTestsResponse,
  InspectResponse,
  InspectionHistoryItem,
  RunTestsResponse,
  SkillConfig,
} from './types/qa';

type WorkspaceSection = 'inspector' | 'tests' | 'skill';

const HISTORY_STORAGE_KEY = 'qa_inspector_history_v1';

const DEFAULT_SKILL_CONFIG: SkillConfig = {
  skillName: 'QA Inspector',
  targetStack: 'fullstack-web',
  strictness: 'strict',
  capabilities: {
    staticAnalysis: true,
    securityAudit: true,
    unitTestAutomation: true,
    edgeCaseFuzzing: true,
    autoFixPatch: true,
    regressionGuard: true,
  },
  customRules: '',
};

const SECTION_LABELS: Record<WorkspaceSection, string> = {
  inspector: 'Inspector de Código',
  tests: 'Pruebas Automatizadas',
  skill: 'Skill QA Inspector',
};

export default function App() {
  const initialPreset = CODE_PRESETS[0];

  const [section, setSection] = useState<WorkspaceSection>('inspector');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Code & test editor states
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [filename, setFilename] = useState<string>(initialPreset.filename);
  const [language, setLanguage] = useState<CodeLanguage>(initialPreset.language);
  const [code, setCode] = useState<string>(initialPreset.code);
  const [testCode, setTestCode] = useState<string>(initialPreset.testCode);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);

  // Inspection states
  const [inspection, setInspection] = useState<InspectResponse | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  // Test runner states
  const [testResult, setTestResult] = useState<RunTestsResponse | null>(null);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [isGeneratingTests, setIsGeneratingTests] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testRationale, setTestRationale] = useState<string | null>(null);

  // Skill builder states
  const [skillConfig, setSkillConfig] = useState<SkillConfig>(DEFAULT_SKILL_CONFIG);
  const [aiSkillMarkdown, setAiSkillMarkdown] = useState<string | null>(null);
  const [isRefiningSkill, setIsRefiningSkill] = useState(false);
  const [skillError, setSkillError] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<InspectionHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as InspectionHistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 10)));
    } catch {
      // Ignore storage quota issues
    }
  }, [history]);

  const effectiveSkillMarkdown = useMemo(() => {
    return aiSkillMarkdown ?? buildSkillMarkdown(skillConfig);
  }, [aiSkillMarkdown, skillConfig]);

  const handleUpdateSkillConfig = (next: SkillConfig) => {
    setSkillConfig(next);
    setAiSkillMarkdown(null);
  };

  const selectPreset = (presetId: string) => {
    const found = CODE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setFilename(found.filename);
    setLanguage(found.language);
    setCode(found.code);
    setTestCode(found.testCode);
    setHighlightedLine(null);
    setInspection(null);
    setInspectError(null);
    setTestResult(null);
    setTestError(null);
    setTestRationale(null);
    setMobileMenuOpen(false);
  };

  const handleResetPreset = () => {
    const found = CODE_PRESETS.find((p) => p.id === selectedPresetId) ?? CODE_PRESETS[0];
    setCode(found.code);
    setFilename(found.filename);
    setLanguage(found.language);
    setHighlightedLine(null);
    setInspection(null);
    setInspectError(null);
  };

  const pushHistory = (
    insp: InspectResponse,
    tests?: RunTestsResponse | null
  ) => {
    const criticalCount = insp.findings.filter((f) => f.severity === 'critical').length;
    const highCount = insp.findings.filter((f) => f.severity === 'high').length;
    const entry: InspectionHistoryItem = {
      id: `${Date.now()}`,
      filename,
      language,
      timestamp: new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      criticalCount,
      highCount,
      totalFindings: insp.findings.length,
      testsPassed: tests?.passed,
      testsTotal: tests?.total,
      code,
      testCode,
    };
    setHistory((prev) => [entry, ...prev.slice(0, 9)]);
  };

  const runInspection = async () => {
    setIsInspecting(true);
    setInspectError(null);
    setHighlightedLine(null);
    try {
      const res = await fetch('/api/qa/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          language,
          filename,
          rules: ['logic', 'security', 'types', 'reliability', 'performance'],
          useAi: true,
        }),
      });
      const data = (await res.json()) as InspectResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Error del servidor (${res.status})`);
      }
      setInspection(data);
      pushHistory(data, testResult);
    } catch (err: unknown) {
      setInspectError(
        err instanceof Error ? err.message : 'Error inesperado al auditar el código'
      );
    } finally {
      setIsInspecting(false);
    }
  };

  const runTests = async (codeOverride?: string, testOverride?: string) => {
    setIsRunningTests(true);
    setTestError(null);
    try {
      const res = await fetch('/api/qa/run-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: codeOverride ?? code,
          testCode: testOverride ?? testCode,
          language,
        }),
      });
      const data = (await res.json()) as RunTestsResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Error del servidor (${res.status})`);
      }
      setTestResult(data);
    } catch (err: unknown) {
      setTestError(
        err instanceof Error ? err.message : 'Error al ejecutar las pruebas'
      );
    } finally {
      setIsRunningTests(false);
    }
  };

  const generateTests = async (switchToTests = false) => {
    if (switchToTests) setSection('tests');
    setIsGeneratingTests(true);
    setTestError(null);
    setTestRationale(null);
    try {
      const res = await fetch('/api/qa/generate-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          language,
          filename,
          findings: inspection?.findings ?? [],
        }),
      });
      const data = (await res.json()) as GenerateTestsResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Error del servidor (${res.status})`);
      }
      setTestCode(data.testCode);
      setTestRationale(data.rationale);
      await runTests(code, data.testCode);
    } catch (err: unknown) {
      setTestError(
        err instanceof Error ? err.message : 'No se pudo generar la suite de pruebas'
      );
    } finally {
      setIsGeneratingTests(false);
    }
  };

  const handleApplyFix = (fixedCode: string) => {
    setCode(fixedCode);
    setHighlightedLine(null);
    setInspection(null);
    setSection('tests');
    void runTests(fixedCode, testCode);
  };

  const handleRefineSkillWithAi = async () => {
    setIsRefiningSkill(true);
    setSkillError(null);
    try {
      const res = await fetch('/api/qa/generate-skill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(skillConfig),
      });
      const data = (await res.json()) as { markdown?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Error del servidor (${res.status})`);
      }
      if (data.markdown) {
        setAiSkillMarkdown(data.markdown);
      }
    } catch (err: unknown) {
      setSkillError(
        err instanceof Error ? err.message : 'No se pudo generar el SKILL.md con IA'
      );
    } finally {
      setIsRefiningSkill(false);
    }
  };

  const loadHistoryItem = (item: InspectionHistoryItem) => {
    setFilename(item.filename);
    setLanguage(item.language);
    setCode(item.code);
    setTestCode(item.testCode);
    setInspection(null);
    setTestResult(null);
    setSection('inspector');
    setMobileMenuOpen(false);
  };

  const renderPrimaryAction = () => {
    if (section === 'inspector') {
      return (
        <button
          type="button"
          onClick={runInspection}
          disabled={isInspecting}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ScanSearch className="w-4 h-4" />
          {isInspecting ? 'Inspeccionando...' : 'Auditar código'}
        </button>
      );
    }
    if (section === 'tests') {
      return (
        <button
          type="button"
          onClick={() => runTests()}
          disabled={isRunningTests}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          {isRunningTests ? 'Ejecutando...' : 'Ejecutar pruebas'}
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={handleRefineSkillWithAi}
        disabled={isRefiningSkill}
        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <ShieldCheck className="w-4 h-4" />
        {isRefiningSkill ? 'Generando...' : 'Generar Skill con IA'}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="min-h-16 py-2 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setSection('inspector');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          QA Inspector
        </a>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
        {/* Workspace Navigation */}
        <nav aria-label="Módulos del inspector" className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSection('inspector');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              section === 'inspector'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            <ScanSearch className="w-4 h-4 shrink-0" />
            Inspector de Código
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('tests');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              section === 'tests'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            <FlaskConical className="w-4 h-4 shrink-0" />
            Pruebas Automatizadas
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('skill');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              section === 'skill'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            <FileCode2 className="w-4 h-4 shrink-0" />
            Skill QA Inspector
          </button>
        </nav>

        {/* Presets */}
        <div className="pt-4 border-t border-slate-800 space-y-2">
          <div className="px-3 text-xs font-semibold text-slate-400">
            Casos de prueba incluidos
          </div>
          <div className="space-y-1">
            {CODE_PRESETS.map((preset) => {
              const active = selectedPresetId === preset.id && filename === preset.filename;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{preset.title}</div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {preset.filename} · {preset.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* History */}
        {history.length > 0 && (
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <div className="px-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                <History className="w-3.5 h-3.5" />
                Historial reciente
              </span>
              <button
                type="button"
                onClick={() => setHistory([])}
                title="Limpiar historial"
                className="text-slate-500 hover:text-slate-200 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => loadHistoryItem(item)}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-slate-200 truncate">
                      {item.filename}
                    </span>
                    <span className="text-slate-400 font-mono tabular-nums shrink-0">
                      {item.timestamp}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {item.totalFindings} hallazgos · {item.criticalCount + item.highCount} prioritarios
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div id="top" className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-66 bg-slate-900 border-r border-slate-800 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 h-full border-r border-slate-800 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-16 py-2 bg-slate-900 border-b border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Ruta actual" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap shrink-0 hidden sm:inline">
                QA Inspector
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-100 truncate">
                {SECTION_LABELS[section]}
              </span>
              {section !== 'skill' && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs text-slate-400 truncate">
                    {filename}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-4 sm:gap-5 shrink-0">
            {renderPrimaryAction()}

            <div className="flex flex-col items-center pl-4 border-l border-slate-800 shrink-0">
              <img
                src="/assets/aistudio/IPBIM_402bf8ba.jpg"
                alt="Logo IP BIM - BIM Proyectos Integrados SAC"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover bg-black ring-1 ring-amber-500/30 shrink-0"
              />
              <span className="mt-1 text-[11px] font-semibold text-slate-200 leading-none whitespace-nowrap">
                BIM Proyectos Integrados SAC
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {section === 'inspector' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-100">
                    Detección de Errores y Diagnóstico de Código
                  </h1>
                  <p className="text-sm text-slate-400 max-w-2xl">
                    Combina análisis sintáctico y estático determinista con auditoría semántica para localizar bugs, vulnerabilidades y generar parches verificables.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSection('tests');
                      void runTests();
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ir a pruebas automatizadas
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-6">
                  <CodeEditorPanel
                    title="Módulo bajo inspección"
                    filename={filename}
                    onFilenameChange={setFilename}
                    language={language}
                    onLanguageChange={setLanguage}
                    value={code}
                    onChange={(val) => {
                      setCode(val);
                      if (highlightedLine) setHighlightedLine(null);
                    }}
                    highlightedLine={highlightedLine}
                    onReset={handleResetPreset}
                    placeholder="Pega aquí tu código TypeScript o JavaScript..."
                  />
                </div>

                <div className="xl:col-span-6">
                  <FindingsPanel
                    inspection={inspection}
                    isLoading={isInspecting}
                    error={inspectError}
                    onSelectLine={(line) => setHighlightedLine(line)}
                    onApplyFix={handleApplyFix}
                    onRunAudit={runInspection}
                    onGenerateTestsFromFindings={() => generateTests(true)}
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'tests' && (
            <TestRunnerPanel
              filename={filename}
              language={language}
              testCode={testCode}
              onTestCodeChange={setTestCode}
              testResult={testResult}
              isRunning={isRunningTests}
              isGenerating={isGeneratingTests}
              error={testError}
              rationale={testRationale}
              onRunTests={() => runTests()}
              onGenerateTests={() => generateTests(false)}
            />
          )}

          {section === 'skill' && (
            <SkillBuilderView
              config={skillConfig}
              onChangeConfig={handleUpdateSkillConfig}
              markdown={effectiveSkillMarkdown}
              onResetMarkdown={() => {
                setSkillConfig(DEFAULT_SKILL_CONFIG);
                setAiSkillMarkdown(null);
                setSkillError(null);
              }}
              onRefineWithAi={handleRefineSkillWithAi}
              isRefining={isRefiningSkill}
              error={skillError}
            />
          )}
        </main>
      </div>
    </div>
  );
}
