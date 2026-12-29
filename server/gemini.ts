import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  Language,
  MedicalReport,
  ReportExplanation,
  ReportType,
  TestResultItem,
} from '../src/types.ts';
import {
  buildKnowledgeContextForReport,
  enrichResultItem,
  loadKnowledgeStore,
} from './knowledge.ts';

const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function languageLabel(lang: Language): string {
  if (lang === 'hi') return 'Hindi (Devanagari script, simple everyday language suitable for patients and seniors)';
  if (lang === 'mr') return 'Marathi (Devanagari script, simple everyday language suitable for patients and seniors)';
  return 'English (warm, clear, jargon-free everyday language suitable for non-medical readers and seniors)';
}

function parseJsonSafely<T>(rawText: string | undefined, fallbackMsg: string): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new Error(fallbackMsg);
  }
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(withoutFences) as T;
}

export interface ExtractedReportPayload {
  reportTitle: string;
  reportType: ReportType;
  reportDate: string;
  labName: string;
  patientAge: number | null;
  patientSex: string;
  fastingStatus: string;
  results: TestResultItem[];
  extractionNotes: string;
}

export async function extractReportWithGemini(params: {
  fileBuffer?: Buffer;
  mimeType?: string;
  rawText?: string;
  fileName?: string;
}): Promise<ExtractedReportPayload> {
  const ai = getGeminiClient();

  const systemInstruction = `You are a careful medical laboratory report extraction engine for MediExplain AI.
Your ONLY job is to accurately transcribe structured values from the uploaded lab report image, PDF, or pasted text.
Rules:
1. Identify the report type as one of: "CBC", "LFT", "KFT", "Thyroid", "Lipid Profile", "Diabetes", or "General".
2. Extract EVERY visible test row with: shortCode (standard code like Hb, WBC, RBC, PLT, HCT, MCV, ESR, ALT, AST, ALP, TBIL, GGT, ALB, Cr, BUN, eGFR, UA, Na, K, TSH, FT4, FT3, TC, LDL, HDL, TG, VLDL, HbA1c, FBS, PPBS, RBS, INS), testName, value (number or null if non-numeric), rawValue (exact printed value), unit, refMin (number or null), refMax (number or null), labReferenceText (exact printed reference range text from the report), and confidence (0.0 to 1.0 reflecting readability).
3. If a reference range says "< 200", set refMin to 0 and refMax to 200. If it says ">= 90", set refMin to 90 and refMax to null.
4. Never fabricate or guess test values that are not visibly present. If a value is blurry or uncertain, reflect that with a lower confidence (< 0.85) and mention it in extractionNotes.
5. Never include diagnoses or prescription advice.`;

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (params.fileBuffer && params.mimeType) {
    const base64Data = params.fileBuffer.toString('base64');
    if (params.mimeType === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: base64Data,
      });
    } else {
      inputBlocks.push({
        type: 'image',
        mime_type: params.mimeType,
        data: base64Data,
      });
    }
  }

  const textPrompt = params.rawText
    ? `Extract all laboratory test results from the following report text:\n\n${params.rawText}`
    : `Extract all laboratory test results, report metadata, units, and printed reference ranges from this uploaded medical report${params.fileName ? ` (${params.fileName})` : ''}.`;

  inputBlocks.push({ type: 'text', text: textPrompt });

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: inputBlocks,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'minimal' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reportTitle: { type: 'string' },
          reportType: {
            type: 'string',
            enum: ['CBC', 'LFT', 'KFT', 'Thyroid', 'Lipid Profile', 'Diabetes', 'General'],
          },
          reportDate: { type: 'string', description: 'YYYY-MM-DD if found, otherwise empty string' },
          labName: { type: 'string' },
          patientAge: { type: ['number', 'null'] },
          patientSex: { type: 'string' },
          fastingStatus: { type: 'string' },
          extractionNotes: { type: 'string' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shortCode: { type: 'string' },
                testName: { type: 'string' },
                value: { type: ['number', 'null'] },
                rawValue: { type: 'string' },
                unit: { type: 'string' },
                refMin: { type: ['number', 'null'] },
                refMax: { type: ['number', 'null'] },
                labReferenceText: { type: 'string' },
                confidence: { type: 'number' },
              },
              required: ['shortCode', 'testName', 'rawValue', 'unit', 'labReferenceText', 'confidence'],
            },
          },
        },
        required: ['reportTitle', 'reportType', 'results'],
      },
    },
  });

  const parsed = parseJsonSafely<{
    reportTitle: string;
    reportType: ReportType;
    reportDate?: string;
    labName?: string;
    patientAge?: number | null;
    patientSex?: string;
    fastingStatus?: string;
    extractionNotes?: string;
    results: Array<{
      shortCode: string;
      testName: string;
      value?: number | null;
      rawValue: string;
      unit: string;
      refMin?: number | null;
      refMax?: number | null;
      labReferenceText: string;
      confidence: number;
    }>;
  }>(interaction.output_text, 'Could not extract structured values from the report.');

  const today = new Date().toISOString().slice(0, 10);
  const validDate =
    parsed.reportDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.reportDate)
      ? parsed.reportDate
      : today;

  const enrichedResults: TestResultItem[] = (parsed.results ?? []).map((item, idx) => {
    const numericVal =
      typeof item.value === 'number' && Number.isFinite(item.value)
        ? item.value
        : Number.isFinite(Number(item.rawValue))
          ? Number(item.rawValue)
          : null;

    return enrichResultItem(
      {
        id: `ext-${Date.now()}-${idx}`,
        shortCode: item.shortCode || item.testName.slice(0, 6),
        testName: item.testName,
        value: numericVal,
        rawValue: String(item.rawValue ?? ''),
        unit: item.unit ?? '',
        refMin: typeof item.refMin === 'number' && Number.isFinite(item.refMin) ? item.refMin : null,
        refMax: typeof item.refMax === 'number' && Number.isFinite(item.refMax) ? item.refMax : null,
        labReferenceText: item.labReferenceText ?? '',
        confidence:
          typeof item.confidence === 'number'
            ? Math.max(0.1, Math.min(1, item.confidence))
            : 0.9,
        verifiedByUser: false,
      },
      parsed.patientSex
    );
  });

  return {
    reportTitle: parsed.reportTitle || `${parsed.reportType} Report`,
    reportType: parsed.reportType || 'General',
    reportDate: validDate,
    labName: parsed.labName || 'Uploaded Laboratory Report',
    patientAge: typeof parsed.patientAge === 'number' ? parsed.patientAge : null,
    patientSex: parsed.patientSex || '',
    fastingStatus: parsed.fastingStatus || 'Not specified',
    extractionNotes:
      parsed.extractionNotes ||
      'Please compare the extracted numbers below with your original report before relying on them.',
    results: enrichedResults,
  };
}

