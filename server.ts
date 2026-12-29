import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  answerChatWithGemini,
  extractReportWithGemini,
  generateExplanationWithGemini,
} from './server/gemini.ts';
import {
  enrichResultItem,
  loadKnowledgeStore,
} from './server/knowledge.ts';
import type { ChatMessage, Language, MedicalReport } from './src/types.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));

// Allowed MIME types for medical report uploads
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, and PNG medical report files are allowed.'));
    }
  },
});

// Preload CSV knowledge datasets at boot
loadKnowledgeStore();

function normalizeLanguage(raw: unknown): Language {
  if (raw === 'hi' || raw === 'mr') return raw;
  return 'en';
}

function getApiErrorStatus(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'The AI service is temporarily busy. Please wait a moment and try again.',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  return { status: 500, message: msg };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  const store = loadKnowledgeStore();
  res.json({
    ok: true,
    datasetsLoaded: {
      sources: store.sources.length,
      tests: store.tests.length,
      referenceRanges: store.referenceRanges.length,
      abbreviations: store.abbreviations.length,
      sampleReports: store.sampleReports.length,
      baselineExplanations: store.explanations.length,
    },
  });
});

// Trusted CSV knowledge & datasets APIs
app.get('/api/knowledge', (_req: Request, res: Response) => {
  const store = loadKnowledgeStore();
  res.json({
    sources: store.sources,
    tests: store.tests,
    referenceRanges: store.referenceRanges,
    abbreviations: store.abbreviations,
    baselineExplanations: store.explanations,
  });
});

app.get('/api/sample-reports', (_req: Request, res: Response) => {
  const store = loadKnowledgeStore();
  res.json({ reports: store.sampleReports });
});

app.get('/api/abbreviations', (req: Request, res: Response) => {
  const store = loadKnowledgeStore();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const items = q
    ? store.abbreviations.filter(
        (a) =>
          a.abbr.toLowerCase().includes(q) ||
          a.full_name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.explanation_en.toLowerCase().includes(q)
      )
    : store.abbreviations;
  res.json({ abbreviations: items });
});

// Enrich user-edited values against trusted CSV knowledge & reference ranges
app.post('/api/reports/enrich', (req: Request, res: Response) => {
  try {
    const body = req.body as {
      results?: Array<{
        id: string;
        shortCode: string;
        testName: string;
        rawValue: string;
        value: number | null;
        unit: string;
        refMin: number | null;
        refMax: number | null;
        labReferenceText: string;
        confidence: number;
        verifiedByUser?: boolean;
      }>;
      patientSex?: string;
    };

    if (!Array.isArray(body.results)) {
      res.status(400).json({ error: 'Invalid results array.' });
      return;
    }

    const enriched = body.results.map((r) =>
      enrichResultItem(
        {
          ...r,
          value:
            typeof r.value === 'number' && Number.isFinite(r.value)
              ? r.value
              : Number.isFinite(Number(r.rawValue))
                ? Number(r.rawValue)
                : null,
        },
        body.patientSex
      )
    );

    res.json({ results: enriched });
  } catch (err) {
    console.error('Error enriching report results:', err);
    res.status(500).json({ error: 'Failed to enrich report values.' });
  }
});

// Upload & extract medical report (PDF, JPG, PNG, or pasted raw text)
app.post('/api/reports/analyze', (req: Request, res: Response) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({
        error: uploadErr instanceof Error ? uploadErr.message : 'Invalid file upload.',
      });
      return;
    }

    try {
      const file = req.file;
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';

      if (!file && !rawText) {
        res.status(400).json({
          error: 'Please upload a PDF/JPG/PNG report or paste laboratory report text.',
        });
        return;
      }

      if (rawText.length > 30000) {
        res.status(400).json({ error: 'Report text is too long (maximum 30,000 characters).' });
        return;
      }

      const normalizedMime =
        file?.mimetype === 'image/jpg' ? 'image/jpeg' : file?.mimetype;

      const extracted = await extractReportWithGemini({
        fileBuffer: file?.buffer,
        mimeType: normalizedMime,
        rawText: rawText || undefined,
        fileName: file?.originalname,
      });

      res.json({ extracted });
    } catch (err) {
      console.error('Error analyzing report:', err);
      const { status, message } = getApiErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });
});

// Generate multilingual AI explanation for a verified report
app.post('/api/reports/explain', async (req: Request, res: Response) => {
  try {
    const body = req.body as { report?: MedicalReport; language?: unknown };
    if (!body.report || !Array.isArray(body.report.results)) {
      res.status(400).json({ error: 'A valid medical report is required.' });
      return;
    }
    const language = normalizeLanguage(body.language);
    const enrichedReport: MedicalReport = {
      ...body.report,
      results: body.report.results.map((r) => enrichResultItem(r, body.report?.patientSex)),
    };

    const explanation = await generateExplanationWithGemini(enrichedReport, language);
    res.json({ explanation });
  } catch (err) {
    console.error('Error generating explanation:', err);
    const { status, message } = getApiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Report-grounded AI chatbot
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      report?: MedicalReport | null;
      question?: unknown;
      history?: ChatMessage[];
      language?: unknown;
    };

    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }
    if (question.length > 2000) {
      res.status(400).json({ error: 'Question is too long (maximum 2,000 characters).' });
      return;
    }

    const language = normalizeLanguage(body.language);
    const history = Array.isArray(body.history) ? body.history : [];
    const report = body.report
      ? {
          ...body.report,
          results: Array.isArray(body.report.results)
            ? body.report.results.map((r) => enrichResultItem(r, body.report?.patientSex))
            : [],
        }
      : null;

    const result = await answerChatWithGemini({
      report,
      question,
      history,
      language,
    });

    res.json(result);
  } catch (err) {
    console.error('Error in chat endpoint:', err);
    const { status, message } = getApiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Ensure unknown /api routes and API errors always return JSON (never HTML)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(
  '/api',
  (
    err: unknown,
    _req: Request,
    res: Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled API error:', err);
    const { status, message } = getApiErrorStatus(err);
    res.status(status).json({ error: message });
  }
);

// Start Vite dev middleware in development or static serving in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediExplain AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
