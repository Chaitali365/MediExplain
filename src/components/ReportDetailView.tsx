import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Volume2,
  Square,
  Trash2,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  ArrowDown,
  ArrowUp,
  Loader2,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { safeFetchJson } from '../lib/api.ts';
import { LANGUAGE_LABELS, UI_COPY } from '../lib/i18n.ts';
import { downloadReportPdf } from '../lib/pdfExport.ts';
import type {
  Language,
  MedicalBaselineExplanation,
  MedicalReport,
  ReportExplanation,
  TestResultItem,
} from '../types.ts';

interface ReportDetailViewProps {
  report: MedicalReport;
  language: Language;
  baselineExplanations: MedicalBaselineExplanation[];
  onLanguageChange: (lang: Language) => void;
  onBack: () => void;
  onDeleteReport: (id: string) => void;
  onExplanationSaved: (reportId: string, lang: Language, explanation: ReportExplanation) => void;
  onOpenChatForReport: (reportId: string) => void;
  autoExplain?: boolean;
  onAutoExplainHandled?: () => void;
}

function RangeBar({ item }: { item: TestResultItem }) {
  if (item.value === null || item.refMin === null || item.refMax === null || item.refMax <= item.refMin) {
    return null;
  }
  const span = item.refMax - item.refMin;
  const viewMin = item.refMin - span * 0.35;
  const viewMax = item.refMax + span * 0.35;
  const total = viewMax - viewMin;

  const normalStartPct = ((item.refMin - viewMin) / total) * 100;
  const normalWidthPct = ((item.refMax - item.refMin) / total) * 100;
  const valuePct = Math.max(2, Math.min(98, ((item.value - viewMin) / total) * 100));

  const markerColor =
    item.status === 'high'
      ? 'bg-[#B91C1C]'
      : item.status === 'low'
        ? 'bg-[#B45309]'
        : 'bg-[#0F6E48]';

  return (
    <div className="mt-2 relative h-2 w-full max-w-[180px] rounded-full bg-[#EFF5F1] overflow-visible" aria-hidden="true">
      <div
        className="absolute top-0 bottom-0 bg-[#BCE3CD] rounded-full"
        style={{ left: `${normalStartPct}%`, width: `${normalWidthPct}%` }}
      />
      <div
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full ring-2 ring-white ${markerColor}`}
        style={{ left: `${valuePct}%` }}
      />
    </div>
  );
}

export function ReportDetailView({
  report,
  language,
  baselineExplanations,
  onLanguageChange,
  onBack,
  onDeleteReport,
  onExplanationSaved,
  onOpenChatForReport,
  autoExplain,
  onAutoExplainHandled,
}: ReportDetailViewProps) {
  const copy = UI_COPY[language];
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(0.95);

  const activeExplanation = report.explanations?.[language];
  const abnormalCount = report.results.filter((r) => r.status === 'high' || r.status === 'low').length;
  const normalCount = report.results.filter((r) => r.status === 'normal').length;

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (autoExplain && !activeExplanation && !generating) {
      onAutoExplainHandled?.();
      void handleGenerateExplanation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoExplain, report.id]);

  async function handleGenerateExplanation() {
    setError('');
    setGenerating(true);
    try {
      const data = await safeFetchJson<{ explanation: ReportExplanation }>('/api/reports/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report, language }),
      });
      onExplanationSaved(report.id, language, data.explanation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate explanation right now.');
    } finally {
      setGenerating(false);
    }
  }

  function handleSpeak() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Voice readout is not supported in this browser.');
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    const fallbackText = `${report.reportTitle}. ${report.results.length} tests reviewed. ${normalCount} within range and ${abnormalCount} outside the printed reference range. Please generate an AI explanation for a detailed summary, and always confirm results with your doctor.`;
    const script = activeExplanation
      ? activeExplanation.voiceScript || activeExplanation.overallSummary
      : fallbackText;

    const utterance = new SpeechSynthesisUtterance(script);
    utterance.lang = LANGUAGE_LABELS[language].speechCode;
    utterance.rate = speechRate;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  function renderStatusLabel(status: TestResultItem['status']) {
    if (status === 'high') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
          <ArrowUp className="w-3.5 h-3.5" />
          <span>{copy.high}</span>
        </span>
      );
    }
    if (status === 'low') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
          <ArrowDown className="w-3.5 h-3.5" />
          <span>{copy.low}</span>
        </span>
      );
    }
    if (status === 'normal') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6E48] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{copy.normal}</span>
        </span>
      );
    }
    return <span className="text-xs font-medium text-[#4D6659] whitespace-nowrap">{copy.unknown}</span>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4D6659] hover:text-[#12261D] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Reports</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#EFF5F1] rounded-lg">
            {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  window.speechSynthesis?.cancel();
                  setSpeaking(false);
                  onLanguageChange(lang);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === lang
                    ? 'bg-white text-[#12261D] shadow-sm'
                    : 'text-[#4D6659] hover:text-[#12261D]'
                }`}
              >
                {LANGUAGE_LABELS[lang].native}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={downloadingPdf}
            onClick={async () => {
              setDownloadingPdf(true);
              setError('');
              try {
                await downloadReportPdf(
                  report,
                  activeExplanation,
                  language,
                  baselineExplanations
                );
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : 'Could not generate the PDF summary.'
                );
              } finally {
                setDownloadingPdf(false);
              }
            }}
            className="px-3.5 py-2 text-sm font-medium text-[#12261D] bg-white border border-[#DCE7E0] hover:bg-[#EFF5F1] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            {downloadingPdf ? (
              <Loader2 className="w-4 h-4 text-[#0F6E48] animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-[#0F6E48]" />
            )}
            <span>{downloadingPdf ? 'Preparing PDF...' : copy.downloadPdf}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenChatForReport(report.id)}
            className="px-3.5 py-2 text-sm font-medium text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{copy.askAboutReport}</span>
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="p-2 text-[#4D6659] hover:text-[#B91C1C] bg-white border border-[#DCE7E0] hover:bg-[#FEE2E2]/40 rounded-lg transition-colors"
              aria-label={copy.deleteReport}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-[#FEE2E2] px-3 py-1.5 rounded-lg">
              <span className="text-xs font-medium text-[#B91C1C]">Delete report?</span>
              <button
                type="button"
                onClick={() => onDeleteReport(report.id)}
                className="text-xs font-bold text-[#B91C1C] underline"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-xs font-medium text-[#4D6659] ml-1"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Report Header & Unboxed Metadata */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-6 senior-card">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#4D6659] flex flex-wrap items-center gap-2">
              <span className="text-[#0F6E48] font-semibold">{report.reportType}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{report.reportDate}</span>
              <span aria-hidden="true">·</span>
              <span>{report.labName}</span>
              {report.fastingStatus && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{report.fastingStatus}</span>
                </>
              )}
              {report.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Sample Report</span>
                </>
              )}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
              {report.reportTitle}
            </h1>
            <p className="mt-3 text-sm text-[#4D6659] flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-[#12261D] font-medium">
                {report.results.length} tests reviewed
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0F6E48] font-medium">{normalCount} within range</span>
              <span aria-hidden="true">·</span>
              <span className={abnormalCount > 0 ? 'text-[#B91C1C] font-semibold' : 'text-[#4D6659]'}>
                {abnormalCount} outside range
              </span>
            </p>
          </div>

          {/* Voice Playback Control */}
          <div className="flex flex-wrap items-center gap-3 bg-[#EFF5F1] border border-[#DCE7E0] rounded-lg px-4 py-3 self-start">
            <button
              type="button"
              onClick={handleSpeak}
              className={`px-3.5 py-2 text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                speaking
                  ? 'bg-[#B91C1C] text-white'
                  : 'bg-[#0F6E48] text-white hover:bg-[#0B5537]'
              }`}
            >
              {speaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{copy.stopAudio}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>{copy.listenSummary}</span>
                </>
              )}
            </button>
            <label className="text-xs text-[#4D6659] flex items-center gap-2 whitespace-nowrap">
              <span>Pace</span>
              <select
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="bg-white border border-[#DCE7E0] rounded px-2 py-1 text-xs font-mono text-[#12261D]"
              >
                <option value={0.8}>Slow</option>
                <option value={0.95}>Calm</option>
                <option value={1.15}>Normal</option>
              </select>
            </label>
          </div>
        </div>

        {/* Calm Educational Notice */}
        <div className="mt-5 p-3.5 rounded-lg bg-[#EFF5F1] text-xs text-[#12261D] flex items-start gap-2.5 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#0F6E48] shrink-0 mt-0.5" />
          <span>{copy.disclaimerBanner}</span>
        </div>
      </div>

      {/* AI Explanation Panel */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-6 senior-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFF5F1] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#12261D]">
              Plain-Language Summary ({LANGUAGE_LABELS[language].native})
            </h2>
            <p className="mt-1 text-sm text-[#4D6659]">
              Grounded in verified values from this report and trusted medical reference organizations.
            </p>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateExplanation}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Preparing Summary...</span>
              </>
            ) : (
              <span>
                {activeExplanation ? copy.regenerateExplanation : copy.generateAiExplanation}
              </span>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-sm flex items-start gap-2" role="alert">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {activeExplanation ? (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-[#12261D]">
                {activeExplanation.headline}
              </h3>
              <p className="mt-2 text-base text-[#12261D]/90 leading-relaxed max-w-4xl">
                {activeExplanation.overallSummary}
              </p>
            </div>

            {/* Key Takeaways & Questions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#F7FAF8] border border-[#DCE7E0] rounded-lg p-5">
                <h4 className="text-sm font-semibold text-[#0F6E48]">Key Takeaways</h4>
                <ul className="mt-3 space-y-2 text-sm text-[#12261D] leading-relaxed list-disc pl-5">
                  {activeExplanation.keyTakeaways.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#F7FAF8] border border-[#DCE7E0] rounded-lg p-5">
                <h4 className="text-sm font-semibold text-[#0F6E48]">Questions for Your Doctor</h4>
                <ul className="mt-3 space-y-2 text-sm text-[#12261D] leading-relaxed list-disc pl-5">
                  {activeExplanation.questionsForDoctor.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Highlighted Out-of-Range Findings */}
            {activeExplanation.abnormalHighlights?.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-[#12261D] mb-3">
                  Closer Look at Values Outside Range
                </h4>
                <div className="divide-y divide-[#DCE7E0] border border-[#DCE7E0] rounded-lg">
                  {activeExplanation.abnormalHighlights.map((hl, i) => (
                    <div key={i} className="p-4 sm:p-5 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#12261D]">
                          {hl.testName}{' '}
                          <span className="font-mono text-xs text-[#4D6659]">({hl.shortCode})</span>
                        </p>
                        {renderStatusLabel(hl.status)}
                      </div>
                      <p className="mt-2 text-sm text-[#12261D]/90 leading-relaxed">
                        {hl.plainExplanation}
                      </p>
                      <p className="mt-1.5 text-sm text-[#4D6659]">
                        <span className="font-medium text-[#12261D]">Everyday factors to consider:</span>{' '}
                        {hl.possibleNonDiagnosticFactors}
                      </p>
                      <p className="mt-1.5 text-sm text-[#0F6E48]">
                        <span className="font-medium">Suggested question:</span> {hl.questionToAsk}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Gentle Lifestyle Pointers + Uncertainty */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div>
                <h4 className="text-sm font-semibold text-[#12261D]">General Wellness Pointers</h4>
                <ul className="mt-2 space-y-1.5 text-sm text-[#4D6659] leading-relaxed list-disc pl-5">
                  {activeExplanation.lifestylePointers.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#FEF3C7]/45 border border-[#F5D08A] rounded-lg p-4">
                <h4 className="text-sm font-semibold text-[#92400E]">Understanding Uncertainty</h4>
                <p className="mt-1.5 text-sm text-[#78350F] leading-relaxed">
                  {activeExplanation.uncertaintyNote}
                </p>
              </div>
            </div>

            {activeExplanation.sourcesCited?.length > 0 && (
              <p className="text-xs text-[#4D6659] pt-3 border-t border-[#EFF5F1]">
                Trusted sources referenced: {activeExplanation.sourcesCited.join(' · ')}
              </p>
            )}
          </div>
        ) : (
          <div className="py-8 text-center">
            <p className="text-sm text-[#4D6659] max-w-lg mx-auto">
              Click <span className="font-semibold text-[#12261D]">{copy.generateAiExplanation}</span> to create a calm, step-by-step summary in {LANGUAGE_LABELS[language].name} grounded in your lab values and verified medical references.
            </p>
          </div>
        )}
      </div>

      {/* Test-by-Test Table */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#EFF5F1]">
          <h2 className="text-xl font-bold text-[#12261D]">Test-by-Test Breakdown</h2>
          <p className="mt-1 text-sm text-[#4D6659]">
            Select any row to expand plain-language meaning, medical abbreviations, and verified source links.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#EFF5F1] text-xs font-semibold text-[#4D6659] border-b border-[#DCE7E0]">
                <th className="py-3 px-6">Test</th>
                <th className="py-3 px-4 text-right">Result</th>
                <th className="py-3 px-4">Lab Reference Range</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF5F1] text-sm">
              {report.results.map((item) => {
                const isOpen = expandedRowId === item.id;
                const abbrNote =
                  language === 'hi'
                    ? item.abbreviation?.explanation_hi
                    : language === 'mr'
                      ? item.abbreviation?.explanation_mr
                      : item.abbreviation?.explanation_en;

                return (
                  <React.Fragment key={item.id}>
                    <tr
                      onClick={() => setExpandedRowId(isOpen ? null : item.id)}
                      className={`cursor-pointer transition-colors ${
                        item.status === 'high' || item.status === 'low'
                          ? 'bg-[#FFFBF7] hover:bg-[#FEF3C7]/25'
                          : 'hover:bg-[#F7FAF8]'
                      }`}
                    >
                      <td className="py-4 px-6">
                        <p className="font-semibold text-[#12261D]">{item.testName}</p>
                        <p className="text-xs text-[#4D6659] font-mono mt-0.5">{item.shortCode}</p>
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums">
                        <span className="text-base font-semibold text-[#12261D]">
                          {item.rawValue}
                        </span>
                        <span className="text-xs text-[#4D6659] ml-1.5">{item.unit}</span>
                      </td>
                      <td className="py-4 px-4">
                        <p className="text-xs font-mono text-[#4D6659] tabular-nums">
                          {item.labReferenceText || 'Standard adult range'}
                        </p>
                        <RangeBar item={item} />
                      </td>
                      <td className="py-4 px-4">{renderStatusLabel(item.status)}</td>
                      <td className="py-4 px-6 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F6E48]">
                          <span>{isOpen ? 'Hide' : 'Explain'}</span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </td>
                    </tr>

                    {isOpen && (
                      <tr className="bg-[#F7FAF8]">
                        <td colSpan={5} className="px-6 py-5 border-t border-[#EFF5F1]">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                              <p className="text-xs font-semibold text-[#0F6E48]">
                                What this test measures
                              </p>
                              <p className="mt-1 text-sm text-[#12261D] leading-relaxed">
                                {abbrNote || item.knowledge?.simple_description || 'No additional description found in reference library.'}
                              </p>
                              {item.knowledge?.why_doctors_order && (
                                <p className="mt-2 text-xs text-[#4D6659] leading-relaxed">
                                  <span className="font-medium text-[#12261D]">Why it is ordered:</span>{' '}
                                  {item.knowledge.why_doctors_order}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2 text-sm">
                              {item.status === 'high' && item.knowledge?.when_high_info && (
                                <p className="text-[#12261D]">
                                  <span className="font-semibold text-[#B91C1C]">When above range:</span>{' '}
                                  {item.knowledge.when_high_info}
                                </p>
                              )}
                              {item.status === 'low' && item.knowledge?.when_low_info && (
                                <p className="text-[#12261D]">
                                  <span className="font-semibold text-[#B45309]">When below range:</span>{' '}
                                  {item.knowledge.when_low_info}
                                </p>
                              )}
                              {item.knowledge?.questions_for_doctor && (
                                <p className="text-[#0F6E48] text-xs leading-relaxed">
                                  <span className="font-semibold">Question for doctor:</span>{' '}
                                  {item.knowledge.questions_for_doctor}
                                </p>
                              )}
                              {item.source && (
                                <a
                                  href={item.source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs text-[#4D6659] hover:text-[#0F6E48] underline mt-2"
                                >
                                  <span>{item.source.organization}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