export async function generateExplanationWithGemini(
  report: MedicalReport,
  language: Language
): Promise<ReportExplanation> {
  const ai = getGeminiClient();
  const context = buildKnowledgeContextForReport(report.reportType, report.results, language);

  const systemInstruction = `You are MediExplain AI, a calm, reassuring healthcare education interpreter.
Write ALL user-facing text in ${languageLabel(language)}.

Strict Safety Rules:
1. NEVER diagnose any disease or medical condition.
2. NEVER prescribe, start, stop, or alter any medication or supplement dosage.
3. Explain clearly that lab values outside a reference range are signals to discuss with a doctor—not a diagnosis—and can be influenced by hydration, fasting, recent exercise, stress, sleep, or lab-to-lab differences.
4. Explicitly explain any uncertainty (such as low extraction confidence, missing fasting status, or single-snapshot readings).
5. Ground every test explanation in the provided trusted medical knowledge and cite the organizations in sourcesCited (e.g., "MedlinePlus", "WHO", "American Heart Association", "American Diabetes Association", "NIDDK", "American Thyroid Association", "ICMR").
6. Create a concise, warm, easy-to-listen voiceScript (4–6 calm sentences) suitable for reading aloud to older adults.`;

  const prompt = `Report Metadata:
- Title: ${report.reportTitle}
- Type: ${report.reportType}
- Date: ${report.reportDate}
- Lab: ${report.labName}
- Patient Age/Sex: ${report.patientAge ?? 'Not provided'} / ${report.patientSex ?? 'Not provided'}
- Fasting Status: ${report.fastingStatus ?? 'Not specified'}

${context}

Generate a complete, reassuring, non-diagnostic report interpretation in ${languageLabel(language)}.`;

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          overallSummary: { type: 'string' },
          keyTakeaways: { type: 'array', items: { type: 'string' } },
          abnormalHighlights: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                testName: { type: 'string' },
                shortCode: { type: 'string' },
                status: { type: 'string', enum: ['low', 'high', 'normal', 'unknown'] },
                plainExplanation: { type: 'string' },
                possibleNonDiagnosticFactors: { type: 'string' },
                questionToAsk: { type: 'string' },
              },
              required: [
                'testName',
                'shortCode',
                'status',
                'plainExplanation',
                'possibleNonDiagnosticFactors',
                'questionToAsk',
              ],
            },
          },
          uncertaintyNote: { type: 'string' },
          questionsForDoctor: { type: 'array', items: { type: 'string' } },
          lifestylePointers: { type: 'array', items: { type: 'string' } },
          voiceScript: { type: 'string' },
          sourcesCited: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'headline',
          'overallSummary',
          'keyTakeaways',
          'abnormalHighlights',
          'uncertaintyNote',
          'questionsForDoctor',
          'lifestylePointers',
          'voiceScript',
          'sourcesCited',
        ],
      },
    },
  });

  const parsed = parseJsonSafely<Omit<ReportExplanation, 'language' | 'generatedAt'>>(
    interaction.output_text,
    'Unable to generate report explanation.'
  );

  return {
    ...parsed,
    language,
    generatedAt: new Date().toISOString(),
  };
}

