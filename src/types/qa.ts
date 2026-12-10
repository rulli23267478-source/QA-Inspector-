export type CodeLanguage = 'typescript' | 'javascript';

export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';

export type FindingCategory =
  | 'syntax'
  | 'logic'
  | 'security'
  | 'performance'
  | 'types'
  | 'reliability';

export type FindingSource = 'static' | 'ai';

export interface CodeFinding {
  id: string;
  severity: SeverityLevel;
  category: FindingCategory;
  source: FindingSource;
  ruleId: string;
  line: number;
  column?: number;
  title: string;
  description: string;
  suggestion: string;
  codeSnippet?: string;
}

export interface RecommendedTest {
  name: string;
  target: string;
  rationale: string;
}

export interface InspectResponse {
  summary: string;
  compiledOk: boolean;
  findings: CodeFinding[];
  fixedCode: string;
  recommendedTests: RecommendedTest[];
  aiWarning?: string;
  analyzedAt: string;
  durationMs: number;
}

export interface TestCaseResult {
  id: string;
  suite: string;
  name: string;
  status: 'passed' | 'failed';
  durationMs: number;
  errorMessage?: string;
  expected?: string;
  actual?: string;
}

export interface RunTestsResponse {
  compiledOk: boolean;
  compileError?: string;
  total: number;
  passed: number;
  failed: number;
  durationMs: number;
  results: TestCaseResult[];
  logs: string[];
  executedAt: string;
}

export interface GenerateTestsResponse {
  testCode: string;
  testCountEstimate: number;
  rationale: string;
}

export interface SkillConfig {
  skillName: string;
  targetStack: 'typescript-react' | 'node-express' | 'fullstack-web' | 'generic-js';
  strictness: 'standard' | 'strict' | 'paranoid';
  capabilities: {
    staticAnalysis: boolean;
    securityAudit: boolean;
    unitTestAutomation: boolean;
    edgeCaseFuzzing: boolean;
    autoFixPatch: boolean;
    regressionGuard: boolean;
  };
  customRules: string;
}

export interface InspectionHistoryItem {
  id: string;
  filename: string;
  language: CodeLanguage;
  timestamp: string;
  criticalCount: number;
  highCount: number;
  totalFindings: number;
  testsPassed?: number;
  testsTotal?: number;
  code: string;
  testCode: string;
}
