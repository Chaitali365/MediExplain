export type Language = 'en' | 'hi' | 'mr';

export type ReportType =
  | 'CBC'
  | 'LFT'
  | 'KFT'
  | 'Thyroid'
  | 'Lipid Profile'
  | 'Diabetes'
  | 'General';

export type ResultStatus = 'normal' | 'low' | 'high' | 'unknown';

export interface MedicalSource {
  source_id: string;
  organization: string;
  title: string;
  url: string;
  category: string;
  last_verified: string;
}

export interface MedicalTestKnowledge {
  test_id: string;
  test_name: string;
  short_code: string;
  report_type: string;
  organ_system: string;
  simple_description: string;
  why_doctors_order: string;
  when_high_info: string;
  when_low_info: string;
  questions_for_doctor: string;
  source_id: string;
}

export interface MedicalReferenceRange {
  range_id: string;
  short_code: string;
  report_type: string;
  population: string;
  min_value: number;
  max_value: number;
  unit: string;
  notes: string;
  source_id: string;
}

export interface MedicalAbbreviation {
  abbr: string;
  full_name: string;
  category: string;
  explanation_en: string;
  explanation_hi: string;
  explanation_mr: string;
}

export interface MedicalBaselineExplanation {
  exp_id: string;
  report_type: string;
  language: Language;
  summary_template: string;
  next_steps_note: string;
}

export interface TestResultItem {
  id: string;
  shortCode: string;
  testName: string;
  value: number | null;
  rawValue: string;
  unit: string;
  refMin: number | null;
  refMax: number | null;
  labReferenceText: string;
  status: ResultStatus;
  confidence: number;
  verifiedByUser?: boolean;
  explanation?: string;
  knowledge?: MedicalTestKnowledge;
  source?: MedicalSource;
  abbreviation?: MedicalAbbreviation;
}

export interface ReportExplanation {
  language: Language;
  headline: string;
  overallSummary: string;
  keyTakeaways: string[];
  abnormalHighlights: Array<{
    testName: string;
    shortCode: string;
    status: ResultStatus;
    plainExplanation: string;
    possibleNonDiagnosticFactors: string;
    questionToAsk: string;
  }>;
  uncertaintyNote: string;
  questionsForDoctor: string[];
  lifestylePointers: string[];
  voiceScript: string;
  sourcesCited: string[];
  generatedAt: string;
}

export interface MedicalReport {
  id: string;
  reportTitle: string;
  reportType: ReportType;
  reportDate: string;
  labName: string;
  patientAge?: number | null;
  patientSex?: string;
  fastingStatus?: string;
  isSample: boolean;
  results: TestResultItem[];
  explanations?: Partial<Record<Language, ReportExplanation>>;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  timestamp: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  authProvider: 'google' | 'local' | 'guest';
  preferredLanguage: Language;
  seniorMode: boolean;
  photoURL?: string;
}
