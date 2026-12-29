import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Upload,
  FileText,
  TrendingUp,
  MessageSquare,
  BookOpen,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  Search,
  ChevronRight,
  Eye,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { LandingView } from './components/LandingView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { UploadReviewView } from './components/UploadReviewView.tsx';
import { ReportDetailView } from './components/ReportDetailView.tsx';
import { CompareView } from './components/CompareView.tsx';
import { ChatView } from './components/ChatView.tsx';
import { GlossaryView } from './components/GlossaryView.tsx';
import { safeFetchJson } from './lib/api.ts';
import { signOutFirebase } from './lib/firebase.ts';
import { LANGUAGE_LABELS, UI_COPY } from './lib/i18n.ts';
import {
  createGuestProfile,
  getSavedSession,
  loadHiddenSampleIds,
  loadUserReports,
  saveHiddenSampleIds,
  saveSession,
  saveUserPreferences,
  saveUserReports,
} from './lib/storage.ts';
import type {
  Language,
  MedicalAbbreviation,
  MedicalBaselineExplanation,
  MedicalReferenceRange,
  MedicalReport,
  MedicalSource,
  ReportExplanation,
  ReportType,
  UserProfile,
} from './types.ts';

type ViewKey =
  | 'overview'
  | 'upload'
  | 'reports'
  | 'detail'
  | 'compare'
  | 'chat'
  | 'glossary'
  | 'safety';