export async function answerChatWithGemini(params: {
  report: MedicalReport | null;
  question: string;
  history: ChatMessage[];
  language: Language;
}): Promise<{ reply: string; sources: string[] }> {
  const ai = getGeminiClient();
  const store = loadKnowledgeStore();

  const reportContext = params.report
    ? `Active Report:\n- Title: ${params.report.reportTitle} (${params.report.reportType}, ${params.report.reportDate})\n- Lab: ${params.report.labName}\n- Fasting: ${params.report.fastingStatus ?? 'Not specified'}\n\n${buildKnowledgeContextForReport(params.report.reportType, params.report.results, params.language)}`
    : `No specific report selected. Trusted medical sources available:\n${store.sources.map((s) => `- ${s.organization}: ${s.title}`).join('\n')}`;

  const historyLines = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Patient' : 'MediExplain AI'}: ${m.content}`)
    .join('\n');

  const systemInstruction = `You are MediExplain AI, a calm, trustworthy healthcare education assistant.
Respond in ${languageLabel(params.language)}.
Strict Safety Rules:
1. Answer using ONLY the active report values and trusted medical knowledge provided below.
2. NEVER diagnose diseases or prescribe medicines, dosages, or treatment plans.
3. Keep answers clear, empathetic, structured in short readable paragraphs, and easy for seniors and non-medical readers to follow.
4. Explain uncertainty when a value is borderline or depends on symptoms, age, or fasting status.
5. Remind the user gently to confirm any health decisions with their doctor.
6. End by naming the trusted source organizations referenced in the sources list.`;

  const prompt = `${reportContext}

Recent Conversation:
${historyLines || '(No previous messages)'}

Patient Question: ${params.question}`;

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          sources: { type: 'array', items: { type: 'string' } },
        },
        required: ['reply', 'sources'],
      },
    },
  });

  const parsed = parseJsonSafely<{ reply: string; sources: string[] }>(
    interaction.output_text,
    'Unable to generate an answer right now.'
  );

  return {
    reply: parsed.reply,
    sources: Array.isArray(parsed.sources) ? parsed.sources : [],
  };
}
