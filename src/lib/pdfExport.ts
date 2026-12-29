import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Language,
  MedicalBaselineExplanation,
  MedicalReport,
  ReportExplanation,
  TestResultItem,
} from '../types.ts';

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

interface PdfSectionData {
  title: string;
  metaLine: string;
  noticeTitle: string;
  noticeBody: string;
  summaryTitle: string;
  headline: string;
  overallSummary: string;
  takeawaysTitle: string;
  keyTakeaways: string[];
  resultsTitle: string;
  abnormalTitle: string;
  abnormalItems: Array<{
    label: string;
    status: string;
    body: string;
    factors?: string;
    question?: string;
  }>;
  breakdownTitle: string;
  breakdownItems: Array<{
    label: string;
    valueText: string;
    status: string;
    description: string;
    whyOrdered?: string;
    question?: string;
  }>;
  questionsTitle: string;
  questions: string[];
  lifestyleTitle: string;
  lifestylePointers: string[];
  uncertaintyTitle: string;
  uncertaintyNote: string;
  sourcesLabel: string;
  sources: string[];
}

function getTestPlainMeaning(item: TestResultItem, language: Language): string {
  if (language === 'hi' && item.abbreviation?.explanation_hi) {
    return item.abbreviation.explanation_hi;
  }
  if (language === 'mr' && item.abbreviation?.explanation_mr) {
    return item.abbreviation.explanation_mr;
  }
  if (item.knowledge?.simple_description) {
    return item.knowledge.simple_description;
  }
  if (item.abbreviation?.explanation_en) {
    return item.abbreviation.explanation_en;
  }
  if (item.explanation) {
    return item.explanation;
  }
  return language === 'hi'
    ? 'इस जांच के मान को अपनी लैब की सामान्य सीमा और डॉक्टर की सलाह के साथ देखें।'
    : language === 'mr'
      ? 'या चाचणीचे मूल्य तुमच्या लॅबच्या सामान्य मर्यादेशी व डॉक्टरांच्या सल्ल्याशी जुळवून पहा.'
      : 'Review this reading alongside your laboratory reference range and discuss its context with your doctor.';
}

function statusDisplayLabel(status: TestResultItem['status'], language: Language): string {
  if (language === 'hi') {
    if (status === 'high') return 'सीमा से अधिक';
    if (status === 'low') return 'सीमा से कम';
    if (status === 'normal') return 'सामान्य सीमा में';
    return 'समीक्षा करें';
  }
  if (language === 'mr') {
    if (status === 'high') return 'मर्यादेपेक्षा जास्त';
    if (status === 'low') return 'मर्यादेपेक्षा कमी';
    if (status === 'normal') return 'सामान्य मर्यादेत';
    return 'तपासा';
  }
  if (status === 'high') return 'ABOVE RANGE';
  if (status === 'low') return 'BELOW RANGE';
  if (status === 'normal') return 'WITHIN RANGE';
  return 'REVIEW';
}

