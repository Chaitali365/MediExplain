import React, { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ClipboardPaste,
} from 'lucide-react';
import { optimizeReportFile, safeFetchJson } from '../lib/api.ts';
import type { MedicalReport, ReportType, TestResultItem } from '../types.ts';

interface UploadReviewViewProps {
  onSaveAndOpenReport: (report: MedicalReport, autoExplain: boolean) => void;
}

const REPORT_TYPES: ReportType[] = [
  'CBC',
  'LFT',
  'KFT',
  'Thyroid',
  'Lipid Profile',
  'Diabetes',
  'General',
];

const SAMPLE_PASTE_TEXT = `GREENVALLEY PATHOLOGY LAB
Patient: Adult Male, 56 yrs | Fasting: 10 Hours | Date: 2026-12-10
LIPID PROFILE PANEL
Total Cholesterol (TC): 214 mg/dL (Ref: < 200 mg/dL)
LDL Cholesterol (LDL): 136 mg/dL (Ref: < 100 mg/dL)
HDL Cholesterol (HDL): 44 mg/dL (Ref: 40 - 80 mg/dL)
Triglycerides (TG): 168 mg/dL (Ref: < 150 mg/dL)
VLDL Cholesterol (VLDL): 34 mg/dL (Ref: 5 - 30 mg/dL)`;