const PANEL_FILTERS: Array<'All' | ReportType> = [
  'All',
  'CBC',
  'LFT',
  'KFT',
  'Thyroid',
  'Lipid Profile',
  'Diabetes',
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(() => getSavedSession());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<ViewKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [language, setLanguage] = useState<Language>(() => getSavedSession()?.preferredLanguage ?? 'en');
  const [seniorMode, setSeniorMode] = useState<boolean>(() => getSavedSession()?.seniorMode ?? false);

  const [sampleReports, setSampleReports] = useState<MedicalReport[]>([]);
  const [userReports, setUserReports] = useState<MedicalReport[]>([]);
  const [hiddenSampleIds, setHiddenSampleIds] = useState<string[]>([]);
  const [abbreviations, setAbbreviations] = useState<MedicalAbbreviation[]>([]);
  const [referenceRanges, setReferenceRanges] = useState<MedicalReferenceRange[]>([]);
  const [sources, setSources] = useState<MedicalSource[]>([]);
  const [baselineExplanations, setBaselineExplanations] = useState<MedicalBaselineExplanation[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeReportId, setActiveReportId] = useState<string>('');
  const [autoExplainReportId, setAutoExplainReportId] = useState<string | null>(null);
  const [chatReportId, setChatReportId] = useState<string>('');

  const [panelFilter, setPanelFilter] = useState<'All' | ReportType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const copy = UI_COPY[language];

  // Apply senior-friendly large text mode to root HTML
  useEffect(() => {
    document.documentElement.classList.toggle('senior-mode', seniorMode);
  }, [seniorMode]);

  // Persist user preferences
  useEffect(() => {
    if (!user) return;
    saveUserPreferences(user.id, { preferredLanguage: language, seniorMode });
    saveSession({ ...user, preferredLanguage: language, seniorMode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, seniorMode]);

  // Load CSV-backed knowledge & sample reports from Express server
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setDataLoading(true);
      setLoadError('');
      try {
        const [kData, rData] = await Promise.all([
          safeFetchJson<{
            abbreviations?: MedicalAbbreviation[];
            referenceRanges?: MedicalReferenceRange[];
            sources?: MedicalSource[];
            baselineExplanations?: MedicalBaselineExplanation[];
          }>('/api/knowledge'),
          safeFetchJson<{ reports?: MedicalReport[] }>('/api/sample-reports'),
        ]);
        if (cancelled) return;
        setAbbreviations(kData.abbreviations ?? []);
        setReferenceRanges(kData.referenceRanges ?? []);
        setSources(kData.sources ?? []);
        setBaselineExplanations(kData.baselineExplanations ?? []);
        setSampleReports(rData.reports ?? []);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load reference library.');
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load user-specific saved reports whenever account changes
  useEffect(() => {
    if (!user) {
      setUserReports([]);
      setHiddenSampleIds([]);
      return;
    }
    setUserReports(loadUserReports(user.id));
    setHiddenSampleIds(loadHiddenSampleIds(user.id));
    setLanguage(user.preferredLanguage ?? 'en');
    setSeniorMode(Boolean(user.seniorMode));
  }, [user?.id]);

  // Merge user reports + visible sample reports (sorted newest first)
  const allReports = useMemo(() => {
    const visibleSamples = sampleReports.filter((s) => !hiddenSampleIds.includes(s.id));
    return [...userReports, ...visibleSamples].sort((a, b) =>
      b.reportDate.localeCompare(a.reportDate)
    );
  }, [userReports, sampleReports, hiddenSampleIds]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allReports.filter((r) => {
      if (panelFilter !== 'All' && r.reportType !== panelFilter) return false;
      if (!q) return true;
      return (
        r.reportTitle.toLowerCase().includes(q) ||
        r.reportType.toLowerCase().includes(q) ||
        r.labName.toLowerCase().includes(q) ||
        r.results.some(
          (res) =>
            res.testName.toLowerCase().includes(q) ||
            res.shortCode.toLowerCase().includes(q)
        )
      );
    });
  }, [allReports, panelFilter, searchQuery]);

  const activeReport = allReports.find((r) => r.id === activeReportId) ?? null;

  const stats = useMemo(() => {
    const totalTests = allReports.reduce((sum, r) => sum + r.results.length, 0);
    const outOfRange = allReports.reduce(
      (sum, r) => sum + r.results.filter((t) => t.status === 'high' || t.status === 'low').length,
      0
    );
    const panelsTracked = new Set(allReports.map((r) => r.reportType)).size;
    return { totalReports: allReports.length, totalTests, outOfRange, panelsTracked };
  }, [allReports]);

  // Mini overview trend series (Hemoglobin & LDL across dates)
  const lipidTrend = useMemo(() => {
    return allReports
      .filter((r) => r.reportType === 'Lipid Profile')
      .sort((a, b) => a.reportDate.localeCompare(b.reportDate))
      .map((r) => ({
        date: r.reportDate,
        LDL: r.results.find((t) => t.shortCode.toUpperCase() === 'LDL')?.value ?? null,
        HDL: r.results.find((t) => t.shortCode.toUpperCase() === 'HDL')?.value ?? null,
        TC: r.results.find((t) => t.shortCode.toUpperCase() === 'TC')?.value ?? null,
      }));
  }, [allReports]);

  function handleAuthenticated(profile: UserProfile) {
    setUser(profile);
    setActiveView('overview');
  }

  async function handleSignOut() {
    window.speechSynthesis?.cancel();
    if (user?.authProvider === 'google') {
      try {
        await signOutFirebase();
      } catch {
        // Ignore sign-out errors cleanly
      }
    }
    saveSession(null);
    setUser(null);
    setActiveView('overview');
    setActiveReportId('');
  }

  function handleSaveAndOpenReport(report: MedicalReport, autoExplain: boolean) {
    if (!user) return;
    const next = [report, ...userReports];
    setUserReports(next);
    saveUserReports(user.id, next);
    setActiveReportId(report.id);
    setAutoExplainReportId(autoExplain ? report.id : null);
    setActiveView('detail');
  }

  function handleExplanationSaved(
    reportId: string,
    lang: Language,
    explanation: ReportExplanation
  ) {
    if (!user) return;
    const isUserOwned = userReports.some((r) => r.id === reportId);
    if (isUserOwned) {
      const next = userReports.map((r) =>
        r.id === reportId
          ? { ...r, explanations: { ...(r.explanations ?? {}), [lang]: explanation } }
          : r
      );
      setUserReports(next);
      saveUserReports(user.id, next);
    } else {
      setSampleReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, explanations: { ...(r.explanations ?? {}), [lang]: explanation } }
            : r
        )
      );
    }
  }

  function handleDeleteReport(reportId: string) {
    if (!user) return;
    const isUserOwned = userReports.some((r) => r.id === reportId);
    if (isUserOwned) {
      const next = userReports.filter((r) => r.id !== reportId);
      setUserReports(next);
      saveUserReports(user.id, next);
    } else {
      const nextHidden = [...hiddenSampleIds, reportId];
      setHiddenSampleIds(nextHidden);
      saveHiddenSampleIds(user.id, nextHidden);
    }
    setConfirmDeleteId(null);
    if (activeReportId === reportId) {
      setActiveReportId('');
      setActiveView('reports');
    }
  }

  function openReport(reportId: string) {
    setActiveReportId(reportId);
    setAutoExplainReportId(null);
    setActiveView('detail');
    setMobileMenuOpen(false);
  }

  function navigate(view: ViewKey) {
    setActiveView(view);
    setMobileMenuOpen(false);
  }

  if (!user) {
    return (
      <>
        <LandingView
          onOpenAuth={() => setAuthModalOpen(true)}
          onEnterGuest={() => handleAuthenticated(createGuestProfile())}
        />
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  const navItems: Array<{ key: ViewKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: copy.navOverview, icon: LayoutDashboard },
    { key: 'upload', label: copy.navUpload, icon: Upload },
    { key: 'reports', label: copy.navReports, icon: FileText },
    { key: 'compare', label: copy.navCompare, icon: TrendingUp },
    { key: 'chat', label: copy.navChat, icon: MessageSquare },
    { key: 'glossary', label: copy.navGlossary, icon: BookOpen },
    { key: 'safety', label: copy.navSafety, icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#12261D] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DCE7E0] z-30">
        <div className="h-16 px-6 flex items-center border-b border-[#EFF5F1]">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="text-lg font-bold tracking-tight text-[#0F6E48] whitespace-nowrap"
          >
            MediExplain AI
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === item.key || (activeView === 'detail' && item.key === 'reports');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E6F4EC] text-[#0F6E48]'
                    : 'text-[#4D6659] hover:bg-[#EFF5F1] hover:text-[#12261D]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EFF5F1] space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#12261D] truncate">{user.name}</p>
              <p className="text-xs text-[#4D6659] truncate">
                {user.authProvider === 'guest' ? 'Guest session' : user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-2 text-[#4D6659] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEE2E2]/50 shrink-0"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#12261D]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#DCE7E0] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#EFF5F1]">
              <span className="text-lg font-bold text-[#0F6E48]">MediExplain AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-[#4D6659] rounded-lg"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium ${
                      isActive ? 'bg-[#E6F4EC] text-[#0F6E48]' : 'text-[#4D6659]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#EFF5F1] flex items-center justify-between">
              <span className="text-sm font-medium truncate">{user.name}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-xs font-medium text-[#B91C1C]"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-[#DCE7E0] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#12261D] rounded-lg hover:bg-[#EFF5F1]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[#4D6659] truncate">
              {activeView === 'detail' && activeReport
                ? `${copy.navReports} / ${activeReport.reportType}`
                : navItems.find((n) => n.key === activeView)?.label ?? 'Overview'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSeniorMode((prev) => !prev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                seniorMode
                  ? 'bg-[#E6F4EC] border-[#0F6E48] text-[#0F6E48]'
                  : 'bg-white border-[#DCE7E0] text-[#4D6659] hover:text-[#12261D]'
              }`}
              title="Toggle larger text and touch targets for comfortable reading"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {seniorMode ? copy.seniorModeOn : copy.seniorMode}
              </span>
            </button>

            <select
              aria-label="Select display language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="px-2.5 py-1.5 text-xs font-medium bg-[#EFF5F1] border border-[#DCE7E0] rounded-lg text-[#12261D]"
            >
              {(['en', 'hi', 'mr'] as Language[]).map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_LABELS[l].native}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => navigate('upload')}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors whitespace-nowrap"
            >
              {copy.uploadReport}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8">
          {loadError && (
            <div className="mb-6 p-4 rounded-xl bg-[#FEE2E2] text-[#B91C1D] text-sm" role="alert">
              {loadError}
            </div>
          )}

          {activeView === 'overview' && (
            <div className="max-w-6xl mx-auto space-y-8">
              {/* Welcome Header */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
                    Welcome, {user.name.split(' ')[0]}
                  </h1>
                  <p className="mt-1 text-sm sm:text-base text-[#4D6659]">
                    Your medical reports, plain-language explanations, and trend comparisons in one calm place.
                  </p>
                </div>
                <p className="text-xs text-[#4D6659] max-w-xs sm:text-right">
                  {copy.disclaimerBanner}
                </p>
              </div>

              {/* Single-level 4-metric strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DCE7E0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#DCE7E0]">
                {[
                  { label: 'Reports Stored', value: stats.totalReports },
                  { label: 'Panels Covered', value: stats.panelsTracked },
                  { label: 'Test Results Tracked', value: stats.totalTests },
                  { label: 'Values Outside Range', value: stats.outOfRange },
                ].map((stat) => (
                  <div key={stat.label} className="p-5 sm:p-6">
                    <p className="text-xs font-medium text-[#4D6659]">{stat.label}</p>
                    <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#12261D]">
                      {dataLoading ? '—' : stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Overview Trend + Quick Actions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-8 bg-white border border-[#DCE7E0] rounded-xl p-6 flex flex-col">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div>
                      <h2 className="text-base font-bold text-[#12261D]">
                        Lipid Profile Trend Snapshot
                      </h2>
                      <p className="text-xs text-[#4D6659]">
                        LDL &amp; Total Cholesterol across saved reports (mg/dL)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('compare')}
                      className="text-xs font-semibold text-[#0F6E48] hover:underline whitespace-nowrap"
                    >
                      Open full comparison →
                    </button>
                  </div>

                  {lipidTrend.length >= 2 ? (
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={lipidTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EFF5F1" vertical={false} />
                          <XAxis
                            dataKey="date"
                            tick={{ fill: '#4D6659', fontSize: 12 }}
                            axisLine={{ stroke: '#DCE7E0' }}
                            tickLine={false}
                          />
                          <YAxis tick={{ fill: '#4D6659', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              borderColor: '#DCE7E0',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="TC"
                            name="Total Cholesterol"
                            stroke="#0F6E48"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#0F6E48' }}
                          />
                          <Line
                            type="monotone"
                            dataKey="LDL"
                            name="LDL Cholesterol"
                            stroke="#B45309"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#B45309' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-sm text-[#4D6659] py-10">
                      Upload two Lipid Profile reports to visualize your trend here.
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 bg-white border border-[#DCE7E0] rounded-xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#12261D]">Quick Actions</h2>
                    <p className="mt-1 text-xs text-[#4D6659]">
                      Start from a new lab report or ask about a result.
                    </p>
                    <div className="mt-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => navigate('upload')}
                        className="w-full text-left px-4 py-3 rounded-lg bg-[#E6F4EC] hover:bg-[#D1EFE0] text-[#0F6E48] text-sm font-semibold flex items-center justify-between transition-colors"
                      >
                        <span>Upload PDF / JPG / PNG Report</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChatReportId(allReports[0]?.id ?? '');
                          navigate('chat');
                        }}
                        className="w-full text-left px-4 py-3 rounded-lg bg-[#F7FAF8] hover:bg-[#EFF5F1] border border-[#DCE7E0] text-[#12261D] text-sm font-medium flex items-center justify-between transition-colors"
                      >
                        <span>Ask MediExplain AI a Question</span>
                        <ChevronRight className="w-4 h-4 text-[#4D6659]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('glossary')}
                        className="w-full text-left px-4 py-3 rounded-lg bg-[#F7FAF8] hover:bg-[#EFF5F1] border border-[#DCE7E0] text-[#12261D] text-sm font-medium flex items-center justify-between transition-colors"
                      >
                        <span>Look Up Medical Abbreviations</span>
                        <ChevronRight className="w-4 h-4 text-[#4D6659]" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Reports */}
              <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
                <div className="p-6 border-b border-[#EFF5F1] flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-[#12261D]">Recent Medical Reports</h2>
                  <button
                    type="button"
                    onClick={() => navigate('reports')}
                    className="text-sm font-medium text-[#0F6E48] hover:underline"
                  >
                    View all {allReports.length} reports →
                  </button>
                </div>
                <div className="divide-y divide-[#EFF5F1]">
                  {allReports.slice(0, 5).map((r) => {
                    const flagged = r.results.filter((t) => t.status === 'high' || t.status === 'low').length;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => openReport(r.id)}
                        className="w-full text-left px-6 py-4 hover:bg-[#F7FAF8] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-[#12261D]">{r.reportTitle}</p>
                          <p className="text-xs text-[#4D6659] mt-0.5 tabular-nums">
                            {r.reportType} · {r.reportDate} · {r.labName}
                            {r.isSample ? ' · Sample' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-xs shrink-0 tabular-nums">
                          <span className="text-[#4D6659]">{r.results.length} tests</span>
                          <span className={flagged > 0 ? 'font-semibold text-[#B91C1C]' : 'font-semibold text-[#0F6E48]'}>
                            {flagged > 0 ? `${flagged} outside range` : 'All within range'}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#4D6659]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeView === 'reports' && (
            <div className="max-w-6xl mx-auto space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#12261D] tracking-tight">
                  My Report History
                </h1>
                <p className="mt-1 text-sm sm:text-base text-[#4D6659]">
                  Search, inspect, compare, or securely remove any stored report.
                </p>
              </div>

              <div className="bg-white border border-[#DCE7E0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#4D6659] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search reports, labs, or test names..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-[#F7FAF8] focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
                  />
                </div>

                <div className="flex flex-wrap gap-1 p-1 bg-[#EFF5F1] rounded-lg">
                  {PANEL_FILTERS.map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setPanelFilter(pf)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                        panelFilter === pf ? 'bg-white text-[#12261D] shadow-sm' : 'text-[#4D6659]'
                      }`}
                    >
                      {pf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#DCE7E0] rounded-xl overflow-hidden">
                {filteredReports.length === 0 ? (
                  <div className="py-12 px-6 text-center">
                    <p className="text-sm text-[#4D6659]">No reports matched your filter.</p>
                    <button
                      type="button"
                      onClick={() => navigate('upload')}
                      className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#0F6E48] rounded-lg"
                    >
                      Upload New Report
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFF5F1]">
                    {filteredReports.map((r) => {
                      const flagged = r.results.filter((t) => t.status === 'high' || t.status === 'low').length;
                      const isConfirming = confirmDeleteId === r.id;
                      return (
                        <div
                          key={r.id}
                          className="px-6 py-4 hover:bg-[#F7FAF8] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => openReport(r.id)}
                            className="text-left flex-1 min-w-0"
                          >
                            <p className="font-semibold text-[#12261D] truncate">{r.reportTitle}</p>
                            <p className="text-xs text-[#4D6659] mt-0.5 tabular-nums">
                              {r.reportType} · {r.reportDate} · {r.labName} · {r.results.length} tests
                              {r.isSample ? ' · Sample' : ''}
                            </p>
                          </button>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                                flagged > 0 ? 'text-[#B91C1C]' : 'text-[#0F6E48]'
                              }`}
                            >
                              {flagged > 0 ? `${flagged} outside range` : 'Within range'}
                            </span>
                            {!isConfirming ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(r.id)}
                                className="p-2 text-[#4D6659] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEE2E2]/50"
                                aria-label={`Delete ${r.reportTitle}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-2 bg-[#FEE2E2] px-2.5 py-1 rounded-lg text-xs">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReport(r.id)}
                                  className="font-bold text-[#B91C1C] underline"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[#4D6659]"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeView === 'upload' && (
            <UploadReviewView onSaveAndOpenReport={handleSaveAndOpenReport} />
          )}

          {activeView === 'detail' && activeReport && (
            <ReportDetailView
              report={activeReport}
              language={language}
              baselineExplanations={baselineExplanations}
              onLanguageChange={setLanguage}
              onBack={() => navigate('reports')}
              onDeleteReport={handleDeleteReport}
              onExplanationSaved={handleExplanationSaved}
              onOpenChatForReport={(id) => {
                setChatReportId(id);
                navigate('chat');
              }}
              autoExplain={autoExplainReportId === activeReport.id}
              onAutoExplainHandled={() => setAutoExplainReportId(null)}
            />
          )}

          {activeView === 'compare' && (
            <CompareView reports={allReports} onOpenReport={openReport} />
          )}

          {activeView === 'chat' && (
            <ChatView
              userId={user.id}
              reports={allReports}
              selectedReportId={chatReportId}
              onSelectReportId={setChatReportId}
              language={language}
              onLanguageChange={setLanguage}
            />
          )}

          {activeView === 'glossary' && (
            <GlossaryView
              abbreviations={abbreviations}
              referenceRanges={referenceRanges}
              sources={sources}
              language={language}
              onLanguageChange={setLanguage}
              mode="glossary"
            />
          )}

          {activeView === 'safety' && (
            <GlossaryView
              abbreviations={abbreviations}
              referenceRanges={referenceRanges}
              sources={sources}
              language={language}
              onLanguageChange={setLanguage}
              mode="safety"
            />
          )}
        </main>
      </div>
    </div>
  );
}
