import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import type {
  Language,
  MedicalAbbreviation,
  MedicalBaselineExplanation,
  MedicalReferenceRange,
  MedicalReport,
  MedicalSource,
  MedicalTestKnowledge,
  ReportType,
  ResultStatus,
  TestResultItem,
} from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');

function readCsvFile<T extends Record<string, string>>(filename: string): T[] {
  const safePath = path.resolve(DATA_DIR, filename);
  if (!safePath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid dataset path.');
  }
  const content = fs.readFileSync(safePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as T[];
}

export interface KnowledgeStore {
  sources: MedicalSource[];
  sourcesById: Map<string, MedicalSource>;
  tests: MedicalTestKnowledge[];
  testsByCode: Map<string, MedicalTestKnowledge>;
  referenceRanges: MedicalReferenceRange[];
  abbreviations: MedicalAbbreviation[];
  abbreviationsByCode: Map<string, MedicalAbbreviation>;
  explanations: MedicalBaselineExplanation[];
  sampleReports: MedicalReport[];
}

let cachedStore: KnowledgeStore | null = null;

function parseReportType(raw: string): ReportType {
  const allowed: ReportType[] = [
    'CBC',
    'LFT',
    'KFT',
    'Thyroid',
    'Lipid Profile',
    'Diabetes',
    'General',
  ];
  const found = allowed.find((t) => t.toLowerCase() === raw.trim().toLowerCase());
  return found ?? 'General';
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

const CODE_ALIASES: Record<string, string> = {
  SGPT: 'ALT',
  SGOT: 'AST',
  HGB: 'HB',
  HEMOGLOBIN: 'HB',
  HAEMOGLOBIN: 'HB',
  CREATININE: 'CR',
  SERUMCREATININE: 'CR',
  CHOLESTEROL: 'TC',
  TOTALCHOLESTEROL: 'TC',
  TRIGLYCERIDES: 'TG',
  FASTINGGLUCOSE: 'FBS',
  FASTINGBLOODSUGAR: 'FBS',
  A1C: 'HBA1C',
  GLYCOSYLATEDHEMOGLOBIN: 'HBA1C',
  PLATELETS: 'PLT',
  PLATELETCOUNT: 'PLT',
  TOTALBILIRUBIN: 'TBIL',
  ALBUMIN: 'ALB',
  URICACID: 'UA',
  SODIUM: 'NA',
  POTASSIUM: 'K',
};

export function resolveShortCode(codeOrName: string): string {
  const cleaned = normalizeCode(codeOrName);
  return CODE_ALIASES[cleaned] ?? cleaned;
}

export function loadKnowledgeStore(): KnowledgeStore {
  if (cachedStore) return cachedStore;

  const sources = readCsvFile<Record<string, string>>('medical_sources.csv').map((r) => ({
    source_id: r.source_id,
    organization: r.organization,
    title: r.title,
    url: r.url,
    category: r.category,
    last_verified: r.last_verified,
  }));
  const sourcesById = new Map(sources.map((s) => [s.source_id, s]));

  const tests = readCsvFile<Record<string, string>>('medical_test_knowledge.csv').map((r) => ({
    test_id: r.test_id,
    test_name: r.test_name,
    short_code: r.short_code,
    report_type: r.report_type,
    organ_system: r.organ_system,
    simple_description: r.simple_description,
    why_doctors_order: r.why_doctors_order,
    when_high_info: r.when_high_info,
    when_low_info: r.when_low_info,
    questions_for_doctor: r.questions_for_doctor,
    source_id: r.source_id,
  }));
  const testsByCode = new Map<string, MedicalTestKnowledge>();
  for (const t of tests) {
    testsByCode.set(normalizeCode(t.short_code), t);
  }

  const referenceRanges = readCsvFile<Record<string, string>>('medical_reference_ranges.csv').map((r) => ({
    range_id: r.range_id,
    short_code: r.short_code,
    report_type: r.report_type,
    population: r.population,
    min_value: Number(r.min_value),
    max_value: Number(r.max_value),
    unit: r.unit,
    notes: r.notes,
    source_id: r.source_id,
  }));

  const abbreviations = readCsvFile<Record<string, string>>('medical_abbreviations.csv').map((r) => ({
    abbr: r.abbr,
    full_name: r.full_name,
    category: r.category,
    explanation_en: r.explanation_en,
    explanation_hi: r.explanation_hi,
    explanation_mr: r.explanation_mr,
  }));
  const abbreviationsByCode = new Map<string, MedicalAbbreviation>();
  for (const a of abbreviations) {
    abbreviationsByCode.set(normalizeCode(a.abbr), a);
  }

  const explanations = readCsvFile<Record<string, string>>('medical_explanations.csv').map((r) => ({
    exp_id: r.exp_id,
    report_type: r.report_type,
    language: (['en', 'hi', 'mr'].includes(r.language) ? r.language : 'en') as Language,
    summary_template: r.summary_template,
    next_steps_note: r.next_steps_note,
  }));

  const reportRows = readCsvFile<Record<string, string>>('medical_reports.csv');
  const resultRows = readCsvFile<Record<string, string>>('medical_report_results.csv');

  const sampleReports: MedicalReport[] = reportRows.map((rr) => {
    const matchingResults = resultRows
      .filter((res) => res.report_id === rr.report_id)
      .map((res): TestResultItem => {
        const canonical = resolveShortCode(res.short_code);
        const knowledge = testsByCode.get(canonical);
        const source = knowledge ? sourcesById.get(knowledge.source_id) : undefined;
        const abbreviation =
          abbreviationsByCode.get(normalizeCode(res.short_code)) ??
          abbreviationsByCode.get(canonical);
        const statusRaw = res.status.trim().toLowerCase();
        const status: ResultStatus =
          statusRaw === 'low' || statusRaw === 'high' || statusRaw === 'normal'
            ? statusRaw
            : 'unknown';
        return {
          id: res.result_id,
          shortCode: res.short_code,
          testName: res.test_name,
          value: Number.isFinite(Number(res.value)) ? Number(res.value) : null,
          rawValue: res.value,
          unit: res.unit,
          refMin: Number.isFinite(Number(res.ref_min)) ? Number(res.ref_min) : null,
          refMax: Number.isFinite(Number(res.ref_max)) ? Number(res.ref_max) : null,
          labReferenceText: res.lab_reference_text,
          status,
          confidence: Number.isFinite(Number(res.confidence)) ? Number(res.confidence) : 0.95,
          verifiedByUser: true,
          knowledge,
          source,
          abbreviation,
        };
      });

    return {
      id: rr.report_id,
      reportTitle: rr.report_title,
      reportType: parseReportType(rr.report_type),
      reportDate: rr.report_date,
      labName: rr.lab_name,
      patientAge: rr.patient_age ? Number(rr.patient_age) : null,
      patientSex: rr.patient_sex || undefined,
      fastingStatus: rr.fasting_status || undefined,
      isSample: true,
      results: matchingResults,
      createdAt: `${rr.report_date}T09:00:00Z`,
    };
  });

  cachedStore = {
    sources,
    sourcesById,
    tests,
    testsByCode,
    referenceRanges,
    abbreviations,
    abbreviationsByCode,
    explanations,
    sampleReports,
  };

  return cachedStore;
}

export function findReferenceRange(
  shortCode: string,
  patientSex?: string
): MedicalReferenceRange | undefined {
  const store = loadKnowledgeStore();
  const canonical = resolveShortCode(shortCode);
  const candidates = store.referenceRanges.filter(
    (r) => resolveShortCode(r.short_code) === canonical
  );
  if (candidates.length === 0) return undefined;
  const sex = (patientSex || '').toLowerCase();
  if (sex.startsWith('f')) {
    const female = candidates.find((c) => c.population.toLowerCase().includes('female'));
    if (female) return female;
  } else if (sex.startsWith('m')) {
    const male = candidates.find((c) => c.population.toLowerCase().includes('male'));
    if (male) return male;
  }
  return candidates[0];
}

export function computeStatus(
  value: number | null,
  refMin: number | null,
  refMax: number | null
): ResultStatus {
  if (value === null || !Number.isFinite(value)) return 'unknown';
  if (refMin !== null && Number.isFinite(refMin) && value < refMin) return 'low';
  if (refMax !== null && Number.isFinite(refMax) && value > refMax) return 'high';
  if (refMin !== null || refMax !== null) return 'normal';
  return 'unknown';
}

export function enrichResultItem(
  item: Omit<TestResultItem, 'knowledge' | 'source' | 'abbreviation' | 'status'> & {
    status?: ResultStatus;
  },
  patientSex?: string
): TestResultItem {
  const store = loadKnowledgeStore();
  const canonical = resolveShortCode(item.shortCode || item.testName);
  const knowledge =
    store.testsByCode.get(canonical) ??
    store.tests.find(
      (t) =>
        t.test_name.toLowerCase() === item.testName.trim().toLowerCase() ||
        item.testName.toLowerCase().includes(t.test_name.toLowerCase())
    );
  const source = knowledge ? store.sourcesById.get(knowledge.source_id) : undefined;
  const abbreviation =
    store.abbreviationsByCode.get(normalizeCode(item.shortCode)) ??
    store.abbreviationsByCode.get(canonical);

  let refMin = item.refMin;
  let refMax = item.refMax;
  let labReferenceText = item.labReferenceText;

  if (refMin === null && refMax === null) {
    const fallbackRange = findReferenceRange(canonical, patientSex);
    if (fallbackRange) {
      refMin = fallbackRange.min_value;
      refMax = fallbackRange.max_value;
      if (!labReferenceText) {
        labReferenceText = `${fallbackRange.min_value} - ${fallbackRange.max_value} ${fallbackRange.unit} (standard adult ref)`;
      }
    }
  }

  const status = computeStatus(item.value, refMin, refMax);

  return {
    ...item,
    refMin,
    refMax,
    labReferenceText,
    status: status !== 'unknown' ? status : item.status ?? 'unknown',
    knowledge,
    source,
    abbreviation,
  };
}

export function getBaselineExplanation(
  reportType: ReportType,
  language: Language
): MedicalBaselineExplanation | undefined {
  const store = loadKnowledgeStore();
  return store.explanations.find(
    (e) =>
      e.report_type.toLowerCase() === reportType.toLowerCase() &&
      e.language === language
  );
}

export function buildKnowledgeContextForReport(
  reportType: ReportType,
  results: TestResultItem[],
  language: Language
): string {
  const store = loadKnowledgeStore();
  const baseline = getBaselineExplanation(reportType, language);
  const sourceSet = new Map<string, MedicalSource>();

  const testLines = results.map((r) => {
    const knowledge = r.knowledge ?? store.testsByCode.get(resolveShortCode(r.shortCode));
    const source = knowledge ? store.sourcesById.get(knowledge.source_id) : undefined;
    if (source) sourceSet.set(source.source_id, source);
    return [
      `- ${r.testName} (${r.shortCode}): ${r.rawValue} ${r.unit} | Lab Range: ${r.labReferenceText || 'Not provided'} | Status: ${r.status.toUpperCase()} | Extraction confidence: ${Math.round((r.confidence ?? 0.95) * 100)}%`,
      knowledge
        ? `  Knowledge [${source?.organization || 'Trusted Source'}]: ${knowledge.simple_description} | When high: ${knowledge.when_high_info} | When low: ${knowledge.when_low_info} | Suggested question: ${knowledge.questions_for_doctor}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const relevantSources = Array.from(sourceSet.values());
  if (relevantSources.length === 0) {
    const fallback = store.sources.filter(
      (s) => s.category === reportType || s.category === 'General'
    );
    for (const s of fallback) sourceSet.set(s.source_id, s);
  }

  const sourcesText = Array.from(sourceSet.values())
    .map((s) => `[${s.source_id}] ${s.organization} — ${s.title} (${s.last_verified})`)
    .join('\n');

  return [
    baseline
      ? `Validated Baseline Tone (${language}): ${baseline.summary_template} Next step guidance: ${baseline.next_steps_note}`
      : '',
    'Extracted Lab Results & Matched Reference Knowledge:',
    testLines.join('\n'),
    'Trusted Medical Sources:',
    sourcesText,
  ]
    .filter(Boolean)
    .join('\n\n');
}