export function UploadReviewView({ onSaveAndOpenReport }: UploadReviewViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inputTab, setInputTab] = useState<'file' | 'paste'>('file');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState('');

  // Editable draft after extraction
  const [draft, setDraft] = useState<{
    reportTitle: string;
    reportType: ReportType;
    reportDate: string;
    labName: string;
    patientAge: string;
    patientSex: string;
    fastingStatus: string;
    extractionNotes: string;
    results: TestResultItem[];
  } | null>(null);
  const [confirmedAccurate, setConfirmedAccurate] = useState(false);
  const [saving, setSaving] = useState(false);

  function validateFile(file: File): string | null {
    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      return 'Please select a PDF, JPG, PNG, or WebP file.';
    }
    if (file.size > 10 * 1024 * 1024) {
      return 'File size must be under 10 MB.';
    }
    return null;
  }

  function handleFileChosen(file: File | undefined) {
    if (!file) return;
    const msg = validateFile(file);
    if (msg) {
      setError(msg);
      return;
    }
    setError('');
    setSelectedFile(file);
  }

  async function handleExtract() {
    setError('');
    setDraft(null);
    setConfirmedAccurate(false);

    if (inputTab === 'file' && !selectedFile) {
      setError('Please choose a PDF, JPG, or PNG medical report file first.');
      return;
    }
    if (inputTab === 'paste' && !rawText.trim()) {
      setError('Please paste your medical report text first.');
      return;
    }

    setExtracting(true);
    try {
      const formData = new FormData();
      if (inputTab === 'file' && selectedFile) {
        const optimizedFile = await optimizeReportFile(selectedFile);
        formData.append('file', optimizedFile);
      } else {
        formData.append('rawText', rawText.trim());
      }

      const data = await safeFetchJson<{
        extracted: {
          reportTitle: string;
          reportType: ReportType;
          reportDate: string;
          labName: string;
          patientAge: number | null;
          patientSex: string;
          fastingStatus: string;
          extractionNotes: string;
          results: TestResultItem[];
        };
      }>('/api/reports/analyze', {
        method: 'POST',
        body: formData,
      });

      const ext = data.extracted;
      setDraft({
        reportTitle: ext.reportTitle,
        reportType: ext.reportType,
        reportDate: ext.reportDate,
        labName: ext.labName,
        patientAge: ext.patientAge != null ? String(ext.patientAge) : '',
        patientSex: ext.patientSex || '',
        fastingStatus: ext.fastingStatus || 'Not specified',
        extractionNotes: ext.extractionNotes || '',
        results: ext.results || [],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Extraction failed. Please check the file clarity and try again.'
      );
    } finally {
      setExtracting(false);
    }
  }

  function updateRow(index: number, patch: Partial<TestResultItem>) {
    if (!draft) return;
    const next = [...draft.results];
    const updated = { ...next[index], ...patch };
    if (patch.rawValue !== undefined) {
      const parsed = Number(patch.rawValue);
      updated.value = Number.isFinite(parsed) && patch.rawValue.trim() !== '' ? parsed : null;
    }
    if (updated.value !== null) {
      if (updated.refMin !== null && updated.value < updated.refMin) updated.status = 'low';
      else if (updated.refMax !== null && updated.value > updated.refMax) updated.status = 'high';
      else if (updated.refMin !== null || updated.refMax !== null) updated.status = 'normal';
    }
    updated.verifiedByUser = true;
    next[index] = updated;
    setDraft({ ...draft, results: next });
  }

  function addEmptyRow() {
    if (!draft) return;
    setDraft({
      ...draft,
      results: [
        ...draft.results,
        {
          id: `manual-${Date.now()}`,
          shortCode: '',
          testName: '',
          value: null,
          rawValue: '',
          unit: '',
          refMin: null,
          refMax: null,
          labReferenceText: '',
          status: 'unknown',
          confidence: 1,
          verifiedByUser: true,
        },
      ],
    });
  }

  function removeRow(index: number) {
    if (!draft) return;
    setDraft({
      ...draft,
      results: draft.results.filter((_, idx) => idx !== index),
    });
  }

  async function handleSave(autoExplain: boolean) {
    if (!draft) return;
    const validResults = draft.results.filter((r) => r.testName.trim() || r.shortCode.trim());
    if (validResults.length === 0) {
      setError('Add at least one test result row before saving.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const data = await safeFetchJson<{ results: TestResultItem[] }>('/api/reports/enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          results: validResults.map((r) => ({ ...r, verifiedByUser: true })),
          patientSex: draft.patientSex,
        }),
      });

      const report: MedicalReport = {
        id: `usr-${Date.now()}`,
        reportTitle: draft.reportTitle.trim() || `${draft.reportType} Report`,
        reportType: draft.reportType,
        reportDate: draft.reportDate || new Date().toISOString().slice(0, 10),
        labName: draft.labName.trim() || 'Uploaded Report',
        patientAge: draft.patientAge ? Number(draft.patientAge) : null,
        patientSex: draft.patientSex || undefined,
        fastingStatus: draft.fastingStatus || undefined,
        isSample: false,
        results: data.results,
        createdAt: new Date().toISOString(),
      };

      onSaveAndOpenReport(report, autoExplain);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
          Upload & Verify Medical Report
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-[#4D6659]">
          Upload a clear PDF, JPG, or PNG lab report (up to 10 MB) or paste report text. You will be able to review every extracted number before generating your explanation.
        </p>
      </div>

      {/* Input Card */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-6 senior-card">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EFF5F1] rounded-lg mb-5">
          <button
            type="button"
            onClick={() => {
              setInputTab('file');
              setError('');
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-2 ${
              inputTab === 'file'
                ? 'bg-white text-[#12261D] shadow-sm'
                : 'text-[#4D6659] hover:text-[#12261D]'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Upload PDF or Image</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInputTab('paste');
              setError('');
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-2 ${
              inputTab === 'paste'
                ? 'bg-white text-[#12261D] shadow-sm'
                : 'text-[#4D6659] hover:text-[#12261D]'
            }`}
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>Paste Report Text</span>
          </button>
        </div>

        {inputTab === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFileChosen(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer border-2 border-dashed rounded-xl p-8 sm:p-12 text-center transition-colors ${
              dragActive
                ? 'border-[#0F6E48] bg-[#E6F4EC]/50'
                : 'border-[#DCE7E0] bg-[#F7FAF8] hover:border-[#0F6E48]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/jpg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0])}
            />
            <FileText className="w-10 h-10 text-[#0F6E48] mx-auto mb-3" />
            {selectedFile ? (
              <div>
                <p className="text-base font-semibold text-[#12261D]">{selectedFile.name}</p>
                <p className="mt-1 text-sm text-[#4D6659] tabular-nums">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB · Click to choose a different file
                </p>
              </div>
            ) : (
              <div>
                <p className="text-base font-semibold text-[#12261D]">
                  Drop your PDF, JPG, or PNG lab report here
                </p>
                <p className="mt-1 text-sm text-[#4D6659]">
                  Or click to browse from your computer or phone · Max 10 MB
                </p>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-4 mb-2">
              <label htmlFor="paste-report" className="text-sm font-medium text-[#12261D]">
                Paste laboratory report text
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_PASTE_TEXT)}
                className="text-xs font-medium text-[#0F6E48] hover:underline whitespace-nowrap"
              >
                Insert sample text to test
              </button>
            </div>
            <textarea
              id="paste-report"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste test names, values, units, and printed reference ranges..."
              className="w-full p-3.5 text-sm font-mono bg-[#F7FAF8] border border-[#DCE7E0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
            />
          </div>
        )}

        {error && (
          <div
            className="mt-4 p-3.5 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-sm flex items-start gap-2"
            role="alert"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#4D6659]">
            Extracted values are shown for your review first — nothing is diagnosed automatically.
          </p>
          <button
            type="button"
            disabled={extracting}
            onClick={handleExtract}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
          >
            {extracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Reading Report...</span>
              </>
            ) : (
              <span>Extract Test Values</span>
            )}
          </button>
        </div>
      </div>

      {/* Extraction Review & Verification Table */}
      {draft && (
        <div className="bg-white border border-[#DCE7E0] rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFF5F1] pb-4">
            <div>
              <h2 className="text-xl font-bold text-[#12261D]">Review & Verify Extracted Values</h2>
              <p className="mt-1 text-sm text-[#4D6659]">{draft.extractionNotes}</p>
            </div>
            <button
              type="button"
              onClick={addEmptyRow}
              className="px-3.5 py-2 text-sm font-medium text-[#0F6E48] bg-[#E6F4EC] hover:bg-[#D1EFE0] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Add Row</span>
            </button>
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4D6659] mb-1">Report Title</label>
              <input
                type="text"
                value={draft.reportTitle}
                onChange={(e) => setDraft({ ...draft, reportTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4D6659] mb-1">Report Panel</label>
              <select
                value={draft.reportType}
                onChange={(e) =>
                  setDraft({ ...draft, reportType: e.target.value as ReportType })
                }
                className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-white"
              >
                {REPORT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4D6659] mb-1">Report Date</label>
              <input
                type="date"
                value={draft.reportDate}
                onChange={(e) => setDraft({ ...draft, reportDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4D6659] mb-1">Fasting Status</label>
              <input
                type="text"
                value={draft.fastingStatus}
                onChange={(e) => setDraft({ ...draft, fastingStatus: e.target.value })}
                placeholder="e.g. Fasting (10 hrs)"
                className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg"
              />
            </div>
          </div>

          {/* Editable Test Table */}
          <div className="overflow-x-auto border border-[#DCE7E0] rounded-lg">
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-[#EFF5F1] text-xs font-semibold text-[#4D6659] border-b border-[#DCE7E0]">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Test Name</th>
                  <th className="py-2.5 px-3">Value</th>
                  <th className="py-2.5 px-3">Unit</th>
                  <th className="py-2.5 px-3">Lab Reference Range</th>
                  <th className="py-2.5 px-3">Confidence</th>
                  <th className="py-2.5 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF5F1] text-sm">
                {draft.results.map((row, idx) => {
                  const lowConfidence = row.confidence < 0.85;
                  return (
                    <tr
                      key={row.id}
                      className={lowConfidence ? 'bg-[#FEF3C7]/40' : 'hover:bg-[#F7FAF8]'}
                    >
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.shortCode}
                          onChange={(e) => updateRow(idx, { shortCode: e.target.value })}
                          className="w-20 px-2 py-1.5 text-sm font-mono border border-[#DCE7E0] rounded bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.testName}
                          onChange={(e) => updateRow(idx, { testName: e.target.value })}
                          className="w-full min-w-[160px] px-2 py-1.5 text-sm border border-[#DCE7E0] rounded bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.rawValue}
                          onChange={(e) => updateRow(idx, { rawValue: e.target.value })}
                          className="w-24 px-2 py-1.5 text-sm font-mono tabular-nums border border-[#DCE7E0] rounded bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) => updateRow(idx, { unit: e.target.value })}
                          className="w-24 px-2 py-1.5 text-sm border border-[#DCE7E0] rounded bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.labReferenceText}
                          onChange={(e) => updateRow(idx, { labReferenceText: e.target.value })}
                          className="w-full min-w-[140px] px-2 py-1.5 text-sm font-mono tabular-nums border border-[#DCE7E0] rounded bg-white"
                        />
                      </td>
                      <td className="p-2 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        {lowConfidence ? (
                          <span className="text-[#B45309] font-semibold">
                            {Math.round(row.confidence * 100)}% — Check
                          </span>
                        ) : (
                          <span className="text-[#0F6E48]">
                            {Math.round(row.confidence * 100)}%
                          </span>
                        )}
                      </td>
                      <td className="p-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-1.5 text-[#4D6659] hover:text-[#B91C1C] rounded hover:bg-[#FEE2E2]/50"
                          aria-label={`Remove ${row.testName || 'row'}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <label className="flex items-start gap-2.5 text-sm text-[#12261D] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedAccurate}
              onChange={(e) => setConfirmedAccurate(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#0F6E48]"
            />
            <span>
              I have checked these extracted values and units against my original lab report.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#EFF5F1]">
            <button
              type="button"
              disabled={saving || !confirmedAccurate}
              onClick={() => handleSave(false)}
              className="px-4 py-2.5 text-sm font-medium text-[#12261D] bg-white border border-[#DCE7E0] hover:bg-[#EFF5F1] rounded-lg transition-colors disabled:opacity-50"
            >
              Save Report Only
            </button>
            <button
              type="button"
              disabled={saving || !confirmedAccurate}
              onClick={() => handleSave(true)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save & Generate Explanation'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
