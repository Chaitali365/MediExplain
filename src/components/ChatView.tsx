import React, { useEffect, useRef, useState } from 'react';
import { Send, Volume2, Square, ShieldCheck, Loader2, Trash2 } from 'lucide-react';
import { safeFetchJson } from '../lib/api.ts';
import { LANGUAGE_LABELS } from '../lib/i18n.ts';
import { loadChatMessages, saveChatMessages } from '../lib/storage.ts';
import type { ChatMessage, Language, MedicalReport } from '../types.ts';

interface ChatViewProps {
  userId: string;
  reports: MedicalReport[];
  selectedReportId: string;
  onSelectReportId: (id: string) => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
}

export function ChatView({
  userId,
  reports,
  selectedReportId,
  onSelectReportId,
  language,
  onLanguageChange,
}: ChatViewProps) {
  const scopeId = selectedReportId || 'general';
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const activeReport = reports.find((r) => r.id === selectedReportId) ?? null;

  useEffect(() => {
    setMessages(loadChatMessages(userId, scopeId));
  }, [userId, scopeId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, []);

  const starterQuestions = activeReport
    ? [
        `Explain my ${activeReport.reportType} report in simple words.`,
        'Which values are outside the reference range and what should I ask my doctor?',
        'Could fasting, hydration, or recent meals have affected these readings?',
      ]
    : [
        'What is the difference between HDL and LDL cholesterol?',
        'Why do doctors check HbA1c instead of only fasting blood sugar?',
        'What does eGFR tell me about kidney health?',
      ];

  async function sendQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError('');
    setInput('');

    const userMsg: ChatMessage = {
      id: `m-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const optimistic = [...messages, userMsg];
    setMessages(optimistic);
    saveChatMessages(userId, scopeId, optimistic);
    setSending(true);

    try {
      const data = await safeFetchJson<{ reply: string; sources?: string[] }>('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          report: activeReport,
          question: trimmed,
          history: optimistic,
          language,
        }),
      });

      const botMsg: ChatMessage = {
        id: `m-a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        sources: data.sources ?? [],
        timestamp: new Date().toISOString(),
      };
      const updated = [...optimistic, botMsg];
      setMessages(updated);
      saveChatMessages(userId, scopeId, updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach MediExplain AI right now.');
    } finally {
      setSending(false);
    }
  }

  function toggleSpeak(msg: ChatMessage) {
    if (!('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(msg.content);
    utterance.lang = LANGUAGE_LABELS[language].speechCode;
    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    window.speechSynthesis.cancel();
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  }

  function clearConversation() {
    setMessages([]);
    saveChatMessages(userId, scopeId, []);
    window.speechSynthesis?.cancel();
    setSpeakingId(null);
  }

  return (
    <div className="max-w-5xl mx-auto flex flex-col h-[calc(100vh-140px)] min-h-[540px] gap-4">
      {/* Header & Controls */}
      <div className="bg-white border border-[#DCE7E0] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#12261D]">
            Ask MediExplain AI
          </h1>
          <p className="text-xs text-[#4D6659] mt-0.5 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F6E48]" />
            <span>Answers strictly from your selected report and trusted medical references</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Choose report context"
            value={selectedReportId}
            onChange={(e) => onSelectReportId(e.target.value)}
            className="px-3 py-2 text-sm border border-[#DCE7E0] rounded-lg bg-[#F7FAF8] text-[#12261D] max-w-[260px]"
          >
            <option value="">General Lab Knowledge</option>
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                {r.reportType}: {r.reportTitle} ({r.reportDate})
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFF5F1] rounded-lg">
            {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onLanguageChange(lang)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  language === lang ? 'bg-white text-[#12261D] shadow-sm' : 'text-[#4D6659]'
                }`}
              >
                {LANGUAGE_LABELS[lang].native}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearConversation}
              className="p-2 text-[#4D6659] hover:text-[#B91C1C] border border-[#DCE7E0] rounded-lg"
              aria-label="Clear chat history"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 bg-white border border-[#DCE7E0] rounded-xl p-4 sm:p-6 overflow-y-auto space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8">
            <h2 className="text-lg font-semibold text-[#12261D]">
              {activeReport
                ? `Ask anything about ${activeReport.reportTitle}`
                : 'Ask about any medical lab term or test'}
            </h2>
            <p className="mt-1.5 text-sm text-[#4D6659]">
              Responses explain medical concepts clearly in {LANGUAGE_LABELS[language].name}, without diagnosing or prescribing medicines.
            </p>
            <div className="mt-6 w-full space-y-2">
              {starterQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendQuestion(q)}
                  className="w-full text-left px-4 py-3 text-sm text-[#12261D] bg-[#F7FAF8] hover:bg-[#E6F4EC] border border-[#DCE7E0] rounded-lg transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[78%] rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0F6E48] text-white'
                    : 'bg-[#F7FAF8] border border-[#DCE7E0] text-[#12261D]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.role === 'assistant' && (
                  <div className="mt-3 pt-2.5 border-t border-[#DCE7E0]/80 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D6659]">
                    <span>
                      {msg.sources?.length
                        ? `Sources: ${msg.sources.join(' · ')}`
                        : 'Educational guidance only'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSpeak(msg)}
                      className="inline-flex items-center gap-1 text-[#0F6E48] font-medium hover:underline whitespace-nowrap"
                    >
                      {speakingId === msg.id ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-[#F7FAF8] border border-[#DCE7E0] rounded-xl px-4 py-3 text-sm text-[#4D6659] inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F6E48]" />
              <span>Checking your report and trusted references...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-sm" role="alert">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="flex items-center gap-2 bg-white border border-[#DCE7E0] rounded-xl p-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            activeReport
              ? `Ask about ${activeReport.reportType} values in ${LANGUAGE_LABELS[language].name}...`
              : `Ask about a lab term in ${LANGUAGE_LABELS[language].name}...`
          }
          className="flex-1 px-3 py-2.5 text-sm bg-transparent focus:outline-none text-[#12261D]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
