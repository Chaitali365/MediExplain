import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { MedicalReport, ReportType } from '../types.ts';

interface CompareViewProps {
  reports: MedicalReport[];
  onOpenReport: (reportId: string) => void;
}

export function CompareView({ reports, onOpenReport }: CompareViewProps) {
  const comparableTypes = useMemo(() => {
    const counts = new Map<ReportType, number>();
    for (const r of reports) {
      counts.set(r.reportType, (counts.get(r.reportType) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count >= 2)
      .map(([type]) => type);
  }, [reports]);

  const [selectedType, setSelectedType] = useState<ReportType>(
    comparableTypes[0] ?? 'Lipid Profile'
  );

  const matchingReports = useMemo(() => {
    return reports
      .filter((r) => r.reportType === selectedType)
      .sort((a, b) => a.reportDate.localeCompare(b.reportDate));
  }, [reports, selectedType]);

  const [previousId, setPreviousId] = useState<string>('');
  const [currentId, setCurrentId] = useState<string>('');

  const effectivePrev =
    matchingReports.find((r) => r.id === previousId) ?? matchingReports[0];
  const effectiveCurr =
    matchingReports.find((r) => r.id === currentId) ??
    matchingReports[matchingReports.length - 1];

  const comparisonRows = useMemo(() => {
    if (!effectivePrev || !effectiveCurr || effectivePrev.id === effectiveCurr.id) return [];
    const prevMap = new Map(effectivePrev.results.map((r) => [r.shortCode.toLowerCase(), r]));
    return effectiveCurr.results
      .map((currItem) => {
        const prevItem = prevMap.get(currItem.shortCode.toLowerCase());
        if (!prevItem || prevItem.value === null || currItem.value === null) return null;
        const delta = currItem.value - prevItem.value;
        const pct = prevItem.value !== 0 ? (delta / prevItem.value) * 100 : 0;
        const movedIntoRange =
          (prevItem.status === 'high' || prevItem.status === 'low') &&
          currItem.status === 'normal';
        return {
          shortCode: currItem.shortCode,
          testName: currItem.testName,
          unit: currItem.unit,
          previous: prevItem.value,
          current: currItem.value,
          prevStatus: prevItem.status,
          currStatus: currItem.status,
          delta,
          pct,
          movedIntoRange,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [effectivePrev, effectiveCurr]);

  if (comparableTypes.length === 0) {
    return (
      <div className="max-w-4xl mx-auto bg-white border border-[#DCE7E0] rounded-xl p-10 text-center">
        <h1 className="text-2xl font-bold text-[#12261D]">Compare Previous & Current Reports</h1>
        <p className="mt-2 text-sm text-[#4D6659] max-w-md mx-auto">
          Upload at least two reports of the same panel type (for example, two CBC, Lipid Profile, or Diabetes reports) to view side-by-side trend charts.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
          Compare Reports & Trends
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-[#4D6659]">
          Track how key biomarkers shifted between earlier and newer laboratory panels.
        </p>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#4D6659] mb-2">Select Panel Type</p>
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFF5F1] rounded-lg">
            {comparableTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setSelectedType(type);
                  setPreviousId('');
                  setCurrentId('');
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  selectedType === type
                    ? 'bg-white text-[#12261D] shadow-sm'
                    : 'text-[#4D6659] hover:text-[#12261D]'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
          <div>
            <label className="block text-xs font-medium text-[#4D6659] mb-1">Earlier Report</label>
            <select
              value={effectivePrev?.id ?? ''}
              onChange={(e) => setPreviousId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-white"
            >
              {matchingReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reportDate} — {r.reportTitle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4D6659] mb-1">Newer Report</label>
            <select
              value={effectiveCurr?.id ?? ''}
              onChange={(e) => setCurrentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-white"
            >
              {matchingReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reportDate} — {r.reportTitle}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Chart */}
      {comparisonRows.length > 0 && effectivePrev && effectiveCurr ? (
        <>
          <div className="bg-white border border-[#DCE7E0] rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-[#12261D]">
                  {selectedType}: {effectivePrev.reportDate} vs. {effectiveCurr.reportDate}
                </h2>
                <p className="text-xs text-[#4D6659] mt-0.5">
                  Side-by-side comparison of matching measured markers (values in each test&apos;s printed unit).
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenReport(effectiveCurr.id)}
                  className="text-[#0F6E48] font-medium hover:underline"
                >
                  Open newer report →
                </button>
              </div>
            </div>

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={comparisonRows}
                  margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFF5F1" vertical={false} />
                  <XAxis
                    dataKey="shortCode"
                    tick={{ fill: '#4D6659', fontSize: 12 }}
                    axisLine={{ stroke: '#DCE7E0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#4D6659', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DCE7E0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                  <Bar
                    dataKey="previous"
                    name={`Earlier (${effectivePrev.reportDate})`}
                    fill="#95BCA6"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="current"
                    name={`Current (${effectiveCurr.reportDate})`}
                    fill="#0F6E48"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Numeric Comparison Table */}
          <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-[#EFF5F1] text-xs font-semibold text-[#4D6659] border-b border-[#DCE7E0]">
                    <th className="py-3 px-6">Test</th>
                    <th className="py-3 px-4 text-right">{effectivePrev.reportDate}</th>
                    <th className="py-3 px-4 text-right">{effectiveCurr.reportDate}</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-6">Status Shift</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF5F1] text-sm">
                  {comparisonRows.map((row) => (
                    <tr key={row.shortCode} className="hover:bg-[#F7FAF8]">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-[#12261D]">{row.testName}</p>
                        <p className="text-xs font-mono text-[#4D6659]">{row.shortCode}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4D6659]">
                        {row.previous.toFixed(1)} {row.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#12261D]">
                        {row.current.toFixed(1)} {row.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 justify-end">
                          {row.delta > 0 ? (
                            <TrendingUp className="w-3.5 h-3.5 text-[#4D6659]" />
                          ) : row.delta < 0 ? (
                            <TrendingDown className="w-3.5 h-3.5 text-[#4D6659]" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 text-[#4D6659]" />
                          )}
                          <span>
                            {row.delta > 0 ? '+' : ''}
                            {row.delta.toFixed(1)} ({row.pct > 0 ? '+' : ''}
                            {row.pct.toFixed(1)}%)
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-xs">
                        {row.movedIntoRange ? (
                          <span className="font-semibold text-[#0F6E48]">
                            Moved into reference range
                          </span>
                        ) : (
                          <span className="text-[#4D6659] capitalize">
                            {row.prevStatus} → {row.currStatus}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white border border-[#DCE7E0] rounded-xl p-8 text-center text-sm text-[#4D6659]">
          Choose two different report dates above to display the comparison chart.
        </div>
      )}
    </div>
  );
}