function buildSectionData(
  report: MedicalReport,
  explanation: ReportExplanation | undefined,
  baseline: MedicalBaselineExplanation | undefined,
  language: Language
): PdfSectionData {
  const normalCount = report.results.filter((r) => r.status === 'normal').length;
  const highCount = report.results.filter((r) => r.status === 'high').length;
  const lowCount = report.results.filter((r) => r.status === 'low').length;
  const flaggedResults = report.results.filter((r) => r.status === 'high' || r.status === 'low');

  const metaParts = [
    `${language === 'hi' ? 'पैनल' : language === 'mr' ? 'पॅनेल' : 'Panel'}: ${report.reportType}`,
    `${language === 'hi' ? 'तारीख' : language === 'mr' ? 'दिनांक' : 'Date'}: ${report.reportDate}`,
    `${language === 'hi' ? 'लैब' : language === 'mr' ? 'लॅब' : 'Lab'}: ${report.labName}`,
    report.fastingStatus
      ? `${language === 'hi' ? 'उपवास' : language === 'mr' ? 'उपाशीपोटी' : 'Fasting'}: ${report.fastingStatus}`
      : '',
  ].filter(Boolean);

  // Collect all unique trusted sources from results + explanation
  const sourceSet = new Set<string>(explanation?.sourcesCited ?? []);
  for (const r of report.results) {
    if (r.source?.organization) sourceSet.add(r.source.organization);
  }
  const sources = Array.from(sourceSet);

  // Summary fallback when AI explanation wasn't generated yet
  const fallbackHeadline =
    language === 'hi'
      ? `${report.reportType} रिपोर्ट का सरल अवलोकन`
      : language === 'mr'
        ? `${report.reportType} अहवालाचा सोपा आढावा`
        : `Plain-Language Overview of Your ${report.reportType} Report`;

  const countsSentence =
    language === 'hi'
      ? `इस रिपोर्ट में कुल ${report.results.length} जांचें शामिल हैं: ${normalCount} सामान्य सीमा के भीतर, ${highCount} सीमा से अधिक, और ${lowCount} सीमा से कम।`
      : language === 'mr'
        ? `या अहवालात एकूण ${report.results.length} चाचण्या आहेत: ${normalCount} सामान्य मर्यादेत, ${highCount} मर्यादेपेक्षा जास्त, आणि ${lowCount} मर्यादेपेक्षा कमी.`
        : `This report includes ${report.results.length} reviewed test results: ${normalCount} within the printed reference range, ${highCount} above range, and ${lowCount} below range.`;

  const fallbackSummary = baseline
    ? `${countsSentence} ${baseline.summary_template}`
    : `${countsSentence} ${
        language === 'hi'
          ? 'संदर्भ सीमा के बाहर के मान हमेशा बीमारी का निदान नहीं होते; इन्हें अपने डॉक्टर के साथ मिलकर समझना सबसे सुरक्षित है।'
          : language === 'mr'
            ? 'मर्यादेबाहेरील मूल्ये नेहमीच आजाराचे निदान नसतात; त्यांचा अर्थ तुमच्या डॉक्टरांकडून समजावून घेणे सर्वात योग्य आहे.'
            : 'Values outside a laboratory reference range are signals to discuss with your physician rather than a standalone diagnosis. Hydration, recent meals, sleep, and lab-to-lab variation can all influence results.'
      }`;

  const fallbackTakeaways: string[] = [countsSentence];
  if (flaggedResults.length > 0) {
    const names = flaggedResults.map((r) => `${r.testName} (${r.shortCode})`).join(', ');
    fallbackTakeaways.push(
      language === 'hi'
        ? `ध्यान देने योग्य मान: ${names}। इन्हें डॉक्टर से दिखाकर संदर्भ समझें।`
        : language === 'mr'
          ? `डॉक्टरांशी चर्चा करण्याजोग्या चाचण्या: ${names}.`
          : `Tests outside the reference range to review with your doctor: ${names}.`
    );
  } else {
    fallbackTakeaways.push(
      language === 'hi'
        ? 'सभी सूचीबद्ध मान आपकी लैब की सामान्य सीमा के भीतर दिखाई दे रहे हैं।'
        : language === 'mr'
          ? 'सर्व नोंदवलेली मूल्ये तुमच्या लॅबच्या सामान्य मर्यादेत आहेत.'
          : 'All listed values fall within the laboratory reference intervals shown on this report.'
    );
  }
  if (baseline?.next_steps_note) {
    fallbackTakeaways.push(baseline.next_steps_note);
  }

  // Abnormal highlights (AI preferred, knowledge-base fallback)
  const abnormalItems =
    explanation?.abnormalHighlights && explanation.abnormalHighlights.length > 0
      ? explanation.abnormalHighlights.map((h) => ({
          label: `${h.testName} (${h.shortCode})`,
          status: statusDisplayLabel(h.status, language),
          body: h.plainExplanation,
          factors: h.possibleNonDiagnosticFactors,
          question: h.questionToAsk,
        }))
      : flaggedResults.map((r) => ({
          label: `${r.testName} (${r.shortCode}) — ${r.rawValue} ${r.unit}`.trim(),
          status: statusDisplayLabel(r.status, language),
          body: getTestPlainMeaning(r, language),
          factors:
            r.status === 'high'
              ? r.knowledge?.when_high_info
              : r.status === 'low'
                ? r.knowledge?.when_low_info
                : undefined,
          question: r.knowledge?.questions_for_doctor,
        }));

  // Complete test-by-test plain-language explanations for EVERY test
  const breakdownItems = report.results.map((r) => ({
    label: `${r.testName} (${r.shortCode})`,
    valueText: `${r.rawValue} ${r.unit}`.trim() + (r.labReferenceText ? `  |  Ref: ${r.labReferenceText}` : ''),
    status: statusDisplayLabel(r.status, language),
    description: getTestPlainMeaning(r, language),
    whyOrdered: r.knowledge?.why_doctors_order,
    question: r.knowledge?.questions_for_doctor,
  }));

  // Questions for doctor (AI preferred, curated fallback)
  const questionSet = new Set<string>(explanation?.questionsForDoctor ?? []);
  if (questionSet.size === 0) {
    for (const r of report.results) {
      if (r.knowledge?.questions_for_doctor && (r.status !== 'normal' || questionSet.size < 4)) {
        questionSet.add(r.knowledge.questions_for_doctor);
      }
    }
    if (baseline?.next_steps_note) questionSet.add(baseline.next_steps_note);
  }

  const lifestylePointers =
    explanation?.lifestylePointers && explanation.lifestylePointers.length > 0
      ? explanation.lifestylePointers
      : language === 'hi'
        ? [
            'जांच से पहले और दिन भर पर्याप्त पानी पिएं तथा भोजन की आदत का रिकॉर्ड रखें।',
            'अपने डॉक्टर की सलाह के बिना किसी भी दवा या सप्लीमेंट में बदलाव न करें।',
            'पिछली और नई रिपोर्ट की तुलना एक साथ रखकर अपनी अगली जांच पर ले जाएं।',
          ]
        : language === 'mr'
          ? [
              'तपासणीपूर्वी व दिवसभरात पुरेसे पाणी प्या आणि आहाराची नोंद ठेवा.',
              'डॉक्टरांच्या सल्ल्याशिवाय कोणतेही औषध किंवा सप्लीमेंट बदलू नका.',
              'मागील आणि नवीन अहवालांची तुलना पुढील भेटीत डॉक्टरांना दाखवा.',
            ]
          : [
              'Stay well hydrated and note whether the blood draw was fasting or after a meal.',
              'Never start, stop, or adjust any medication or supplement without consulting your doctor.',
              'Bring earlier reports along to your appointment so your clinician can evaluate trends over time.',
            ];

  const uncertaintyNote =
    explanation?.uncertaintyNote ||
    (language === 'hi'
      ? 'लैब संदर्भ सीमाएं अलग-अलग प्रयोगशालाओं, उम्र, लिंग, उपवास और हाल की दवाओं के आधार पर थोड़ी बदल सकती हैं। एक ही रिपोर्ट से किसी बीमारी की पुष्टि नहीं होती।'
      : language === 'mr'
        ? 'वेगवेगळ्या लॅब, वय, लिंग, उपाशीपोटी तपासणी आणि औषधांनुसार सामान्य मर्यादा थोड्या बदलू शकतात. केवळ एका अहवालावरून कोणतेही निदान करता येत नाही.'
        : 'Reference ranges can vary slightly between laboratories, analyzers, age groups, fasting status, hydration, and recent medications. A single lab snapshot should always be interpreted by a clinician alongside your medical history and symptoms.');

  return {
    title: report.reportTitle,
    metaLine: metaParts.join('   ·   '),
    noticeTitle:
      language === 'hi'
        ? 'शैक्षिक सूचना'
        : language === 'mr'
          ? 'शैक्षणिक सूचना'
          : 'Educational Notice',
    noticeBody:
      language === 'hi'
        ? 'यह सारांश रोग का निदान नहीं करता और न ही दवा सुझाता है। किसी भी मान के बारे में हमेशा अपने योग्य डॉक्टर से सलाह लें।'
        : language === 'mr'
          ? 'हा सारांश आजाराचे निदान करत नाही किंवा औषधे लिहून देत नाही. नेहमी तुमच्या डॉक्टरांचा सल्ला घ्या.'
          : 'This summary provides educational clarity only. It does not diagnose diseases or prescribe medicines. Always review your results with a qualified healthcare professional.',
    summaryTitle:
      language === 'hi'
        ? 'सरल भाषा सारांश'
        : language === 'mr'
          ? 'सोप्या भाषेतील सारांश'
          : explanation
            ? 'AI-Powered Report Summary'
            : 'Report Summary & Overview',
    headline: explanation?.headline || fallbackHeadline,
    overallSummary: explanation?.overallSummary || fallbackSummary,
    takeawaysTitle:
      language === 'hi'
        ? 'मुख्य बातें'
        : language === 'mr'
          ? 'महत्त्वाचे मुद्दे'
          : 'Key Takeaways',
    keyTakeaways:
      explanation?.keyTakeaways && explanation.keyTakeaways.length > 0
        ? explanation.keyTakeaways
        : fallbackTakeaways,
    resultsTitle:
      language === 'hi'
        ? 'प्रयोगशाला जांच परिणाम'
        : language === 'mr'
          ? 'प्रयोगशाळा चाचणी निकाल'
          : 'Laboratory Test Results',
    abnormalTitle:
      language === 'hi'
        ? 'सीमा से बाहर के मानों की सरल व्याख्या'
        : language === 'mr'
          ? 'मर्यादेबाहेरील मूल्यांचे सोपे स्पष्टीकरण'
          : 'Closer Look at Values Outside Range',
    abnormalItems,
    breakdownTitle:
      language === 'hi'
        ? 'प्रत्येक जांच की सरल व्याख्या'
        : language === 'mr'
          ? 'प्रत्येक चाचणीचे सोपे स्पष्टीकरण'
          : 'Test-by-Test Plain-Language Explanations',
    breakdownItems,
    questionsTitle:
      language === 'hi'
        ? 'डॉक्टर से पूछने योग्य प्रश्न'
        : language === 'mr'
          ? 'डॉक्टरांना विचारण्याचे प्रश्न'
          : 'Questions to Ask Your Doctor',
    questions: Array.from(questionSet),
    lifestyleTitle:
      language === 'hi'
        ? 'सामान्य स्वास्थ्य सुझाव'
        : language === 'mr'
          ? 'सामान्य आरोग्य टिप्स'
          : 'General Wellness Pointers',
    lifestylePointers,
    uncertaintyTitle:
      language === 'hi'
        ? 'सीमाएं और अनिश्चितता समझें'
        : language === 'mr'
          ? 'मर्यादा आणि अनिश्चितता समजून घ्या'
          : 'Understanding Uncertainty',
    uncertaintyNote,
    sourcesLabel:
      language === 'hi'
        ? 'विश्वसनीय चिकित्सा स्रोत:'
        : language === 'mr'
          ? 'विश्वसनीय वैद्यकीय स्रोत:'
          : 'Trusted Medical Sources Referenced:',
    sources,
  };
}

