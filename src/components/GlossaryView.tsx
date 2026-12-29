import React, { useMemo, useState } from 'react';
import { Search, ExternalLink } from 'lucide-react';
import { LANGUAGE_LABELS } from '../lib/i18n.ts';
import type {
  Language,
  MedicalAbbreviation,
  MedicalReferenceRange,
  MedicalSource,
} from '../types.ts';

interface GlossaryViewProps {
  abbreviations: MedicalAbbreviation[];
  referenceRanges: MedicalReferenceRange[];
  sources: MedicalSource[];
  language: Language;
  onLanguageChange: (lang: Language) => void;
  mode?: 'glossary' | 'safety';
}

export function GlossaryView({
  abbreviations,
  referenceRanges,
  sources,
  language,
  onLanguageChange,
  mode = 'glossary',
}: GlossaryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set(abbreviations.map((a) => a.category));
    return ['All', ...Array.from(set)];
  }, [abbreviations]);

  const filteredAbbrs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return abbreviations.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.abbr.toLowerCase().includes(q) ||
        a.full_name.toLowerCase().includes(q) ||
        a.explanation_en.toLowerCase().includes(q) ||
        a.explanation_hi.toLowerCase().includes(q) ||
        a.explanation_mr.toLowerCase().includes(q)
      );
    });
  }, [abbreviations, query, category]);

  if (mode === 'safety') {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
            Safety Principles & Trusted Medical Sources
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#4D6659]">
            How MediExplain AI protects clarity, avoids unsafe claims, and grounds every explanation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              title: 'No Disease Diagnosis',
              body: 'A single out-of-range reading never confirms a diagnosis. We explain common everyday factors and leave diagnosis strictly to your physician.',
            },
            {
              title: 'No Prescriptions or Dosing',
              body: 'MediExplain AI never recommends starting, stopping, or adjusting medicines, vitamins, or supplements.',
            },
            {
              title: 'Human Verification First',
              body: 'After reading a PDF or image, we show extraction confidence and ask you to confirm numbers against the original lab sheet.',
            },
            {
              title: 'Uncertainty Explained Openly',
              body: 'Reference ranges vary slightly between laboratories, altitudes, age groups, and fasting status. We highlight those caveats directly.',
            },
          ].map((item) => (
            <div key={item.title} className="bg-white border border-[#DCE7E0] rounded-xl p-6">
              <h2 className="text-base font-bold text-[#12261D]">{item.title}</h2>
              <p className="mt-2 text-sm text-[#4D6659] leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
          <div className="p-6 border-b border-[#EFF5F1]">
            <h2 className="text-lg font-bold text-[#12261D]">Validated Medical Reference Sources</h2>
            <p className="mt-1 text-sm text-[#4D6659]">
              Loaded directly from our curated medical_sources.csv reference dataset.
            </p>
          </div>
          <div className="divide-y divide-[#EFF5F1]">
            {sources.map((src) => (
              <div
                key={src.source_id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FAF8]"
              >
                <div>
                  <p className="font-semibold text-[#12261D]">{src.title}</p>
                  <p className="text-xs text-[#4D6659] mt-0.5">
                    {src.organization} · {src.category} · Verified {src.last_verified}
                  </p>
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F6E48] hover:underline whitespace-nowrap"
                >
                  <span>Visit source</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
            Medical Abbreviations & Reference Guide
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#4D6659]">
            Plain-language meanings for common lab codes in English, Hindi, and Marathi.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EFF5F1] rounded-lg self-start">
          {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onLanguageChange(lang)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                language === lang ? 'bg-white text-[#12261D] shadow-sm' : 'text-[#4D6659]'
              }`}
            >
              {LANGUAGE_LABELS[lang].native}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#4D6659] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Hb, SGPT, TSH, HbA1c, eGFR..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-[#F7FAF8] focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
          />
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-[#EFF5F1] rounded-lg">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                category === cat ? 'bg-white text-[#12261D] shadow-sm' : 'text-[#4D6659]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Abbreviations List */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#EFF5F1] text-xs font-semibold text-[#4D6659] border-b border-[#DCE7E0]">
                <th className="py-3 px-6">Code</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Panel</th>
                <th className="py-3 px-6">Simple Meaning ({LANGUAGE_LABELS[language].native})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF5F1] text-sm">
              {filteredAbbrs.map((item) => {
                const meaning =
                  language === 'hi'
                    ? item.explanation_hi
                    : language === 'mr'
                      ? item.explanation_mr
                      : item.explanation_en;
                return (
                  <tr key={item.abbr} className="hover:bg-[#F7FAF8]">
                    <td className="py-3.5 px-6 font-mono font-semibold text-[#0F6E48] whitespace-nowrap">
                      {item.abbr}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#12261D]">{item.full_name}</td>
                    <td className="py-3.5 px-4 text-xs text-[#4D6659] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3.5 px-6 text-[#12261D]/90 leading-relaxed">{meaning}</td>
                  </tr>
                );
              })}
              {filteredAbbrs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-[#4D6659]">
                    No medical abbreviations matched &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adult Reference Ranges Summary */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#EFF5F1]">
          <h2 className="text-lg font-bold text-[#12261D]">Standard Adult Reference Ranges</h2>
          <p className="mt-1 text-xs text-[#4D6659]">
            General educational benchmarks only — always prioritize the reference interval printed on your own laboratory report.
          </p>
        </div>
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead className="sticky top-0 bg-[#EFF5F1] text-xs font-semibold text-[#4D6659] border-b border-[#DCE7E0]">
              <tr>
                <th className="py-2.5 px-6">Code</th>
                <th className="py-2.5 px-4">Panel</th>
                <th className="py-2.5 px-4">Group</th>
                <th className="py-2.5 px-4 text-right">Range</th>
                <th className="py-2.5 px-6">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF5F1] text-sm">
              {referenceRanges.map((r) => (
                <tr key={r.range_id} className="hover:bg-[#F7FAF8]">
                  <td className="py-2.5 px-6 font-mono font-medium text-[#0F6E48]">
                    {r.short_code}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#4D6659]">{r.report_type}</td>
                  <td className="py-2.5 px-4 text-xs text-[#12261D]">{r.population}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#12261D] whitespace-nowrap">
                    {r.min_value} – {r.max_value} {r.unit}
                  </td>
                  <td className="py-2.5 px-6 text-xs text-[#4D6659]">{r.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
