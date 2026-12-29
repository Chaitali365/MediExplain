import type { Language } from '../types.ts';

export const LANGUAGE_LABELS: Record<Language, { name: string; native: string; speechCode: string }> = {
  en: { name: 'English', native: 'English', speechCode: 'en-IN' },
  hi: { name: 'Hindi', native: 'हिन्दी', speechCode: 'hi-IN' },
  mr: { name: 'Marathi', native: 'मराठी', speechCode: 'mr-IN' },
};

export const UI_COPY: Record<
  Language,
  {
    navOverview: string;
    navUpload: string;
    navReports: string;
    navCompare: string;
    navChat: string;
    navGlossary: string;
    navSafety: string;
    uploadReport: string;
    seniorMode: string;
    seniorModeOn: string;
    disclaimerBanner: string;
    normal: string;
    low: string;
    high: string;
    unknown: string;
    listenSummary: string;
    stopAudio: string;
    downloadPdf: string;
    deleteReport: string;
    generateAiExplanation: string;
    regenerateExplanation: string;
    askAboutReport: string;
  }
> = {
  en: {
    navOverview: 'Overview',
    navUpload: 'Upload Report',
    navReports: 'My Reports',
    navCompare: 'Compare Trends',
    navChat: 'Ask Assistant',
    navGlossary: 'Medical Glossary',
    navSafety: 'Safety & Sources',
    uploadReport: 'Upload Report',
    seniorMode: 'Senior Mode',
    seniorModeOn: 'Large Text On',
    disclaimerBanner:
      'Educational guidance only — MediExplain AI does not diagnose diseases or prescribe medicines. Always review your results with a qualified doctor.',
    normal: 'Within Range',
    low: 'Below Range',
    high: 'Above Range',
    unknown: 'Review Range',
    listenSummary: 'Listen Aloud',
    stopAudio: 'Stop Audio',
    downloadPdf: 'Download PDF',
    deleteReport: 'Delete',
    generateAiExplanation: 'Generate Explanation',
    regenerateExplanation: 'Refresh Explanation',
    askAboutReport: 'Ask a Question',
  },
  hi: {
    navOverview: 'सारांश',
    navUpload: 'रिपोर्ट अपलोड करें',
    navReports: 'मेरी रिपोर्ट्स',
    navCompare: 'तुलना और चार्ट',
    navChat: 'प्रश्न पूछें',
    navGlossary: 'चिकित्सा शब्दावली',
    navSafety: 'सुरक्षा और स्रोत',
    uploadReport: 'रिपोर्ट अपलोड करें',
    seniorMode: 'वरिष्ठ मोड',
    seniorModeOn: 'बड़ा टेक्स्ट चालू',
    disclaimerBanner:
      'केवल शैक्षिक जानकारी के लिए — MediExplain AI रोग का निदान नहीं करता और न ही दवा सुझाता है। अपनी रिपोर्ट हमेशा योग्य डॉक्टर को दिखाएं।',
    normal: 'सामान्य सीमा में',
    low: 'सीमा से कम',
    high: 'सीमा से अधिक',
    unknown: 'सीमा जांचें',
    listenSummary: 'बोलकर सुनें',
    stopAudio: 'आवाज़ रोकें',
    downloadPdf: 'PDF डाउनलोड करें',
    deleteReport: 'हटाएं',
    generateAiExplanation: 'सरल व्याख्या बनाएं',
    regenerateExplanation: 'व्याख्या फिर से बनाएं',
    askAboutReport: 'इस रिपोर्ट पर सवाल पूछें',
  },
  mr: {
    navOverview: 'सारांश',
    navUpload: 'अहवाल अपलोड करा',
    navReports: 'माझे अहवाल',
    navCompare: 'तुलना आणि चार्ट',
    navChat: 'प्रश्न विचारा',
    navGlossary: 'वैद्यकीय शब्दकोश',
    navSafety: 'सुरक्षा आणि स्रोत',
    uploadReport: 'अहवाल अपलोड करा',
    seniorMode: 'ज्येष्ठ मोड',
    seniorModeOn: 'मोठे अक्षर चालू',
    disclaimerBanner:
      'फक्त शैक्षणिक माहितीसाठी — MediExplain AI आजाराचे निदान करत नाही किंवा औषधे लिहून देत नाही. नेहमी तुमच्या डॉक्टरांचा सल्ला घ्या.',
    normal: 'सामान्य मर्यादेत',
    low: 'मर्यादेपेक्षा कमी',
    high: 'मर्यादेपेक्षा जास्त',
    unknown: 'मर्यादा तपासा',
    listenSummary: 'ऐकून समजून घ्या',
    stopAudio: 'आवाज थांबवा',
    downloadPdf: 'PDF डाउनलोड करा',
    deleteReport: 'हटवा',
    generateAiExplanation: 'सोप्या भाषेत समजून घ्या',
    regenerateExplanation: 'माहिती पुन्हा तयार करा',
    askAboutReport: 'या अहवालाबद्दल विचारा',
  },
};
