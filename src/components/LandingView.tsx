import React from 'react';
import {
  FileText,
  Languages,
  TrendingUp,
  Volume2,
  ShieldCheck,
  ArrowRight,
  BookOpen,
} from 'lucide-react';

interface LandingViewProps {
  onOpenAuth: () => void;
  onEnterGuest: () => void;
}

export function LandingView({ onOpenAuth, onEnterGuest }: LandingViewProps) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#12261D] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7FAF8]/95 backdrop-blur-sm border-b border-[#DCE7E0]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0F6E48] whitespace-nowrap shrink-0"
          >
            MediExplain AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4D6659]">
            <a href="#how-it-works" className="hover:text-[#12261D] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#supported-panels" className="hover:text-[#12261D] transition-colors whitespace-nowrap shrink-0">
              Report Panels
            </a>
            <a href="#languages" className="hover:text-[#12261D] transition-colors whitespace-nowrap shrink-0">
              Languages
            </a>
            <a href="#safety" className="hover:text-[#12261D] transition-colors whitespace-nowrap shrink-0">
              Safety
            </a>
          </nav>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#0F6E48] mb-3">
                Plain-language lab interpretation · English, Hindi, Marathi
              </p>
              <h1 className="text-[clamp(2.25rem,4.2vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-[#12261D] max-w-xl">
                Understand every medical report without the confusion.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#4D6659] leading-relaxed max-w-xl">
                Upload a PDF or photo of your blood test and get calm, test-by-test explanations grounded in trusted medical references—complete with trend charts, voice readout, and a printable summary for your next doctor visit.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onEnterGuest}
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Open Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-6 py-3 text-sm font-medium text-[#12261D] bg-white border border-[#DCE7E0] hover:bg-[#EFF5F1] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Create Private Account
                </button>
              </div>

              <p className="mt-6 text-xs text-[#4D6659]">
                Educational guidance only · Never diagnoses or prescribes medicines · Supports PDF, JPG, and PNG
              </p>
            </div>

            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#DCE7E0] bg-gradient-to-br from-[#E6F4EC] to-[#EFF5F1] min-h-[320px] lg:min-h-[460px]">
              <img
                src="/src/assets/images/hero_medical_clarity_1798527169776.jpg"
                alt="Older couple calmly reviewing a medical laboratory report together in a bright sunlit home"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
              />
            </div>
          </div>

          {/* Full-width 4-column capability strip beneath hero */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#DCE7E0] rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DCE7E0]">
            {[
              {
                icon: FileText,
                title: '6 Core Lab Panels',
                desc: 'CBC, LFT, KFT, Thyroid, Lipid Profile, and Diabetes reports.',
              },
              {
                icon: Languages,
                title: '3 Languages',
                desc: 'Clear explanations in English, Hindi (हिन्दी), and Marathi (मराठी).',
              },
              {
                icon: Volume2,
                title: 'Voice & Senior Mode',
                desc: 'Larger accessible typography with gentle read-aloud narration.',
              },
              {
                icon: TrendingUp,
                title: 'Trend Comparisons',
                desc: 'Track changes between past and current lab reports side by side.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="p-6">
                  <Icon className="w-5 h-5 text-[#0F6E48] mb-3" />
                  <h2 className="text-base font-semibold text-[#12261D]">{item.title}</h2>
                  <p className="mt-1 text-sm text-[#4D6659] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="bg-white border-y border-[#DCE7E0] py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#DCE7E0] bg-[#EFF5F1] min-h-[280px] relative">
              <img
                src="/src/assets/images/clinical_lab_minimal_1798527170208.jpg"
                alt="Bright modern diagnostic clinic interior with white marble and soft green seating"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
              />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#0F6E48]">How MediExplain AI works</p>
              <h2 className="mt-2 text-3xl font-bold text-[#12261D] tracking-tight">
                Structured verification before every explanation
              </h2>
              <p className="mt-3 text-base text-[#4D6659] max-w-2xl">
                Unlike generic summaries, every uploaded lab sheet passes through a transparent check so you can confirm the numbers before reading your explanation.
              </p>

              <div className="mt-8 divide-y divide-[#DCE7E0]">
                {[
                  {
                    num: '01.',
                    title: 'Upload PDF, JPG, PNG, or paste text',
                    body: 'Optical extraction reads test names, numerical values, units, and the exact reference ranges printed by your laboratory.',
                  },
                  {
                    num: '02.',
                    title: 'Verify extracted values & abbreviations',
                    body: 'Check every reading side by side with confidence notes. Adjust any blurry digits before saving to your private history.',
                  },
                  {
                    num: '03.',
                    title: 'Read, listen, compare, and share',
                    body: 'Get grounded explanations citing WHO, MedlinePlus, NIDDK, AHA, ATA, ADA, and ICMR references—ready to download as a PDF for your doctor.',
                  },
                ].map((step) => (
                  <div key={step.num} className="py-5 flex gap-5">
                    <span className="font-mono text-sm font-medium text-[#0F6E48] tabular-nums pt-0.5">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-[#12261D]">{step.title}</h3>
                      <p className="mt-1 text-sm text-[#4D6659] leading-relaxed">{step.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Supported Panels + Languages */}
        <section id="supported-panels" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#0F6E48]">Validated Knowledge Base</p>
            <h2 className="mt-2 text-3xl font-bold text-[#12261D] tracking-tight">
              Comprehensive coverage across everyday lab panels
            </h2>
            <p className="mt-3 text-base text-[#4D6659]">
              Sample reports are preloaded so you can explore charts, multilingual summaries, voice narration, and PDF export right away.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                name: 'Complete Blood Count (CBC)',
                markers: 'Hemoglobin · WBC · RBC · Platelets · Hematocrit · MCV · ESR',
              },
              {
                name: 'Liver Function Test (LFT)',
                markers: 'ALT (SGPT) · AST (SGOT) · ALP · Bilirubin · GGT · Albumin',
              },
              {
                name: 'Kidney Function Test (KFT)',
                markers: 'Creatinine · BUN · eGFR · Uric Acid · Sodium · Potassium',
              },
              {
                name: 'Thyroid Profile',
                markers: 'TSH · Free T4 (FT4) · Free T3 (FT3) · Anti-TPO Antibodies',
              },
              {
                name: 'Lipid Profile',
                markers: 'Total Cholesterol · LDL · HDL · Triglycerides · VLDL',
              },
              {
                name: 'Diabetes & Glucose Panel',
                markers: 'HbA1c · Fasting Glucose (FBS) · PPBS · RBS · Fasting Insulin',
              },
            ].map((panel) => (
              <div
                key={panel.name}
                className="bg-white border border-[#DCE7E0] rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#12261D]">{panel.name}</h3>
                  <p className="mt-2 text-sm text-[#4D6659] leading-relaxed">{panel.markers}</p>
                </div>
                <div className="mt-4 pt-4 border-t border-[#EFF5F1] text-xs text-[#0F6E48] font-medium flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Plain-language definitions included</span>
                </div>
              </div>
            ))}
          </div>

          {/* Multilingual strip */}
          <div id="languages" className="mt-12 bg-white border border-[#DCE7E0] rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h3 className="text-xl font-bold text-[#12261D]">
                Designed for families across English, Hindi, and Marathi
              </h3>
              <p className="mt-1.5 text-sm text-[#4D6659] max-w-xl">
                Switch language anytime inside a report to read abbreviations, overall summaries, doctor questions, and listen aloud comfortably.
              </p>
            </div>
            <div className="flex items-center gap-6 text-base font-semibold text-[#0F6E48] shrink-0">
              <span>English</span>
              <span aria-hidden="true" className="text-[#DCE7E0]">·</span>
              <span>हिन्दी</span>
              <span aria-hidden="true" className="text-[#DCE7E0]">·</span>
              <span>मराठी</span>
            </div>
          </div>
        </section>

        {/* Safety Commitment */}
        <section id="safety" className="bg-white border-t border-[#DCE7E0] py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-8 bg-[#EFF5F1] border border-[#DCE7E0] rounded-2xl p-6 sm:p-10">
              <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white shrink-0 bg-[#DCE7E0]">
                <img
                  src="/src/assets/images/doctor_consultation_avatar_1798527166709.jpg"
                  alt="Smiling physician in a white coat representing clinician-reviewed guidance"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F6E48]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Built with patient safety first</span>
                </div>
                <h2 className="mt-1.5 text-2xl font-bold text-[#12261D]">
                  Clarity that supports—never replaces—your physician
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#4D6659] leading-relaxed max-w-3xl">
                  MediExplain AI never diagnoses conditions, never recommends starting or stopping medication, always highlights when a reading depends on fasting or lab variation, and provides specific questions you can bring to your next appointment.
                </p>
              </div>

              <button
                type="button"
                onClick={onEnterGuest}
                className="px-5 py-3 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Explore Sample Reports
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE7E0] bg-[#F7FAF8] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#4D6659]">
          <p className="font-semibold text-[#12261D]">MediExplain AI</p>
          <p>
            Educational health information only · Sources: WHO, MedlinePlus, NIDDK, AHA, ATA, ADA, ICMR
          </p>
        </div>
      </footer>
    </div>
  );
}