function downloadEnglishVectorPdf(
  report: MedicalReport,
  data: PdfSectionData
): void {
  const doc: AutoTableDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const margin = 40;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 46;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 44;
    }
  };

  // Clinical emerald header
  doc.setFillColor(15, 110, 72);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MediExplain AI', margin, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Plain-Language Medical Report Summary & Guide', margin, 47);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - margin, 38, {
    align: 'right',
  });

  // Title & meta
  let y = 90;
  doc.setTextColor(18, 38, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(data.title, margin, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(77, 102, 89);
  const metaLines = doc.splitTextToSize(data.metaLine, contentWidth);
  doc.text(metaLines, margin, y);
  y += metaLines.length * 13 + 8;

  // Educational notice box
  doc.setFillColor(239, 245, 241);
  doc.setDrawColor(220, 231, 224);
  const noticeLines = doc.splitTextToSize(data.noticeBody, contentWidth - 20);
  const noticeHeight = 26 + noticeLines.length * 11;
  doc.roundedRect(margin, y, contentWidth, noticeHeight, 4, 4, 'FD');
  doc.setTextColor(15, 110, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(data.noticeTitle, margin + 10, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(18, 38, 29);
  doc.text(noticeLines, margin + 10, y + 26);
  y += noticeHeight + 20;

  // Executive Summary Section (placed prominently BEFORE/WITH the results table)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 110, 72);
  doc.text(data.summaryTitle, margin, y);
  y += 16;

  doc.setTextColor(18, 38, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const headlineLines = doc.splitTextToSize(data.headline, contentWidth);
  doc.text(headlineLines, margin, y);
  y += headlineLines.length * 14 + 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const summaryLines = doc.splitTextToSize(data.overallSummary, contentWidth);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 13 + 12;

  // Key Takeaways
  if (data.keyTakeaways.length > 0) {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(18, 38, 29);
    doc.text(data.takeawaysTitle, margin, y);
    y += 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const point of data.keyTakeaways) {
      const lines = doc.splitTextToSize(`• ${point}`, contentWidth - 8);
      ensureSpace(lines.length * 12 + 4);
      doc.text(lines, margin + 4, y);
      y += lines.length * 12 + 3;
    }
    y += 12;
  }

  // Laboratory Results Table
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 110, 72);
  doc.text(data.resultsTitle, margin, y);

  const tableBody = report.results.map((r) => [
    `${r.testName} (${r.shortCode})`,
    `${r.rawValue} ${r.unit}`.trim(),
    r.labReferenceText ||
      (r.refMin !== null || r.refMax !== null
        ? `${r.refMin ?? ''} - ${r.refMax ?? ''} ${r.unit}`
        : 'Not listed'),
    statusDisplayLabel(r.status, 'en'),
    r.confidence ? `${Math.round(r.confidence * 100)}%` : '—',
  ]);

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    head: [['Test', 'Result', 'Reference Range', 'Status', 'Confidence']],
    body: tableBody,
    headStyles: {
      fillColor: [15, 110, 72],
      textColor: 255,
      fontSize: 8.8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 8.3,
      textColor: [18, 38, 29],
    },
    alternateRowStyles: {
      fillColor: [247, 250, 248],
    },
    didParseCell: (cellData) => {
      if (cellData.section === 'body' && cellData.column.index === 3) {
        const val = String(cellData.cell.raw ?? '').toUpperCase();
        if (val.includes('ABOVE')) {
          cellData.cell.styles.textColor = [185, 28, 28];
          cellData.cell.styles.fontStyle = 'bold';
        } else if (val.includes('BELOW')) {
          cellData.cell.styles.textColor = [180, 83, 9];
          cellData.cell.styles.fontStyle = 'bold';
        } else if (val.includes('WITHIN')) {
          cellData.cell.styles.textColor = [15, 110, 72];
        }
      }
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 100) + 22;

  // Closer Look at Values Outside Range
  if (data.abnormalItems.length > 0) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 110, 72);
    doc.text(data.abnormalTitle, margin, y);
    y += 16;

    for (const item of data.abnormalItems) {
      const bodyLines = doc.splitTextToSize(item.body, contentWidth - 18);
      const factorLines = item.factors
        ? doc.splitTextToSize(`Everyday factors: ${item.factors}`, contentWidth - 18)
        : [];
      const qLines = item.question
        ? doc.splitTextToSize(`Ask your doctor: ${item.question}`, contentWidth - 18)
        : [];
      const blockHeight =
        24 + bodyLines.length * 12 + factorLines.length * 11 + qLines.length * 11 + (factorLines.length ? 4 : 0) + (qLines.length ? 4 : 0);

      ensureSpace(blockHeight + 8);
      doc.setFillColor(255, 251, 245);
      doc.setDrawColor(240, 212, 168);
      doc.roundedRect(margin, y, contentWidth, blockHeight, 4, 4, 'FD');

      let innerY = y + 15;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(18, 38, 29);
      doc.text(item.label, margin + 9, innerY);
      doc.setTextColor(item.status.includes('ABOVE') ? 185 : 180, item.status.includes('ABOVE') ? 28 : 83, item.status.includes('ABOVE') ? 28 : 9);
      doc.setFontSize(8.2);
      doc.text(item.status, margin + contentWidth - 9, innerY, { align: 'right' });

      innerY += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(18, 38, 29);
      doc.text(bodyLines, margin + 9, innerY);
      innerY += bodyLines.length * 12;

      if (factorLines.length > 0) {
        innerY += 3;
        doc.setTextColor(77, 102, 89);
        doc.setFontSize(8.3);
        doc.text(factorLines, margin + 9, innerY);
        innerY += factorLines.length * 11;
      }

      if (qLines.length > 0) {
        innerY += 3;
        doc.setTextColor(15, 110, 72);
        doc.setFontSize(8.3);
        doc.text(qLines, margin + 9, innerY);
      }

      y += blockHeight + 8;
    }
    y += 10;
  }

  // Complete Test-by-Test Plain-Language Guide
  ensureSpace(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 110, 72);
  doc.text(data.breakdownTitle, margin, y);
  y += 16;

  for (const row of data.breakdownItems) {
    const descLines = doc.splitTextToSize(row.description, contentWidth - 16);
    const whyLines = row.whyOrdered
      ? doc.splitTextToSize(`Why ordered: ${row.whyOrdered}`, contentWidth - 16)
      : [];
    const blockHeight = 40 + descLines.length * 11.5 + (whyLines.length ? whyLines.length * 11 + 3 : 0);

    ensureSpace(blockHeight + 6);
    doc.setFillColor(247, 250, 248);
    doc.setDrawColor(220, 231, 224);
    doc.roundedRect(margin, y, contentWidth, blockHeight, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(18, 38, 29);
    doc.text(row.label, margin + 8, y + 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    const isAbove = row.status.includes('ABOVE');
    const isBelow = row.status.includes('BELOW');
    doc.setTextColor(isAbove ? 185 : isBelow ? 180 : 15, isAbove ? 28 : isBelow ? 83 : 110, isAbove ? 28 : isBelow ? 9 : 72);
    doc.text(row.status, margin + contentWidth - 8, y + 13, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(77, 102, 89);
    doc.text(row.valueText, margin + 8, y + 24);

    doc.setFontSize(8.5);
    doc.setTextColor(18, 38, 29);
    doc.text(descLines, margin + 8, y + 36);

    if (whyLines.length > 0) {
      doc.setFontSize(8);
      doc.setTextColor(77, 102, 89);
      doc.text(whyLines, margin + 8, y + 37 + descLines.length * 11.5);
    }

    y += blockHeight + 6;
  }

  y += 10;

  // Questions for Doctor
  if (data.questions.length > 0) {
    ensureSpace(45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 110, 72);
    doc.text(data.questionsTitle, margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(18, 38, 29);
    for (const q of data.questions) {
      const lines = doc.splitTextToSize(`• ${q}`, contentWidth - 8);
      ensureSpace(lines.length * 12 + 4);
      doc.text(lines, margin + 4, y);
      y += lines.length * 12 + 3;
    }
    y += 10;
  }

  // Lifestyle Pointers
  if (data.lifestylePointers.length > 0) {
    ensureSpace(45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 110, 72);
    doc.text(data.lifestyleTitle, margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(18, 38, 29);
    for (const tip of data.lifestylePointers) {
      const lines = doc.splitTextToSize(`• ${tip}`, contentWidth - 8);
      ensureSpace(lines.length * 12 + 4);
      doc.text(lines, margin + 4, y);
      y += lines.length * 12 + 3;
    }
    y += 12;
  }

  // Uncertainty Note
  const uLines = doc.splitTextToSize(data.uncertaintyNote, contentWidth - 18);
  const uHeight = 26 + uLines.length * 11.5;
  ensureSpace(uHeight + 18);
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 208, 138);
  doc.roundedRect(margin, y, contentWidth, uHeight, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text(data.uncertaintyTitle, margin + 9, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 53, 15);
  doc.text(uLines, margin + 9, y + 26);
  y += uHeight + 16;

  // Sources
  if (data.sources.length > 0) {
    const srcLines = doc.splitTextToSize(`${data.sourcesLabel} ${data.sources.join(' · ')}`, contentWidth);
    ensureSpace(srcLines.length * 11 + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(77, 102, 89);
    doc.text(srcLines, margin, y);
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 140, 130);
    doc.text(
      `MediExplain AI — Educational Summary Only · Not Medical Advice · Page ${i} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 20,
      { align: 'center' }
    );
  }

  const safeFile =
    report.reportTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'medical-report';
  doc.save(`${safeFile}-summary.pdf`);
}

/**
 * Renders full Hindi/Marathi Devanagari reports onto crisp 2x-DPI A4 canvases
 * using the loaded "Noto Sans Devanagari" font and embeds each page into a
 * downloadable PDF (since jsPDF's built-in Helvetica cannot render Devanagari).
 */
async function downloadDevanagariCanvasPdf(
  report: MedicalReport,
  data: PdfSectionData,
  language: Language
): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  const scale = 2;
  const pageW = 794; // A4 width at 96 dpi
  const pageH = 1123; // A4 height at 96 dpi
  const margin = 48;
  const contentW = pageW - margin * 2;
  const bottomY = pageH - 56;
  const fontFamily = '"Noto Sans Devanagari", "DM Sans", sans-serif';

  const pages: HTMLCanvasElement[] = [];
  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  const newPage = (isFirst: boolean) => {
    canvas = document.createElement('canvas');
    canvas.width = pageW * scale;
    canvas.height = pageH * scale;
    ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);
    pages.push(canvas);

    if (isFirst) {
      ctx.fillStyle = '#0F6E48';
      ctx.fillRect(0, 0, pageW, 78);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillText('MediExplain AI', margin, 36);
      ctx.font = `400 13px ${fontFamily}`;
      ctx.fillText(
        language === 'hi'
          ? 'सरल भाषा में मेडिकल रिपोर्ट सारांश'
          : 'सोप्या भाषेतील वैद्यकीय अहवाल सारांश',
        margin,
        58
      );
      ctx.textAlign = 'right';
      ctx.font = `400 11px ${fontFamily}`;
      ctx.fillText(new Date().toLocaleDateString(), pageW - margin, 48);
      ctx.textAlign = 'left';
      y = 108;
    } else {
      y = 52;
    }
  };

  const wrapLines = (text: string, maxW: number, font: string): string[] => {
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomY) {
      newPage(false);
    }
  };

  const drawBox = (
    bg: string,
    border: string,
    height: number
  ) => {
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(margin, y, contentW, height, 6);
    ctx.fill();
    ctx.stroke();
  };

  newPage(true);

  // Title & meta
  ctx.fillStyle = '#12261D';
  ctx.font = `700 20px ${fontFamily}`;
  ctx.fillText(data.title, margin, y);
  y += 22;

  ctx.fillStyle = '#4D6659';
  const metaLines = wrapLines(data.metaLine, contentW, `400 12px ${fontFamily}`);
  for (const ml of metaLines) {
    ctx.fillText(ml, margin, y);
    y += 17;
  }
  y += 6;

  // Educational notice
  const noticeFont = `400 12px ${fontFamily}`;
  const nLines = wrapLines(data.noticeBody, contentW - 24, noticeFont);
  const nH = 34 + nLines.length * 18;
  drawBox('#EFF5F1', '#DCE7E0', nH);
  ctx.fillStyle = '#0F6E48';
  ctx.font = `700 12px ${fontFamily}`;
  ctx.fillText(data.noticeTitle, margin + 12, y + 20);
  ctx.fillStyle = '#12261D';
  ctx.font = noticeFont;
  let ny = y + 39;
  for (const nl of nLines) {
    ctx.fillText(nl, margin + 12, ny);
    ny += 18;
  }
  y += nH + 22;

  // Summary section
  ctx.fillStyle = '#0F6E48';
  ctx.font = `700 16px ${fontFamily}`;
  ctx.fillText(data.summaryTitle, margin, y);
  y += 22;

  ctx.fillStyle = '#12261D';
  const hlLines = wrapLines(data.headline, contentW, `700 14px ${fontFamily}`);
  for (const l of hlLines) {
    ctx.fillText(l, margin, y);
    y += 20;
  }
  y += 4;

  const sumLines = wrapLines(data.overallSummary, contentW, `400 13px ${fontFamily}`);
  ctx.fillStyle = '#12261D';
  for (const l of sumLines) {
    ensureSpace(20);
    ctx.fillText(l, margin, y);
    y += 20;
  }
  y += 12;

  // Key Takeaways
  if (data.keyTakeaways.length > 0) {
    ensureSpace(40);
    ctx.fillStyle = '#12261D';
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(data.takeawaysTitle, margin, y);
    y += 20;
    for (const pt of data.keyTakeaways) {
      const pLines = wrapLines(`• ${pt}`, contentW - 10, `400 12.5px ${fontFamily}`);
      ensureSpace(pLines.length * 19 + 4);
      ctx.fillStyle = '#12261D';
      for (const pl of pLines) {
        ctx.fillText(pl, margin + 4, y);
        y += 19;
      }
      y += 3;
    }
    y += 14;
  }

  // Results Table
  ensureSpace(70);
  ctx.fillStyle = '#0F6E48';
  ctx.font = `700 16px ${fontFamily}`;
  ctx.fillText(data.resultsTitle, margin, y);
  y += 14;

  // Header row
  ctx.fillStyle = '#0F6E48';
  ctx.fillRect(margin, y, contentW, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 11.5px ${fontFamily}`;
  ctx.fillText(language === 'hi' ? 'जांच' : 'चाचणी', margin + 10, y + 18);
  ctx.fillText(language === 'hi' ? 'परिणाम' : 'निकाल', margin + 275, y + 18);
  ctx.fillText(language === 'hi' ? 'सीमा' : 'मर्यादा', margin + 395, y + 18);
  ctx.fillText(language === 'hi' ? 'स्थिति' : 'स्थिती', margin + 555, y + 18);
  y += 28;

  report.results.forEach((r, idx) => {
    ensureSpace(32);
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F7FAF8';
    ctx.fillRect(margin, y, contentW, 30);
    ctx.strokeStyle = '#EFF5F1';
    ctx.strokeRect(margin, y, contentW, 30);

    ctx.fillStyle = '#12261D';
    ctx.font = `600 11.5px ${fontFamily}`;
    ctx.fillText(`${r.testName} (${r.shortCode})`.slice(0, 34), margin + 10, y + 19);
    ctx.font = `400 11.5px ${fontFamily}`;
    ctx.fillText(`${r.rawValue} ${r.unit}`.trim(), margin + 275, y + 19);
    ctx.fillStyle = '#4D6659';
    ctx.fillText((r.labReferenceText || '—').slice(0, 22), margin + 395, y + 19);

    ctx.fillStyle =
      r.status === 'high' ? '#B91C1C' : r.status === 'low' ? '#B45309' : '#0F6E48';
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillText(statusDisplayLabel(r.status, language), margin + 555, y + 19);
    y += 30;
  });

  y += 24;

  // Abnormal Highlights
  if (data.abnormalItems.length > 0) {
    ensureSpace(60);
    ctx.fillStyle = '#0F6E48';
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText(data.abnormalTitle, margin, y);
    y += 16;

    for (const item of data.abnormalItems) {
      const bLines = wrapLines(item.body, contentW - 24, `400 12px ${fontFamily}`);
      const fLines = item.factors
        ? wrapLines(item.factors, contentW - 24, `400 11.5px ${fontFamily}`)
        : [];
      const qLines = item.question
        ? wrapLines(item.question, contentW - 24, `400 11.5px ${fontFamily}`)
        : [];
      const h = 34 + bLines.length * 18 + fLines.length * 17 + qLines.length * 17 + (fLines.length ? 6 : 0) + (qLines.length ? 6 : 0);

      ensureSpace(h + 10);
      drawBox('#FFFBF5', '#F0D4A8', h);

      let iy = y + 20;
      ctx.fillStyle = '#12261D';
      ctx.font = `700 12.5px ${fontFamily}`;
      ctx.fillText(item.label, margin + 12, iy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#B91C1C';
      ctx.font = `700 11px ${fontFamily}`;
      ctx.fillText(item.status, margin + contentW - 12, iy);
      ctx.textAlign = 'left';
      iy += 20;

      ctx.fillStyle = '#12261D';
      ctx.font = `400 12px ${fontFamily}`;
      for (const l of bLines) {
        ctx.fillText(l, margin + 12, iy);
        iy += 18;
      }
      if (fLines.length > 0) {
        iy += 4;
        ctx.fillStyle = '#4D6659';
        ctx.font = `400 11.5px ${fontFamily}`;
        for (const l of fLines) {
          ctx.fillText(l, margin + 12, iy);
          iy += 17;
        }
      }
      if (qLines.length > 0) {
        iy += 4;
        ctx.fillStyle = '#0F6E48';
        ctx.font = `500 11.5px ${fontFamily}`;
        for (const l of qLines) {
          ctx.fillText(l, margin + 12, iy);
          iy += 17;
        }
      }
      y += h + 10;
    }
    y += 12;
  }

  // Test-by-Test Plain-Language Guide
  ensureSpace(60);
  ctx.fillStyle = '#0F6E48';
  ctx.font = `700 16px ${fontFamily}`;
  ctx.fillText(data.breakdownTitle, margin, y);
  y += 16;

  for (const row of data.breakdownItems) {
    const dLines = wrapLines(row.description, contentW - 24, `400 12px ${fontFamily}`);
    const h = 50 + dLines.length * 18;
    ensureSpace(h + 8);
    drawBox('#F7FAF8', '#DCE7E0', h);
    ctx.fillStyle = '#12261D';
    ctx.font = `700 12px ${fontFamily}`;
    ctx.fillText(row.label, margin + 12, y + 19);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#4D6659';
    ctx.font = `700 10.5px ${fontFamily}`;
    ctx.fillText(`${row.status}`, margin + contentW - 12, y + 19);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#4D6659';
    ctx.font = `400 11px ${fontFamily}`;
    ctx.fillText(row.valueText, margin + 12, y + 36);

    ctx.fillStyle = '#12261D';
    ctx.font = `400 12px ${fontFamily}`;
    let ry = y + 54;
    for (const l of dLines) {
      ctx.fillText(l, margin + 12, ry);
      ry += 18;
    }
    y += h + 8;
  }
  y += 12;

  // Questions & Uncertainty
  if (data.questions.length > 0) {
    ensureSpace(45);
    ctx.fillStyle = '#0F6E48';
    ctx.font = `700 14px ${fontFamily}`;
    ctx.fillText(data.questionsTitle, margin, y);
    y += 20;
    for (const q of data.questions) {
      const ql = wrapLines(`• ${q}`, contentW - 10, `400 12px ${fontFamily}`);
      ensureSpace(ql.length * 18 + 4);
      ctx.fillStyle = '#12261D';
      for (const l of ql) {
        ctx.fillText(l, margin + 4, y);
        y += 18;
      }
      y += 2;
    }
    y += 12;
  }

  const uLines = wrapLines(data.uncertaintyNote, contentW - 24, `400 11.5px ${fontFamily}`);
  const uH = 34 + uLines.length * 17;
  ensureSpace(uH + 20);
  drawBox('#FEF3C7', '#F5D08A', uH);
  ctx.fillStyle = '#92400E';
  ctx.font = `700 12px ${fontFamily}`;
  ctx.fillText(data.uncertaintyTitle, margin + 12, y + 19);
  ctx.fillStyle = '#78350F';
  ctx.font = `400 11.5px ${fontFamily}`;
  let uy = y + 37;
  for (const l of uLines) {
    ctx.fillText(l, margin + 12, uy);
    uy += 17;
  }
  y += uH + 18;

  if (data.sources.length > 0) {
    const sLines = wrapLines(`${data.sourcesLabel} ${data.sources.join(' · ')}`, contentW, `400 11px ${fontFamily}`);
    ensureSpace(sLines.length * 16 + 6);
    ctx.fillStyle = '#4D6659';
    for (const l of sLines) {
      ctx.fillText(l, margin, y);
      y += 16;
    }
  }

  // Export canvases into jsPDF
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();

  pages.forEach((c, index) => {
    if (index > 0) doc.addPage();
    const pCtx = c.getContext('2d')!;
    pCtx.fillStyle = '#788C82';
    pCtx.font = `400 10px ${fontFamily}`;
    pCtx.textAlign = 'center';
    pCtx.fillText(
      `MediExplain AI · ${index + 1} / ${pages.length}`,
      pageW / 2,
      pageH - 22
    );
    const imgData = c.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
  });

  const safeFile =
    report.reportTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'medical-report';
  doc.save(`${safeFile}-${language}-summary.pdf`);
}

export async function downloadReportPdf(
  report: MedicalReport,
  explanation?: ReportExplanation,
  language: Language = 'en',
  baselineExplanations: MedicalBaselineExplanation[] = []
): Promise<void> {
  const baseline = baselineExplanations.find(
    (b) =>
      b.report_type.toLowerCase() === report.reportType.toLowerCase() &&
      b.language === language
  );
  const sectionData = buildSectionData(report, explanation, baseline, language);

  if (language === 'hi' || language === 'mr') {
    await downloadDevanagariCanvasPdf(report, sectionData, language);
    return;
  }

  downloadEnglishVectorPdf(report, sectionData);
}
