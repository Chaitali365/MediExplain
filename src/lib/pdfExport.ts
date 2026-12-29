import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Language, MedicalReport, ReportExplanation } from '../types.ts';

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

export function downloadReportPdf(
  report: MedicalReport,
  explanation?: ReportExplanation,
  language: Language = 'en'
): void {
  const doc: AutoTableDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const margin = 42;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;

  // Clinical emerald top bar
  doc.setFillColor(15, 110, 72);
  doc.rect(0, 0, pageWidth, 64, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MediExplain AI', margin, 32);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Plain-Language Medical Report Summary', margin, 48);

  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - margin, 38, {
    align: 'right',
  });

  // Report title & metadata
  let y = 92;
  doc.setTextColor(18, 38, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(report.reportTitle, margin, y);

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(77, 102, 89);
  const metaParts = [
    `Panel: ${report.reportType}`,
    `Date: ${report.reportDate}`,
    `Lab: ${report.labName}`,
    report.fastingStatus ? `Fasting: ${report.fastingStatus}` : '',
  ].filter(Boolean);
  doc.text(metaParts.join('   |   '), margin, y);

  y += 18;
  // Disclaimer box
  doc.setFillColor(239, 245, 241);
  doc.setDrawColor(220, 231, 224);
  doc.roundedRect(margin, y, contentWidth, 40, 4, 4, 'FD');
  doc.setTextColor(18, 38, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Educational Notice:', margin + 10, y + 15);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'This summary does not diagnose diseases or prescribe medicines. Values outside reference ranges should always be reviewed with a qualified healthcare professional.',
    margin + 10,
    y + 28,
    { maxWidth: contentWidth - 20 }
  );

  y += 58;

  // Test Results Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(18, 38, 29);
  doc.text('Laboratory Test Results', margin, y);

  const tableBody = report.results.map((r) => [
    `${r.testName} (${r.shortCode})`,
    `${r.rawValue} ${r.unit}`.trim(),
    r.labReferenceText || (r.refMin !== null || r.refMax !== null ? `${r.refMin ?? ''} - ${r.refMax ?? ''} ${r.unit}` : 'Not listed'),
    r.status.toUpperCase(),
    r.confidence ? `${Math.round(r.confidence * 100)}%` : '—',
  ]);

  autoTable(doc, {
    startY: y + 10,
    margin: { left: margin, right: margin },
    head: [['Test', 'Result', 'Reference Range', 'Status', 'Confidence']],
    body: tableBody,
    headStyles: {
      fillColor: [15, 110, 72],
      textColor: 255,
      fontSize: 9,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [18, 38, 29],
    },
    alternateRowStyles: {
      fillColor: [247, 250, 248],
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const val = String(data.cell.raw ?? '').toUpperCase();
        if (val === 'HIGH') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'LOW') {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'NORMAL') {
          data.cell.styles.textColor = [15, 110, 72];
        }
      }
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 120) + 24;

  // Include explanation if available (note: built-in Helvetica renders Latin cleanly; for Devanagari add clear note)
  if (explanation) {
    if (y > 680) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(18, 38, 29);
    doc.text('AI Summary & Guidance', margin, y);
    y += 16;

    if (language !== 'en') {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(77, 102, 89);
      const langName = language === 'hi' ? 'Hindi' : 'Marathi';
      doc.text(
        `Note: Your interactive ${langName} summary is viewable inside MediExplain AI. For best Devanagari print fidelity, you can also use your browser's Print to PDF option from the report view.`,
        margin,
        y,
        { maxWidth: contentWidth }
      );
      y += 30;
    }

    const useEnglishFallback = language !== 'en' && report.explanations?.en ? report.explanations.en : explanation;

    if (language === 'en' || report.explanations?.en) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(18, 38, 29);
      const summaryLines = doc.splitTextToSize(useEnglishFallback.overallSummary, contentWidth);
      doc.text(summaryLines, margin, y);
      y += summaryLines.length * 13 + 14;

      if (useEnglishFallback.questionsForDoctor?.length) {
        if (y > 700) {
          doc.addPage();
          y = 48;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.text('Questions to Ask Your Doctor', margin, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        for (const q of useEnglishFallback.questionsForDoctor) {
          const lines = doc.splitTextToSize(`• ${q}`, contentWidth);
          doc.text(lines, margin, y);
          y += lines.length * 12 + 4;
          if (y > 760) {
            doc.addPage();
            y = 48;
          }
        }
        y += 8;
      }

      if (useEnglishFallback.uncertaintyNote) {
        if (y > 720) {
          doc.addPage();
          y = 48;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('Understanding Uncertainty', margin, y);
        y += 13;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(77, 102, 89);
        const uLines = doc.splitTextToSize(useEnglishFallback.uncertaintyNote, contentWidth);
        doc.text(uLines, margin, y);
        y += uLines.length * 12 + 10;
      }

      if (useEnglishFallback.sourcesCited?.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(77, 102, 89);
        const srcText = `Trusted Sources Referenced: ${useEnglishFallback.sourcesCited.join(', ')}`;
        doc.text(doc.splitTextToSize(srcText, contentWidth), margin, y);
      }
    }
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 140, 130);
    doc.text(
      `MediExplain AI — Educational Summary Only · Not Medical Advice · Page ${i} of ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 22,
      { align: 'center' }
    );
  }

  const safeFile = report.reportTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'medical-report';
  doc.save(`${safeFile}-summary.pdf`);
}
