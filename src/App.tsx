import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Check, Copy, ExternalLink, Printer, X } from "lucide-react";
import { Header } from "./components/Header";
import { InputSwitcher, type MultiFileMode } from "./components/InputSwitcher";
import { BilingualSectionCard } from "./components/BilingualSectionCard";
import { QAAccordion } from "./components/QAAccordion";
import { QuizSection } from "./components/QuizSection";
import { StudySidebar } from "./components/StudySidebar";
import { formatStudyMaterialAsMarkdown } from "./data/samples";
import {
  CEFR_DESCRIPTIONS,
  type InputSourceType,
  type SavedStudySession,
  type StudyMaterial,
} from "./types/study";
import { stopGermanSpeech } from "./utils/speech";
import { compressImageIfNeeded } from "./utils/imageCompress";

const STORAGE_KEY = "lesewerk_recent_sessions_v1";
const MAX_SAVED_SESSIONS = 12;

function loadRecentSessions(): SavedStudySession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function App() {
  const [recentSessions, setRecentSessions] = useState<SavedStudySession[]>(() =>
    loadRecentSessions()
  );
  const [activeSession, setActiveSession] = useState<SavedStudySession | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showEnglish, setShowEnglish] = useState(true);
  const [showExplanations, setShowExplanations] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [activeSpeechId, setActiveSpeechId] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentSessions));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [recentSessions]);

  useEffect(() => {
    return () => stopGermanSpeech();
  }, []);

  const createSessionRecord = (
    material: StudyMaterial,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string
  ): SavedStudySession => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    sourceType,
    sourceLabel,
    sourceUrl,
    material,
  });

  const persistSession = (
    material: StudyMaterial,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string
  ) => {
    const newSession = createSessionRecord(material, sourceType, sourceLabel, sourceUrl);
    setActiveSession(newSession);
    setRecentSessions((prev) => [newSession, ...prev].slice(0, MAX_SAVED_SESSIONS));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const postAnalyze = async (formData: FormData): Promise<StudyMaterial> => {
    const response = await fetch("/api/analyze", {
      method: "POST",
      body: formData,
    });

    const rawBody = await response.text();
    let payload: (StudyMaterial & { error?: string }) | null = null;

    if (rawBody.trim()) {
      try {
        payload = JSON.parse(rawBody) as StudyMaterial & { error?: string };
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      if (payload?.error) {
        throw new Error(payload.error);
      }
      if (response.status === 404) {
        throw new Error(
          "The /api/analyze server endpoint was not found (404). Make sure the latest deployment includes the /api folder and redeploy."
        );
      }
      if (response.status === 413) {
        throw new Error(
          "The uploaded files exceed the server payload limit (413). Switch to 'Separate Sheets' mode or upload fewer files at once."
        );
      }
      if (response.status === 504) {
        throw new Error(
          "The analysis request timed out (504). Try analyzing fewer pages at once or switch to 'Separate Sheets' mode."
        );
      }
      const snippet = rawBody.replace(/\s+/g, " ").trim().slice(0, 140);
      throw new Error(
        snippet
          ? `Server error (${response.status}): ${snippet}`
          : `Analysis failed with status ${response.status}. Please try again.`
      );
    }

    if (!payload || !payload.sections || !Array.isArray(payload.sections)) {
      throw new Error("The analyzer returned an unexpected format. Please try again.");
    }

    return payload;
  };

  const runAnalysis = async (
    formData: FormData,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string,
    statusLabel?: string
  ) => {
    stopGermanSpeech();
    setActiveSpeechId(null);
    setError(null);
    setIsAnalyzing(true);
    setAnalysisStatus(statusLabel ?? "Analyzing German Material...");

    try {
      const payload = await postAnalyze(formData);
      persistSession(payload, sourceType, sourceLabel, sourceUrl);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while contacting the analyzer. Please try again."
      );
    } finally {
      setIsAnalyzing(false);
      setAnalysisStatus(null);
    }
  };

  const handleAnalyzeFiles = async (files: File[], mode: MultiFileMode) => {
    if (files.length === 0) return;

    if (files.length === 1 || mode === "combined") {
      stopGermanSpeech();
      setActiveSpeechId(null);
      setError(null);
      setIsAnalyzing(true);
      setAnalysisStatus(
        files.length === 1
          ? `Preparing ${files[0].name}...`
          : `Preparing ${files.length} documents...`
      );

      try {
        const preparedFiles = await Promise.all(files.map((file) => compressImageIfNeeded(file)));
        const formData = new FormData();
        preparedFiles.forEach((file) => formData.append("files", file));

        const sourceLabel =
          files.length === 1
            ? files[0].name
            : `${files.length} documents · ${files[0].name} + ${files.length - 1} more`;
        setAnalysisStatus(
          files.length === 1
            ? `Analyzing ${files[0].name}...`
            : `Combining ${files.length} documents...`
        );

        const payload = await postAnalyze(formData);
        persistSession(payload, "file", sourceLabel);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Network error while contacting the analyzer. Please try again."
        );
      } finally {
        setIsAnalyzing(false);
        setAnalysisStatus(null);
      }
      return;
    }

    // Separate Study Sheets mode: analyze each document sequentially and save all sheets
    stopGermanSpeech();
    setActiveSpeechId(null);
    setError(null);
    setIsAnalyzing(true);

    const createdSessions: SavedStudySession[] = [];
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setAnalysisStatus(`Analyzing ${i + 1} of ${files.length}...`);

        try {
          const preparedFile = await compressImageIfNeeded(file);
          const formData = new FormData();
          formData.append("files", preparedFile);
          const payload = await postAnalyze(formData);
          const session = createSessionRecord(payload, "file", file.name);
          createdSessions.push(session);
          setRecentSessions((prev) => [session, ...prev].slice(0, MAX_SAVED_SESSIONS));
        } catch (err: unknown) {
          const reason = err instanceof Error ? err.message : "Failed";
          failedMessages.push(`${file.name} (${reason})`);
        }
      }

      if (createdSessions.length > 0) {
        setActiveSession(createdSessions[0]);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      if (failedMessages.length > 0) {
        setError(
          createdSessions.length > 0
            ? `Saved ${createdSessions.length} study sheets, but some failed: ${failedMessages[0]}`
            : failedMessages[0]
        );
      }
    } finally {
      setIsAnalyzing(false);
      setAnalysisStatus(null);
    }
  };

  const handleAnalyzeUrl = (url: string) => {
    const formData = new FormData();
    formData.append("url", url);
    let hostname = url;
    try {
      hostname = new URL(url).hostname;
    } catch {
      // Keep raw string fallback
    }
    void runAnalysis(formData, "url", hostname, url);
  };

  const handleAnalyzeText = (text: string, label?: string) => {
    const formData = new FormData();
    formData.append("text", text);
    void runAnalysis(formData, "text", label || "Pasted German Passage");
  };

  const handleNewAnalysis = () => {
    stopGermanSpeech();
    setActiveSpeechId(null);
    setActiveSession(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigate = (target: "analyzer" | "cards" | "qa" | "quiz" | "recent") => {
    if (target === "analyzer") {
      handleNewAnalysis();
      return;
    }
    if (target === "cards" && activeSession) {
      document.getElementById("study-cards")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (target === "qa" && activeSession) {
      document.getElementById("practice-qa")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (target === "quiz" && activeSession) {
      document.getElementById("content-quiz")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (target === "recent") {
      document.getElementById("recent-sessions")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCopyMarkdown = async () => {
    if (!activeSession) return;
    const md = formatStudyMaterialAsMarkdown(activeSession.material);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 2000);
    } catch {
      setError("Could not copy to clipboard in this browser context.");
    }
  };

  const handleDeleteSession = (id: string) => {
    setRecentSessions((prev) => prev.filter((item) => item.id !== id));
    if (activeSession?.id === id) {
      setActiveSession(null);
    }
  };

  const activeMaterial = activeSession?.material ?? null;
  const hasQuiz = Boolean(activeMaterial?.quizList && activeMaterial.quizList.length > 0);
  const cefrLabel = activeMaterial?.cefrLevel
    ? CEFR_DESCRIPTIONS[activeMaterial.cefrLevel.toUpperCase()] || "German"
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        hasStudySheet={Boolean(activeMaterial)}
        hasQuiz={hasQuiz}
        onNavigate={handleNavigate}
        onNewAnalysis={handleNewAnalysis}
      />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Primary Reading & Input Stage (8 columns on desktop) */}
          <div className="lg:col-span-8 space-y-8 min-w-0">
            {!activeMaterial ? (
              <>
                <div className="space-y-3 max-w-2xl">
                  <p className="text-xs font-medium text-[#1D4ED8] tracking-wide">
                    German–English Educational Analyzer
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[#0F172A] leading-[1.15]">
                    Turn German worksheets, PDFs, and articles into bilingual study sheets
                  </h1>
                  <p className="text-base text-[#475569] leading-relaxed">
                    Upload one or more textbook pages, drop in multiple PDF handouts, or paste a
                    German web article. Lesewerk extracts each passage into stacked German and
                    English study cards with clear explanations and comprehension Q&amp;A.
                  </p>
                </div>

                <InputSwitcher
                  isAnalyzing={isAnalyzing}
                  analysisStatus={analysisStatus}
                  error={error}
                  onClearError={() => setError(null)}
                  onAnalyzeFiles={(files, mode) => void handleAnalyzeFiles(files, mode)}
                  onAnalyzeUrl={handleAnalyzeUrl}
                  onAnalyzeText={handleAnalyzeText}
                />

                {isAnalyzing && (
                  <div
                    aria-live="polite"
                    className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8 space-y-5"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-sm font-medium text-[#0F172A]">
                        {analysisStatus ||
                          "Extracting German sections, bilingual explanations, and Q&A..."}
                      </p>
                      <span className="text-xs font-mono text-[#64748B]">Processing</span>
                    </div>
                    <div className="space-y-3 animate-pulse">
                      <div className="h-4 bg-[#E2E8F0] rounded w-3/4" />
                      <div className="h-4 bg-[#F1F5F9] rounded w-full" />
                      <div className="h-4 bg-[#F1F5F9] rounded w-5/6" />
                      <div className="pt-4 border-t border-[#F1F5F9] space-y-2.5">
                        <div className="h-3.5 bg-[#F1F5F9] rounded w-2/3" />
                        <div className="h-3.5 bg-[#F1F5F9] rounded w-4/5" />
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Study Sheet Header */}
                <section className="space-y-5">
                  {error && (
                    <div
                      role="alert"
                      className="flex items-start justify-between gap-3 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] no-print"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle
                          className="w-4 h-4 mt-0.5 shrink-0 text-[#DC2626]"
                          aria-hidden="true"
                        />
                        <span>{error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setError(null)}
                        aria-label="Dismiss notice"
                        className="p-1 text-[#991B1B] hover:text-[#7F1D1D] rounded cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 no-print">
                    <button
                      type="button"
                      onClick={handleNewAnalysis}
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      Analyze More Documents
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyMarkdown}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedMarkdown ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                            Copied Markdown
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            Copy Markdown
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        Print Sheet
                      </button>
                    </div>
                  </div>

                  {/* Clean Editorial Document Masthead (Zero-Pill Metadata) */}
                  <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8 space-y-4">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
                      <span className="font-mono font-medium text-[#1D4ED8]">
                        CEFR {activeMaterial.cefrLevel}
                      </span>
                      {cefrLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{cefrLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeMaterial.sections.length}{" "}
                        {activeMaterial.sections.length === 1 ? "Section" : "Sections"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeMaterial.qaList.length} Q&amp;A
                      </span>
                      {activeMaterial.quizList && activeMaterial.quizList.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeMaterial.quizList.length} Quiz
                          </span>
                        </>
                      )}
                      {activeSession?.sourceLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          {isSafeHttpUrl(activeSession.sourceUrl) ? (
                            <a
                              href={activeSession.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4"
                            >
                              {activeSession.sourceLabel}
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="truncate max-w-[240px]">
                              {activeSession.sourceLabel}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A] leading-tight">
                      {activeMaterial.title}
                    </h1>

                    {(activeMaterial.summaryDe || activeMaterial.summaryEn) && (
                      <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
                        {activeMaterial.summaryDe && (
                          <p lang="de" className="text-[15px] text-[#1E293B] leading-relaxed">
                            {activeMaterial.summaryDe}
                          </p>
                        )}
                        {showEnglish && activeMaterial.summaryEn && (
                          <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                            {activeMaterial.summaryEn}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                {/* Stacked Bilingual Cards */}
                <section id="study-cards" aria-label="Bilingual study sections" className="space-y-6 scroll-mt-24">
                  {activeMaterial.sections.map((section, idx) => (
                    <BilingualSectionCard
                      key={`section-${activeSession?.id}-${idx}`}
                      section={section}
                      index={idx}
                      globalShowEnglish={showEnglish}
                      showExplanations={showExplanations}
                      speechRate={speechRate}
                      activeSpeechId={activeSpeechId}
                      onSpeechStateChange={setActiveSpeechId}
                    />
                  ))}
                </section>

                {/* Interactive Q&A Accordion */}
                <QAAccordion
                  key={`qa-${activeSession?.id}`}
                  qaList={activeMaterial.qaList}
                  globalShowEnglish={showEnglish}
                  speechRate={speechRate}
                  activeSpeechId={activeSpeechId}
                  onSpeechStateChange={setActiveSpeechId}
                />

                {/* Content-Based Bilingual Multiple-Choice Quiz */}
                {activeMaterial.quizList && activeMaterial.quizList.length > 0 && (
                  <QuizSection
                    key={`quiz-${activeSession?.id}`}
                    quizList={activeMaterial.quizList}
                    globalShowEnglish={showEnglish}
                    speechRate={speechRate}
                    activeSpeechId={activeSpeechId}
                    onSpeechStateChange={setActiveSpeechId}
                  />
                )}
              </>
            )}
          </div>

          {/* Right Control & Study Deck (4 columns on desktop) */}
          <div className="lg:col-span-4">
            <StudySidebar
              activeMaterial={activeMaterial}
              activeSessionId={activeSession?.id ?? null}
              recentSessions={recentSessions}
              showEnglish={showEnglish}
              onToggleEnglish={setShowEnglish}
              showExplanations={showExplanations}
              onToggleExplanations={setShowExplanations}
              speechRate={speechRate}
              onChangeSpeechRate={setSpeechRate}
              onSelectSession={(session) => {
                stopGermanSpeech();
                setActiveSpeechId(null);
                setActiveSession(session);
                setError(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onDeleteSession={handleDeleteSession}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white mt-12 no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>Lesewerk · German–English Bilingual Study Analyzer</span>
          <span>Supports worksheet images, PDFs, public web URLs, and German study passages</span>
        </div>
      </footer>
    </div>
  );
}
