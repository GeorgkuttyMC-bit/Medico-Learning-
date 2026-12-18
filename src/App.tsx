import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from "lucide-react";
import { Header } from "./components/Header";
import { InputSwitcher, type MultiFileMode } from "./components/InputSwitcher";
import { BilingualSectionCard } from "./components/BilingualSectionCard";
import { QAAccordion } from "./components/QAAccordion";
import { QuizSection } from "./components/QuizSection";
import { ExamPaperSection } from "./components/ExamPaperSection";
import { AgentExecutionPanel } from "./components/AgentExecutionPanel";
import { DownloadCenterCard } from "./components/DownloadCenterCard";
import { VoiceOverBar } from "./components/VoiceOverBar";
import { StudySidebar } from "./components/StudySidebar";
import { formatStudyMaterialAsMarkdown } from "./data/samples";
import {
  CEFR_DESCRIPTIONS,
  type AgentDeliverables,
  type AgentExecutionEntry,
  type AgentModelMeta,
  type ExamPaper,
  type ExportScope,
  type FreeModelPreference,
  type InputSourceType,
  type PresentationDeck,
  type SavedStudySession,
  type StudyMaterial,
  type StudyQA,
  type StudyQuizQuestion,
  type VoiceOverMode,
} from "./types/study";
import { stopSpeech } from "./utils/speech";
import { compressImageIfNeeded, prepareFilesForUpload } from "./utils/imageCompress";
import { exportStudyMaterialToPdf } from "./utils/pdfExport";
import { exportStudyMaterialToPptx } from "./utils/pptxExport";

const STORAGE_KEY = "lesewerk_recent_sessions_v1";
const MAX_SAVED_SESSIONS = 12;
const COMBINED_CHUNK_SIZE = 2;

type WorkspaceTab = "all" | "study" | "qa" | "quiz" | "exam";

const CEFR_RANK: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

function formatPendingModelLabel(pref: FreeModelPreference = "auto"): string {
  if (pref === "gemini-3.1-flash-lite") {
    return "gemini-3.1-flash-lite (Free)";
  }
  if (pref === "gemini-3.5-flash-lite") {
    return "gemini-3.5-flash-lite (Free)";
  }
  if (pref === "gemini-4-hydrogen") {
    return "gemini-4-hydrogen (Free · Auto-fallback)";
  }
  return "Auto Free Pool (3.1 Lite -> 3.5 Lite -> Hydrogen 4)";
}

function formatUsedModelLabel(
  meta?: AgentModelMeta,
  pref: FreeModelPreference = "auto"
): string {
  if (!meta?.modelUsed) {
    return formatPendingModelLabel(pref);
  }
  return meta.fallbackUsed
    ? `${meta.modelUsed} (Free · Auto-failover)`
    : `${meta.modelUsed} (Free)`;
}

function mergeChunkMaterials(chunks: StudyMaterial[], totalFiles: number): StudyMaterial {
  if (chunks.length === 1) return chunks[0];

  const allSections = chunks.flatMap((chunk) => chunk.sections || []);

  // Deduplicate Q&A items while preserving order, cap at 8 cohesive questions
  const seenQuestions = new Set<string>();
  const mergedQa: StudyQA[] = [];
  for (const chunk of chunks) {
    for (const qa of chunk.qaList || []) {
      const key = qa.questionDe.trim().toLowerCase();
      if (!seenQuestions.has(key) && mergedQa.length < 8) {
        seenQuestions.add(key);
        mergedQa.push(qa);
      }
    }
  }

  // Pick the highest detected CEFR level across chunks
  let bestCefr = chunks[0].cefrLevel || "B1";
  let bestRank = CEFR_RANK[bestCefr.toUpperCase()] ?? 0;
  for (const chunk of chunks) {
    const candidate = (chunk.cefrLevel || "").toUpperCase();
    const rank = CEFR_RANK[candidate] ?? 0;
    if (rank > bestRank) {
      bestRank = rank;
      bestCefr = candidate;
    }
  }

  const summaryDeParts = chunks
    .map((c) => c.summaryDe?.trim())
    .filter((s): s is string => Boolean(s));
  const summaryEnParts = chunks
    .map((c) => c.summaryEn?.trim())
    .filter((s): s is string => Boolean(s));
  const summaryMlParts = chunks
    .map((c) => c.summaryMl?.trim())
    .filter((s): s is string => Boolean(s));

  const primaryTitle = chunks[0].title?.trim() || `Combined Study Pack (${totalFiles} Documents)`;

  return {
    title: primaryTitle,
    cefrLevel: bestCefr,
    summaryDe: summaryDeParts.slice(0, 2).join(" "),
    summaryEn: summaryEnParts.slice(0, 2).join(" "),
    summaryMl: summaryMlParts.length > 0 ? summaryMlParts.slice(0, 2).join(" ") : undefined,
    sections: allSections,
    qaList: mergedQa,
    _meta: chunks[chunks.length - 1]._meta,
  };
}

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

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function makeLogId(): string {
  return `exec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [recentSessions, setRecentSessions] = useState<SavedStudySession[]>(() =>
    loadRecentSessions()
  );
  const [activeSession, setActiveSession] = useState<SavedStudySession | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("all");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingAssessments, setIsGeneratingAssessments] = useState(false);
  const [isBuildingDeck, setIsBuildingDeck] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingPptx, setIsExportingPptx] = useState(false);

  const [analysisStatus, setAnalysisStatus] = useState<string | null>(null);
  const [liveExecutionLog, setLiveExecutionLog] = useState<AgentExecutionEntry[]>([]);
  const liveLogRef = useRef<AgentExecutionEntry[]>([]);
  const lastModelPrefRef = useRef<FreeModelPreference>("auto");
  const lastSubmissionRef = useRef<(() => void) | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [assessmentNotice, setAssessmentNotice] = useState<string | null>(null);

  const [showEnglish, setShowEnglish] = useState(true);
  const [showMalayalam, setShowMalayalam] = useState(true);
  const [showExplanations, setShowExplanations] = useState(true);
  const [voiceOverEnabled, setVoiceOverEnabled] = useState(true);
  const [voiceOverMode, setVoiceOverMode] = useState<VoiceOverMode>("bilingual");
  const [speechRate, setSpeechRate] = useState(1.0);
  const [activeSpeechId, setActiveSpeechId] = useState<string | null>(null);
  const [nowPlayingLabel, setNowPlayingLabel] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const handleSpeechStateChange = (id: string | null, label?: string | null) => {
    setActiveSpeechId(id);
    setNowPlayingLabel(id ? (label ?? null) : null);
  };

  const handleToggleVoiceOver = (enabled: boolean) => {
    if (!enabled) {
      stopSpeech();
      handleSpeechStateChange(null, null);
    }
    setVoiceOverEnabled(enabled);
  };

  const syncVoiceOverFromDeliverables = (deliverables: AgentDeliverables) => {
    if (typeof deliverables.voiceOverEnabled === "boolean") {
      setVoiceOverEnabled(deliverables.voiceOverEnabled);
    }
    if (deliverables.voiceOverMode) {
      setVoiceOverMode(deliverables.voiceOverMode);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentSessions));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [recentSessions]);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  // Execution Log helpers (mirrors state into ref so completed runs persist cleanly onto sessions)
  const resetExecutionLog = () => {
    liveLogRef.current = [];
    setLiveExecutionLog([]);
  };

  const pushExecutionStep = (
    entry: Omit<AgentExecutionEntry, "id" | "timestamp">
  ): { id: string; startedAt: number } => {
    const id = makeLogId();
    const record: AgentExecutionEntry = {
      id,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    const next = [...liveLogRef.current, record];
    liveLogRef.current = next;
    setLiveExecutionLog(next);
    return { id, startedAt: Date.now() };
  };

  const updateExecutionStep = (
    id: string,
    patch: Partial<Omit<AgentExecutionEntry, "id" | "timestamp">>,
    syncToActiveSession = false
  ) => {
    const next = liveLogRef.current.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    liveLogRef.current = next;
    setLiveExecutionLog(next);

    if (syncToActiveSession) {
      setActiveSession((prev) => {
        if (!prev) return prev;
        const updated: SavedStudySession = {
          ...prev,
          executionLog: next,
        };
        setRecentSessions((list) =>
          list.map((s) => (s.id === updated.id ? updated : s))
        );
        return updated;
      });
    }
  };

  const createSessionRecord = (
    material: StudyMaterial,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string,
    goal?: string,
    executionLog?: AgentExecutionEntry[]
  ): SavedStudySession => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    sourceType,
    sourceLabel,
    sourceUrl,
    goal: goal || undefined,
    material,
    executionLog: executionLog ? [...executionLog] : [],
  });

  const persistSession = (
    material: StudyMaterial,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string,
    goal?: string,
    executionLog?: AgentExecutionEntry[]
  ) => {
    const newSession = createSessionRecord(
      material,
      sourceType,
      sourceLabel,
      sourceUrl,
      goal,
      executionLog
    );
    setActiveSession(newSession);
    setWorkspaceTab("all");
    setRecentSessions((prev) => [newSession, ...prev].slice(0, MAX_SAVED_SESSIONS));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateActiveSessionMaterial = (
    updater: (material: StudyMaterial) => StudyMaterial,
    logOverride?: AgentExecutionEntry[]
  ) => {
    setActiveSession((prev) => {
      if (!prev) return prev;
      const updatedSession: SavedStudySession = {
        ...prev,
        material: updater(prev.material),
        executionLog: logOverride ?? liveLogRef.current,
      };
      setRecentSessions((list) =>
        list.map((item) => (item.id === updatedSession.id ? updatedSession : item))
      );
      return updatedSession;
    });
  };

  const parseJsonResponse = async <T,>(response: Response): Promise<T> => {
    const rawBody = await response.text();
    let payload: (T & { error?: string }) | null = null;

    if (rawBody.trim()) {
      try {
        payload = JSON.parse(rawBody) as T & { error?: string };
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
          "The agent request timed out (504). Try analyzing fewer pages at once or switch to 'Separate Sheets' mode."
        );
      }
      const snippet = rawBody.replace(/\s+/g, " ").trim().slice(0, 140);
      throw new Error(
        snippet
          ? `Server error (${response.status}): ${snippet}`
          : `Request failed with status ${response.status}. Please try again.`
      );
    }

    if (!payload) {
      throw new Error("The agent returned an unexpected empty response. Please try again.");
    }

    return payload;
  };

  const postAnalyzeMaterial = async (formData: FormData): Promise<StudyMaterial> => {
    const response = await fetch("/api/analyze", {
      method: "POST",
      body: formData,
    });
    const payload = await parseJsonResponse<StudyMaterial>(response);
    if (!payload.sections || !Array.isArray(payload.sections)) {
      throw new Error("The agent returned an unexpected study material format. Please try again.");
    }
    return payload;
  };

  const postGenerateAssessments = async (
    material: StudyMaterial,
    goal?: string,
    variationSeed?: string,
    modelPreference: FreeModelPreference = "auto"
  ): Promise<{ quizList: StudyQuizQuestion[]; examPaper: ExamPaper; _meta?: AgentModelMeta }> => {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "generate_assessments",
        title: material.title,
        cefrLevel: material.cefrLevel,
        sections: material.sections,
        goal: goal || undefined,
        variationSeed: variationSeed || undefined,
        modelPreference,
      }),
    });
    const payload = await parseJsonResponse<{
      quizList?: StudyQuizQuestion[];
      examPaper?: ExamPaper;
      _meta?: AgentModelMeta;
    }>(response);
    if (!payload.quizList || !payload.examPaper) {
      throw new Error("Could not generate complete quiz and exam paper. Please try again.");
    }
    return {
      quizList: payload.quizList,
      examPaper: payload.examPaper,
      _meta: payload._meta,
    };
  };

  const postGenerateDeck = async (
    material: StudyMaterial,
    goal?: string,
    modelPreference: FreeModelPreference = "auto"
  ): Promise<PresentationDeck & { _meta?: AgentModelMeta }> => {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "generate_deck",
        title: material.title,
        cefrLevel: material.cefrLevel,
        summaryDe: material.summaryDe,
        summaryEn: material.summaryEn,
        summaryMl: material.summaryMl,
        sections: material.sections,
        qaCount: material.qaList.length,
        quizCount: material.quizList?.length ?? 0,
        examTitleDe: material.examPaper?.examTitleDe,
        examTotalMarks: material.examPaper?.totalMarks,
        goal: goal || undefined,
        modelPreference,
      }),
    });
    const payload = await parseJsonResponse<PresentationDeck & { _meta?: AgentModelMeta }>(response);
    if (!payload.slides || !Array.isArray(payload.slides) || payload.slides.length === 0) {
      throw new Error("Could not author presentation slides. Please try again.");
    }
    return payload;
  };

  // --- Fast Malayalam Localization Helpers (separate lightweight serverless calls) ---
  const postTranslateStudyMl = async (
    material: StudyMaterial,
    modelPreference: FreeModelPreference = "auto"
  ): Promise<{ material: StudyMaterial; meta?: AgentModelMeta }> => {
    const sections = material.sections || [];
    const chunkSize = 3;
    let summaryMl = material.summaryMl;
    const translatedSections = sections.map((sec) => ({ ...sec }));
    let translatedQa = (material.qaList || []).map((q) => ({ ...q }));
    let lastMeta: AgentModelMeta | undefined;

    for (let offset = 0; offset < Math.max(sections.length, 1); offset += chunkSize) {
      const secSlice = sections.slice(offset, offset + chunkSize);
      const isFirst = offset === 0;

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "translate_study_ml",
          summaryEn: isFirst ? material.summaryEn : undefined,
          sections: secSlice.map((s) => ({
            englishTranslation: s.englishTranslation,
            englishExplanation: s.englishExplanation,
            keyVocabulary: (s.keyVocabulary ?? []).map((v) => ({ termEn: v.termEn })),
          })),
          qaList: isFirst
            ? (material.qaList ?? []).map((q) => ({
                questionEn: q.questionEn,
                answerEn: q.answerEn,
              }))
            : [],
          modelPreference,
        }),
      });

      const payload = await parseJsonResponse<{
        summaryMl?: string;
        sectionsMl?: Array<{
          malayalamTranslation?: string;
          malayalamExplanation?: string;
          termsMl?: string[];
        }>;
        qaMl?: Array<{ questionMl?: string; answerMl?: string }>;
        _meta?: AgentModelMeta;
      }>(response);

      if (payload._meta) lastMeta = payload._meta;
      if (isFirst && payload.summaryMl) {
        summaryMl = payload.summaryMl;
      }

      if (Array.isArray(payload.sectionsMl)) {
        payload.sectionsMl.forEach((tr, localIdx) => {
          const targetIdx = offset + localIdx;
          if (!translatedSections[targetIdx]) return;
          const orig = translatedSections[targetIdx];
          translatedSections[targetIdx] = {
            ...orig,
            malayalamTranslation: tr.malayalamTranslation || orig.malayalamTranslation,
            malayalamExplanation: tr.malayalamExplanation || orig.malayalamExplanation,
            keyVocabulary: (orig.keyVocabulary ?? []).map((v, vIdx) => ({
              ...v,
              termMl: tr.termsMl?.[vIdx] || v.termMl,
            })),
          };
        });
      }

      if (isFirst && Array.isArray(payload.qaMl)) {
        translatedQa = translatedQa.map((q, qIdx) => ({
          ...q,
          questionMl: payload.qaMl?.[qIdx]?.questionMl || q.questionMl,
          answerMl: payload.qaMl?.[qIdx]?.answerMl || q.answerMl,
        }));
      }
    }

    return {
      material: {
        ...material,
        summaryMl,
        sections: translatedSections,
        qaList: translatedQa,
      },
      meta: lastMeta,
    };
  };

  const postTranslateAssessmentsMl = async (
    quizList: StudyQuizQuestion[] | undefined,
    examPaper: ExamPaper | undefined,
    modelPreference: FreeModelPreference = "auto"
  ): Promise<{
    quizList?: StudyQuizQuestion[];
    examPaper?: ExamPaper;
    meta?: AgentModelMeta;
  }> => {
    let nextQuiz = quizList;
    let nextExam = examPaper;
    let lastMeta: AgentModelMeta | undefined;

    if (quizList && quizList.length > 0) {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "translate_assessments_ml",
          target: "quiz",
          quizList: quizList.map((q) => ({
            questionEn: q.questionEn,
            options: q.options.map((o) => ({ textEn: o.textEn })),
            explanationEn: q.explanationEn,
          })),
          modelPreference,
        }),
      });
      const payload = await parseJsonResponse<{
        quizMl?: Array<{
          questionMl?: string;
          optionsMl?: string[];
          explanationMl?: string;
        }>;
        _meta?: AgentModelMeta;
      }>(response);
      if (payload._meta) lastMeta = payload._meta;
      if (Array.isArray(payload.quizMl)) {
        nextQuiz = quizList.map((q, idx) => {
          const tr = payload.quizMl?.[idx];
          if (!tr) return q;
          return {
            ...q,
            questionMl: tr.questionMl || q.questionMl,
            explanationMl: tr.explanationMl || q.explanationMl,
            options: q.options.map((o, oIdx) => ({
              ...o,
              textMl: tr.optionsMl?.[oIdx] || o.textMl,
            })),
          };
        });
      }
    }

    if (examPaper && examPaper.parts.length > 0) {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "translate_assessments_ml",
          target: "exam",
          examPaper: {
            examTitleEn: examPaper.examTitleEn,
            instructionsEn: examPaper.instructionsEn,
            parts: examPaper.parts.map((p) => ({
              partTitleEn: p.partTitleEn,
              instructionsEn: p.instructionsEn,
              questions: p.questions.map((q) => ({
                promptEn: q.promptEn,
                modelAnswerEn: q.modelAnswerEn,
              })),
            })),
          },
          modelPreference,
        }),
      });
      const payload = await parseJsonResponse<{
        examTitleMl?: string;
        instructionsMl?: string;
        partsMl?: Array<{
          partTitleMl?: string;
          instructionsMl?: string;
          questionsMl?: Array<{ promptMl?: string; modelAnswerMl?: string }>;
        }>;
        _meta?: AgentModelMeta;
      }>(response);
      if (payload._meta) lastMeta = payload._meta;
      nextExam = {
        ...examPaper,
        examTitleMl: payload.examTitleMl || examPaper.examTitleMl,
        instructionsMl: payload.instructionsMl || examPaper.instructionsMl,
        parts: examPaper.parts.map((p, pIdx) => {
          const trPart = payload.partsMl?.[pIdx];
          if (!trPart) return p;
          return {
            ...p,
            partTitleMl: trPart.partTitleMl || p.partTitleMl,
            instructionsMl: trPart.instructionsMl || p.instructionsMl,
            questions: p.questions.map((q, qIdx) => {
              const trQ = trPart.questionsMl?.[qIdx];
              if (!trQ) return q;
              return {
                ...q,
                promptMl: trQ.promptMl || q.promptMl,
                modelAnswerMl: trQ.modelAnswerMl || q.modelAnswerMl,
              };
            }),
          };
        }),
      };
    }

    return { quizList: nextQuiz, examPaper: nextExam, meta: lastMeta };
  };

  const postTranslateDeckMl = async (
    deck: PresentationDeck,
    modelPreference: FreeModelPreference = "auto"
  ): Promise<{ deck: PresentationDeck; meta?: AgentModelMeta }> => {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "translate_deck_ml",
        deckTitleEn: deck.deckTitleEn,
        subtitleEn: deck.subtitleEn,
        slides: deck.slides.map((s) => ({
          titleEn: s.titleEn,
          bulletsEn: s.bulletsEn,
          takeawayEn: s.takeawayEn,
        })),
        modelPreference,
      }),
    });
    const payload = await parseJsonResponse<{
      deckTitleMl?: string;
      subtitleMl?: string;
      slidesMl?: Array<{
        titleMl?: string;
        bulletsMl?: string[];
        takeawayMl?: string;
      }>;
      _meta?: AgentModelMeta;
    }>(response);

    return {
      deck: {
        ...deck,
        deckTitleMl: payload.deckTitleMl || deck.deckTitleMl,
        subtitleMl: payload.subtitleMl || deck.subtitleMl,
        slides: deck.slides.map((s, idx) => {
          const tr = payload.slidesMl?.[idx];
          if (!tr) return s;
          return {
            ...s,
            titleMl: tr.titleMl || s.titleMl,
            bulletsMl:
              Array.isArray(tr.bulletsMl) && tr.bulletsMl.length > 0
                ? tr.bulletsMl
                : s.bulletsMl,
            takeawayMl: tr.takeawayMl || s.takeawayMl,
          };
        }),
      },
      meta: payload._meta,
    };
  };

  /**
   * Runs fast Malayalam Localization + Agent 2 (Quiz & Exam Paper) + Agent 3 (Slide Deck).
   * Keeping each agent call focused prevents single-request timeouts on free models.
   */
  const runPostExtractionAgents = async (
    baseMaterial: StudyMaterial,
    deliverables: AgentDeliverables
  ): Promise<StudyMaterial> => {
    let finalMaterial: StudyMaterial = baseMaterial;
    const modelPref = deliverables.modelPreference || "auto";
    const pendingModel = formatPendingModelLabel(modelPref);

    // Agent 1B: Fast Malayalam Localization Agent for Study Cards & Q&A
    const needsStudyMl =
      !baseMaterial.summaryMl ||
      baseMaterial.sections.some((s) => !s.malayalamTranslation);
    if (needsStudyMl) {
      setAnalysisStatus("Malayalam Agent: Adding മലയാളം translations & explanations...");
      const mlStep = pushExecutionStep({
        agentName: "Malayalam Agent (Study)",
        modelOrEngine: pendingModel,
        action: "Translate study cards, vocabulary & Q&A to Malayalam",
        status: "running",
        summary: "Localizing extracted explanations and Q&A into native Malayalam script...",
      });
      try {
        const mlResult = await postTranslateStudyMl(finalMaterial, modelPref);
        finalMaterial = mlResult.material;
        updateExecutionStep(mlStep.id, {
          status: "completed",
          modelOrEngine: formatUsedModelLabel(mlResult.meta, modelPref),
          durationMs: Date.now() - mlStep.startedAt,
          summary: `Added Malayalam (മലയാളം) across ${finalMaterial.sections.length} study sections and ${finalMaterial.qaList.length} Q&A pairs.`,
        });
      } catch (mlErr: unknown) {
        updateExecutionStep(mlStep.id, {
          status: "error",
          durationMs: Date.now() - mlStep.startedAt,
          summary:
            mlErr instanceof Error
              ? `${mlErr.message} German & English sheets remain ready.`
              : "Malayalam localization paused. German & English sheets remain ready.",
        });
      }
    }

    // Agent 2: Quiz & Exam Paper Agent (fast DE + EN first, then fast Malayalam step)
    if (deliverables.quizzes || deliverables.examPaper) {
      setAnalysisStatus("Agent 2: Authoring quiz & exam paper (DE · EN)...");
      const step2 = pushExecutionStep({
        agentName: "Quiz & Exam Agent",
        modelOrEngine: pendingModel,
        action: "Author DE · EN quizzes & 3-part mock exam paper",
        status: "running",
        summary:
          "Drafting German & English quiz items and a structured exam paper with marking scheme...",
      });

      try {
        const assessments = await postGenerateAssessments(
          finalMaterial,
          deliverables.goal,
          undefined,
          modelPref
        );
        let nextQuiz = deliverables.quizzes ? assessments.quizList : undefined;
        let nextExam = deliverables.examPaper ? assessments.examPaper : undefined;
        updateExecutionStep(step2.id, {
          status: "completed",
          modelOrEngine: formatUsedModelLabel(assessments._meta, modelPref),
          durationMs: Date.now() - step2.startedAt,
          summary: `Authored ${assessments.quizList.length} quiz questions and a ${assessments.examPaper.totalMarks}-mark exam paper (${assessments.examPaper.parts.length} parts).`,
          details: [
            `Model Used: ${assessments._meta?.modelUsed || "Free Gemini Pool"}`,
            `Quiz: ${assessments.quizList.length} multiple-choice questions`,
            `Exam Title (DE): ${assessments.examPaper.examTitleDe}`,
            `Exam Title (EN): ${assessments.examPaper.examTitleEn}`,
            `Structure: ${assessments.examPaper.parts.length} parts · ${assessments.examPaper.durationMinutes} min · ${assessments.examPaper.totalMarks} marks`,
          ],
        });

        // Fast Malayalam pass for Quiz & Exam
        setAnalysisStatus("Malayalam Agent: Translating quiz & exam paper...");
        const mlAssessStep = pushExecutionStep({
          agentName: "Malayalam Agent (Quiz & Exam)",
          modelOrEngine: pendingModel,
          action: "Translate quiz & exam paper to Malayalam",
          status: "running",
          summary: "Adding മലയാളം versions of quiz questions, options, exam prompts & model answers...",
        });
        try {
          const mlAssess = await postTranslateAssessmentsMl(nextQuiz, nextExam, modelPref);
          nextQuiz = mlAssess.quizList;
          nextExam = mlAssess.examPaper;
          updateExecutionStep(mlAssessStep.id, {
            status: "completed",
            modelOrEngine: formatUsedModelLabel(mlAssess.meta, modelPref),
            durationMs: Date.now() - mlAssessStep.startedAt,
            summary: "Added Malayalam (മലയാളം) to quiz and exam paper.",
          });
        } catch (mlErr: unknown) {
          updateExecutionStep(mlAssessStep.id, {
            status: "error",
            durationMs: Date.now() - mlAssessStep.startedAt,
            summary:
              mlErr instanceof Error
                ? `${mlErr.message} German & English assessments remain ready.`
                : "Malayalam assessment translation paused.",
          });
        }

        finalMaterial = {
          ...finalMaterial,
          quizList: nextQuiz,
          examPaper: nextExam,
        };
      } catch (assessErr: unknown) {
        const reason =
          assessErr instanceof Error
            ? assessErr.message
            : "Could not complete quiz & exam generation.";
        updateExecutionStep(step2.id, {
          status: "error",
          durationMs: Date.now() - step2.startedAt,
          summary: reason,
        });
        setAssessmentNotice(
          `Study materials are ready, but quizzes/exam paper paused: ${reason}`
        );
      }
    } else {
      pushExecutionStep({
        agentName: "Quiz & Exam Agent",
        modelOrEngine: pendingModel,
        action: "Author bilingual MCQs & mock exam paper",
        status: "skipped",
        summary: "Skipped per selected output plan.",
      });
    }

    // Agent 3: Presentation Slide Deck Agent (fast DE + EN first, then fast Malayalam step)
    if (deliverables.presentationDeck) {
      setAnalysisStatus("Agent 3: Structuring PowerPoint slide deck...");
      const step3 = pushExecutionStep({
        agentName: "Slide Deck Agent",
        modelOrEngine: pendingModel,
        action: "Design bilingual 16:9 presentation slides",
        status: "running",
        summary:
          "Distilling study cards, vocabulary, quiz, and exam highlights into paired DE + EN slides...",
      });

      try {
        const deck = await postGenerateDeck(finalMaterial, deliverables.goal, modelPref);
        let nextDeck: PresentationDeck = deck;
        updateExecutionStep(step3.id, {
          status: "completed",
          modelOrEngine: formatUsedModelLabel(deck._meta, modelPref),
          durationMs: Date.now() - step3.startedAt,
          summary: `Structured ${deck.slides.length} presentation slides ready for PPTX download.`,
          details: [
            `Model Used: ${deck._meta?.modelUsed || "Free Gemini Pool"}`,
            `Deck Title (DE): ${deck.deckTitleDe}`,
            `Deck Title (EN): ${deck.deckTitleEn}`,
            ...deck.slides
              .slice(0, 6)
              .map((s, idx) => `Slide ${idx + 1}: ${s.titleDe} / ${s.titleEn}`),
          ],
        });

        try {
          const mlDeck = await postTranslateDeckMl(deck, modelPref);
          nextDeck = mlDeck.deck;
        } catch {
          // Keep DE + EN presentation deck ready even if Malayalam deck translation is busy
        }

        finalMaterial = {
          ...finalMaterial,
          presentationDeck: nextDeck,
        };
      } catch (deckErr: unknown) {
        const reason =
          deckErr instanceof Error ? deckErr.message : "Slide deck authoring paused.";
        updateExecutionStep(step3.id, {
          status: "error",
          durationMs: Date.now() - step3.startedAt,
          summary: `${reason} You can retry when clicking Download PPTX.`,
        });
      }
    } else {
      pushExecutionStep({
        agentName: "Slide Deck Agent",
        modelOrEngine: pendingModel,
        action: "Design bilingual 16:9 presentation slides",
        status: "skipped",
        summary: "Deferred — will run automatically on demand when you click Download PPTX.",
      });
    }

    return finalMaterial;
  };

  /**
   * Runs the full multi-agent pipeline (Study Agent -> Malayalam Agent -> Quiz & Exam -> Slide Deck)
   * with live step-by-step execution trace visible on the website.
   */
  const runMultiAgentOnFormData = async (
    formData: FormData,
    deliverables: AgentDeliverables,
    sourceLabel: string
  ): Promise<StudyMaterial> => {
    const modelPref = deliverables.modelPreference || "auto";
    lastModelPrefRef.current = modelPref;
    if (deliverables.goal) {
      formData.append("goal", deliverables.goal);
    }
    formData.append("modelPreference", modelPref);

    // Agent 1A: Fast Extraction & Bilingual Study Materials Agent (DE + EN)
    setAnalysisStatus("Agent 1: Extracting German & English study materials...");
    const step1 = pushExecutionStep({
      agentName: "Study Material Agent",
      modelOrEngine: formatPendingModelLabel(modelPref),
      action: "Extract & structure DE · EN study sheets",
      status: "running",
      summary: `Reading ${sourceLabel} and authoring paired German + English study cards and Q&A...`,
    });

    let baseMaterial: StudyMaterial;
    try {
      baseMaterial = await postAnalyzeMaterial(formData);
      updateExecutionStep(step1.id, {
        status: "completed",
        modelOrEngine: formatUsedModelLabel(baseMaterial._meta, modelPref),
        durationMs: Date.now() - step1.startedAt,
        summary: `Created ${baseMaterial.sections.length} study sections (CEFR ${baseMaterial.cefrLevel}) and ${baseMaterial.qaList.length} Q&A pairs.`,
        details: [
          `Model Used: ${baseMaterial._meta?.modelUsed || "Free Gemini Pool"}${
            baseMaterial._meta?.fallbackUsed ? " (Auto-failover)" : ""
          }`,
          `Title: ${baseMaterial.title}`,
          `Detected Level: CEFR ${baseMaterial.cefrLevel}`,
          `Study Sections: ${baseMaterial.sections.length} paired DE + EN cards`,
          `Comprehension Q&A: ${baseMaterial.qaList.length} bilingual items`,
        ],
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Extraction failed.";
      updateExecutionStep(step1.id, {
        status: "error",
        durationMs: Date.now() - step1.startedAt,
        summary: message,
      });
      throw err;
    }

    return runPostExtractionAgents(baseMaterial, deliverables);
  };

  const executeAgentPipeline = async (
    formData: FormData,
    deliverables: AgentDeliverables,
    sourceType: InputSourceType,
    sourceLabel: string,
    sourceUrl?: string
  ) => {
    stopSpeech();
    handleSpeechStateChange(null, null);
    syncVoiceOverFromDeliverables(deliverables);
    setError(null);
    setAssessmentNotice(null);
    resetExecutionLog();
    setIsAnalyzing(true);

    try {
      const finalMaterial = await runMultiAgentOnFormData(formData, deliverables, sourceLabel);
      persistSession(
        finalMaterial,
        sourceType,
        sourceLabel,
        sourceUrl,
        deliverables.goal,
        liveLogRef.current
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while contacting the Study Agent. Please try again."
      );
    } finally {
      setIsAnalyzing(false);
      setAnalysisStatus(null);
    }
  };

  const handleAnalyzeFiles = async (
    files: File[],
    mode: MultiFileMode,
    deliverables: AgentDeliverables
  ) => {
    if (files.length === 0) return;

    const modelPref = deliverables.modelPreference || "auto";
    lastModelPrefRef.current = modelPref;
    syncVoiceOverFromDeliverables(deliverables);
    lastSubmissionRef.current = () => void handleAnalyzeFiles(files, mode, deliverables);

    if (files.length === 1 || mode === "combined") {
      stopSpeech();
      handleSpeechStateChange(null, null);
      setError(null);
      setAssessmentNotice(null);
      resetExecutionLog();
      setIsAnalyzing(true);

      const sourceLabel =
        files.length === 1
          ? files[0].name
          : `${files.length} documents · ${files[0].name} + ${files.length - 1} more`;

      setAnalysisStatus(`Preparing ${sourceLabel}...`);
      const prepStep = pushExecutionStep({
        agentName: "Document Prep",
        modelOrEngine: "Client Image Optimizer",
        action: "Validate & optimize uploaded documents",
        status: "running",
        summary: `Preparing ${files.length} ${files.length === 1 ? "file" : "files"} for upload...`,
      });

      try {
        const preparedFiles = await prepareFilesForUpload(files);
        const totalPreparedBytes = preparedFiles.reduce((sum, f) => sum + f.size, 0);
        updateExecutionStep(prepStep.id, {
          status: "completed",
          durationMs: Date.now() - prepStep.startedAt,
          summary: `Prepared ${preparedFiles.length} ${
            preparedFiles.length === 1 ? "document" : "documents"
          } (${formatKb(totalPreparedBytes)} total).`,
          details: preparedFiles.map((f, i) => `${i + 1}. ${f.name} (${formatKb(f.size)})`),
        });

        let finalMaterial: StudyMaterial;

        if (preparedFiles.length <= COMBINED_CHUNK_SIZE) {
          // 1-2 files: analyze in one fast call
          const formData = new FormData();
          preparedFiles.forEach((file) => formData.append("files", file));
          finalMaterial = await runMultiAgentOnFormData(formData, deliverables, sourceLabel);
        } else {
          // 3-6 combined files: smart 2-page batching so serverless calls stay ultra-fast and never hit 504
          const chunks: File[][] = [];
          for (let i = 0; i < preparedFiles.length; i += COMBINED_CHUNK_SIZE) {
            chunks.push(preparedFiles.slice(i, i + COMBINED_CHUNK_SIZE));
          }

          const extractedChunks: StudyMaterial[] = [];
          const skippedBatchReasons: string[] = [];

          for (let batchIdx = 0; batchIdx < chunks.length; batchIdx++) {
            const batchFiles = chunks[batchIdx];
            const startPage = batchIdx * COMBINED_CHUNK_SIZE + 1;
            const endPage = startPage + batchFiles.length - 1;
            const pageRange =
              startPage === endPage ? `Page ${startPage}` : `Pages ${startPage}–${endPage}`;

            setAnalysisStatus(
              `Batch ${batchIdx + 1}/${chunks.length}: Analyzing ${pageRange}...`
            );

            const batchStep = pushExecutionStep({
              agentName: `Study Agent · Batch ${batchIdx + 1}/${chunks.length}`,
              modelOrEngine: formatPendingModelLabel(modelPref),
              action: `Extract bilingual study cards (${pageRange})`,
              status: "running",
              summary: `Analyzing ${batchFiles.map((f) => f.name).join(", ")}...`,
            });

            const batchForm = new FormData();
            batchFiles.forEach((file) => batchForm.append("files", file));
            if (deliverables.goal) {
              batchForm.append("goal", deliverables.goal);
            }
            batchForm.append("modelPreference", modelPref);

            try {
              const chunkMaterial = await postAnalyzeMaterial(batchForm);
              extractedChunks.push(chunkMaterial);
              updateExecutionStep(batchStep.id, {
                status: "completed",
                modelOrEngine: formatUsedModelLabel(chunkMaterial._meta, modelPref),
                durationMs: Date.now() - batchStep.startedAt,
                summary: `Extracted ${chunkMaterial.sections.length} study sections & ${chunkMaterial.qaList.length} Q&A from ${pageRange}.`,
                details: [
                  `Model Used: ${chunkMaterial._meta?.modelUsed || "Free Gemini Pool"}${
                    chunkMaterial._meta?.fallbackUsed ? " (Auto-failover)" : ""
                  }`,
                  `Topic: ${chunkMaterial.title}`,
                  `Sections: ${chunkMaterial.sections.length} paired DE + EN cards`,
                ],
              });
            } catch (batchErr: unknown) {
              const reason =
                batchErr instanceof Error ? batchErr.message : "Batch analysis failed.";
              skippedBatchReasons.push(`${pageRange}: ${reason}`);
              updateExecutionStep(batchStep.id, {
                status: "error",
                durationMs: Date.now() - batchStep.startedAt,
                summary: reason,
              });
            }
          }

          if (extractedChunks.length === 0) {
            throw new Error(
              skippedBatchReasons[0] ||
                "Could not extract study materials from these files. Please try again."
            );
          }

          const mergedBase = mergeChunkMaterials(extractedChunks, preparedFiles.length);
          if (skippedBatchReasons.length > 0) {
            setAssessmentNotice(
              `Merged ${extractedChunks.length} of ${chunks.length} batches cleanly. Notice: ${skippedBatchReasons[0]}`
            );
          }

          finalMaterial = await runPostExtractionAgents(mergedBase, deliverables);
        }

        persistSession(
          finalMaterial,
          "file",
          sourceLabel,
          undefined,
          deliverables.goal,
          liveLogRef.current
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Network error while contacting the Study Agent. Please try again."
        );
      } finally {
        setIsAnalyzing(false);
        setAnalysisStatus(null);
      }
      return;
    }

    // Separate Study Sheets mode: run agent on each file sequentially
    stopSpeech();
    handleSpeechStateChange(null, null);
    setError(null);
    setAssessmentNotice(null);
    resetExecutionLog();
    setIsAnalyzing(true);

    const createdSessions: SavedStudySession[] = [];
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setAnalysisStatus(`Document ${i + 1} of ${files.length}: ${file.name}`);

        try {
          const preparedFile = await compressImageIfNeeded(file);
          const formData = new FormData();
          formData.append("files", preparedFile);

          const finalMaterial = await runMultiAgentOnFormData(
            formData,
            deliverables,
            `Document ${i + 1}/${files.length}: ${file.name}`
          );

          const session = createSessionRecord(
            finalMaterial,
            "file",
            file.name,
            undefined,
            deliverables.goal,
            liveLogRef.current
          );
          createdSessions.push(session);
          setRecentSessions((prev) => [session, ...prev].slice(0, MAX_SAVED_SESSIONS));
        } catch (err: unknown) {
          const reason = err instanceof Error ? err.message : "Failed";
          failedMessages.push(`${file.name} (${reason})`);
        }
      }

      if (createdSessions.length > 0) {
        setActiveSession(createdSessions[0]);
        setWorkspaceTab("all");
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

  const handleAnalyzeUrl = (url: string, deliverables: AgentDeliverables) => {
    lastSubmissionRef.current = () => handleAnalyzeUrl(url, deliverables);
    const formData = new FormData();
    formData.append("url", url);
    let hostname = url;
    try {
      hostname = new URL(url).hostname;
    } catch {
      // Keep raw string fallback
    }
    void executeAgentPipeline(formData, deliverables, "url", hostname, url);
  };

  const handleAnalyzeText = (text: string, deliverables: AgentDeliverables, label?: string) => {
    lastSubmissionRef.current = () => handleAnalyzeText(text, deliverables, label);
    const formData = new FormData();
    formData.append("text", text);
    void executeAgentPipeline(formData, deliverables, "text", label || "Pasted German Passage");
  };

  const handleRegenerateAssessments = async () => {
    if (!activeSession || isGeneratingAssessments) return;
    stopSpeech();
    handleSpeechStateChange(null, null);
    setAssessmentNotice(null);
    setError(null);
    setIsGeneratingAssessments(true);

    // Sync live log from active session first
    const modelPref = lastModelPrefRef.current;
    liveLogRef.current = activeSession.executionLog ?? liveLogRef.current;
    const step = pushExecutionStep({
      agentName: "Quiz & Exam Agent",
      modelOrEngine: formatPendingModelLabel(modelPref),
      action: "Generate fresh quiz & exam question paper",
      status: "running",
      summary: "Authoring a new set of bilingual quiz questions and a 3-part mock exam paper...",
    });

    try {
      const variationSeed = `set-${Date.now().toString(36)}`;
      const assessments = await postGenerateAssessments(
        activeSession.material,
        activeSession.goal,
        variationSeed,
        modelPref
      );
      let nextQuiz = assessments.quizList;
      let nextExam = assessments.examPaper;
      updateExecutionStep(
        step.id,
        {
          status: "completed",
          modelOrEngine: formatUsedModelLabel(assessments._meta, modelPref),
          durationMs: Date.now() - step.startedAt,
          summary: `Generated fresh ${assessments.quizList.length}-question quiz and ${assessments.examPaper.totalMarks}-mark exam paper.`,
          details: [
            `Model Used: ${assessments._meta?.modelUsed || "Free Gemini Pool"}`,
            `Exam Title (DE): ${assessments.examPaper.examTitleDe}`,
            `Exam Title (EN): ${assessments.examPaper.examTitleEn}`,
          ],
        },
        false
      );
      try {
        const mlAssess = await postTranslateAssessmentsMl(nextQuiz, nextExam, modelPref);
        nextQuiz = mlAssess.quizList ?? nextQuiz;
        nextExam = mlAssess.examPaper ?? nextExam;
      } catch {
        // Keep DE + EN assessments if Malayalam translation is momentarily busy
      }
      updateActiveSessionMaterial(
        (material) => ({
          ...material,
          quizList: nextQuiz,
          examPaper: nextExam,
        }),
        liveLogRef.current
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not generate a new quiz and exam paper right now. Please try again.";
      updateExecutionStep(
        step.id,
        {
          status: "error",
          durationMs: Date.now() - step.startedAt,
          summary: message,
        },
        true
      );
      setAssessmentNotice(message);
    } finally {
      setIsGeneratingAssessments(false);
    }
  };

  const handleDownloadPdf = (scope: ExportScope, includeAnswers: boolean) => {
    if (!activeSession || isExportingPdf) return;
    setError(null);
    setIsExportingPdf(true);

    liveLogRef.current = activeSession.executionLog ?? liveLogRef.current;
    const scopeName =
      scope === "all"
        ? "Complete Bilingual Study Pack"
        : scope === "study"
        ? "Study Materials & Q&A"
        : scope === "quiz"
        ? "Content Quiz"
        : "Exam Question Paper";

    const step = pushExecutionStep({
      agentName: "PDF Export Agent",
      modelOrEngine: "jsPDF Vector Compiler",
      action: `Compile ${scopeName} PDF`,
      status: "running",
      summary: `Laying out A4 bilingual PDF (${includeAnswers ? "with answer keys" : "blank student version"})...`,
    });

    // Yield one frame so React renders the running trace before synchronous PDF compilation
    window.setTimeout(() => {
      try {
        const result = exportStudyMaterialToPdf(activeSession.material, {
          scope,
          includeAnswers,
          goal: activeSession.goal,
        });
        updateExecutionStep(
          step.id,
          {
            status: "completed",
            durationMs: Date.now() - step.startedAt,
            summary: `Downloaded ${result.fileName} (${result.pageCount} pages · ${formatKb(result.sizeBytes)}).`,
            details: [
              `File: ${result.fileName}`,
              `Pages: ${result.pageCount} A4 pages`,
              `File Size: ${formatKb(result.sizeBytes)}`,
              `Answer Keys / Marking Scheme: ${includeAnswers ? "Included" : "Hidden (Blank Paper)"}`,
            ],
          },
          true
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "PDF generation failed.";
        updateExecutionStep(
          step.id,
          {
            status: "error",
            durationMs: Date.now() - step.startedAt,
            summary: msg,
          },
          true
        );
        setError(`PDF export failed: ${msg}`);
      } finally {
        setIsExportingPdf(false);
      }
    }, 30);
  };

  const handleDownloadPptx = async (
    scope: ExportScope,
    includeAnswers: boolean,
    forceRebuildDeck = false
  ) => {
    if (!activeSession || isExportingPptx || isBuildingDeck) return;
    setError(null);

    liveLogRef.current = activeSession.executionLog ?? liveLogRef.current;

    let deckToUse: PresentationDeck | undefined = activeSession.material.presentationDeck;
    const needsAiDeck = (scope === "all" || scope === "study") && (!deckToUse || forceRebuildDeck);

    if (needsAiDeck) {
      const modelPref = lastModelPrefRef.current;
      setIsBuildingDeck(true);
      const deckStep = pushExecutionStep({
        agentName: "Slide Deck Agent",
        modelOrEngine: formatPendingModelLabel(modelPref),
        action: forceRebuildDeck
          ? "Rebuild bilingual presentation slide blueprint"
          : "Author bilingual presentation slide blueprint",
        status: "running",
        summary: "Structuring German & English slides, key takeaways, and speaker notes...",
      });

      try {
        const deckRes = await postGenerateDeck(
          activeSession.material,
          activeSession.goal,
          modelPref
        );
        deckToUse = deckRes;
        try {
          const mlDeck = await postTranslateDeckMl(deckRes, modelPref);
          deckToUse = mlDeck.deck;
        } catch {
          // Keep DE + EN presentation deck ready
        }
        updateExecutionStep(
          deckStep.id,
          {
            status: "completed",
            modelOrEngine: formatUsedModelLabel(deckRes._meta, modelPref),
            durationMs: Date.now() - deckStep.startedAt,
            summary: `Authored ${deckToUse.slides.length} presentation slides (DE · EN · ML).`,
            details: [
              `Model Used: ${deckRes._meta?.modelUsed || "Free Gemini Pool"}`,
              `Deck Title (DE): ${deckToUse.deckTitleDe}`,
              `Deck Title (EN): ${deckToUse.deckTitleEn}`,
              ...deckToUse.slides
                .slice(0, 6)
                .map((s, idx) => `Slide ${idx + 1}: ${s.titleDe} / ${s.titleEn}`),
            ],
          },
          false
        );
        updateActiveSessionMaterial(
          (mat) => ({ ...mat, presentationDeck: deckToUse }),
          liveLogRef.current
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Could not author slide blueprint.";
        updateExecutionStep(
          deckStep.id,
          {
            status: "error",
            durationMs: Date.now() - deckStep.startedAt,
            summary: `${msg} Proceeding with direct structured bilingual slides.`,
          },
          true
        );
      } finally {
        setIsBuildingDeck(false);
      }
    }

    setIsExportingPptx(true);
    const scopeName =
      scope === "all"
        ? "Complete Bilingual Presentation"
        : scope === "study"
        ? "Study Materials Deck"
        : scope === "quiz"
        ? "Content Quiz Deck"
        : "Exam Paper Deck";

    const compileStep = pushExecutionStep({
      agentName: "PPTX Export Agent",
      modelOrEngine: "PptxGenJS 16:9 Compiler",
      action: `Compile ${scopeName} (.pptx)`,
      status: "running",
      summary: "Rendering widescreen German & English PowerPoint slides and speaker notes...",
    });

    try {
      const result = await exportStudyMaterialToPptx(activeSession.material, {
        scope,
        includeAnswers,
        deck: deckToUse,
        goal: activeSession.goal,
      });
      updateExecutionStep(
        compileStep.id,
        {
          status: "completed",
          durationMs: Date.now() - compileStep.startedAt,
          summary: `Downloaded ${result.fileName} (${result.slideCount} slides · ${formatKb(result.sizeBytes)}).`,
          details: [
            `File: ${result.fileName}`,
            `Slides: ${result.slideCount} widescreen 16:9 slides`,
            `File Size: ${formatKb(result.sizeBytes)}`,
            `Answer Keys / Marking Scheme: ${includeAnswers ? "Included" : "Hidden"}`,
          ],
        },
        true
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "PPTX compilation failed.";
      updateExecutionStep(
        compileStep.id,
        {
          status: "error",
          durationMs: Date.now() - compileStep.startedAt,
          summary: msg,
        },
        true
      );
      setError(`PowerPoint export failed: ${msg}`);
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleNewAnalysis = () => {
    stopSpeech();
    handleSpeechStateChange(null, null);
    setActiveSession(null);
    setWorkspaceTab("all");
    setError(null);
    setAssessmentNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigate = (target: "analyzer" | "cards" | "quiz" | "exam" | "recent") => {
    if (target === "analyzer") {
      handleNewAnalysis();
      return;
    }
    if (target === "cards" && activeSession) {
      setWorkspaceTab("all");
      window.setTimeout(() => {
        document.getElementById("study-cards")?.scrollIntoView({ behavior: "smooth" });
      }, 30);
      return;
    }
    if (target === "quiz" && activeSession) {
      if (workspaceTab !== "all" && workspaceTab !== "quiz") {
        setWorkspaceTab("quiz");
      }
      window.setTimeout(() => {
        document.getElementById("content-quiz")?.scrollIntoView({ behavior: "smooth" });
      }, 30);
      return;
    }
    if (target === "exam" && activeSession) {
      if (workspaceTab !== "all" && workspaceTab !== "exam") {
        setWorkspaceTab("exam");
      }
      window.setTimeout(() => {
        document.getElementById("exam-paper")?.scrollIntoView({ behavior: "smooth" });
      }, 30);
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
  const hasExamPaper = Boolean(
    activeMaterial?.examPaper && activeMaterial.examPaper.parts.length > 0
  );
  const cefrLabel = activeMaterial?.cefrLevel
    ? CEFR_DESCRIPTIONS[activeMaterial.cefrLevel.toUpperCase()] || "German"
    : null;

  const isAnyAgentRunning =
    isAnalyzing || isGeneratingAssessments || isBuildingDeck || isExportingPdf || isExportingPptx;

  const displayedExecutionEntries = activeSession
    ? liveExecutionLog.length > 0
      ? liveExecutionLog
      : activeSession.executionLog ?? []
    : liveExecutionLog;

  const showStudySection = workspaceTab === "all" || workspaceTab === "study";
  const showQaSection = workspaceTab === "all" || workspaceTab === "qa";
  const showQuizSection = workspaceTab === "all" || workspaceTab === "quiz";
  const showExamSection = workspaceTab === "all" || workspaceTab === "exam";

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        hasStudySheet={Boolean(activeMaterial)}
        hasQuiz={hasQuiz}
        hasExamPaper={hasExamPaper}
        onNavigate={handleNavigate}
        onNewAnalysis={handleNewAnalysis}
      />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Primary Reading & Agent Stage (8 columns on desktop) */}
          <div className="lg:col-span-8 space-y-8 min-w-0">
            {!activeMaterial ? (
              <>
                <div className="space-y-3 max-w-2xl">
                  <p className="text-xs font-medium text-[#1D4ED8] tracking-wide">
                    German · English · Malayalam Study Agent
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[#0F172A] leading-[1.15]">
                    Turn German worksheets and articles into trilingual study sheets, quizzes, and exam papers
                  </h1>
                  <p className="text-base text-[#475569] leading-relaxed">
                    Upload textbook photos or PDFs, paste a link, or drop in German text. Get
                    German, English &amp; Malayalam explanations, optional German &amp; English
                    voice-over tutoring for content and Q&amp;A, and PDF or PowerPoint downloads.
                  </p>
                </div>

                <InputSwitcher
                  isAnalyzing={isAnalyzing}
                  analysisStatus={analysisStatus}
                  error={error}
                  onClearError={() => setError(null)}
                  onAnalyzeFiles={(files, mode, deliverables) =>
                    void handleAnalyzeFiles(files, mode, deliverables)
                  }
                  onAnalyzeUrl={handleAnalyzeUrl}
                  onAnalyzeText={handleAnalyzeText}
                />

                {displayedExecutionEntries.length > 0 && (
                  <AgentExecutionPanel
                    entries={displayedExecutionEntries}
                    isRunning={isAnyAgentRunning}
                    defaultExpanded={true}
                    onRetry={
                      lastSubmissionRef.current
                        ? () => lastSubmissionRef.current?.()
                        : undefined
                    }
                  />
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

                  {assessmentNotice && (
                    <div
                      role="status"
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E] no-print"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle
                          className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]"
                          aria-hidden="true"
                        />
                        <span>{assessmentNotice}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isGeneratingAssessments}
                          onClick={() => void handleRegenerateAssessments()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#92400E] bg-white border border-[#FCD34D] hover:bg-[#FEF3C7] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {isGeneratingAssessments ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          Retry Quizzes &amp; Exam
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssessmentNotice(null)}
                          aria-label="Dismiss assessment notice"
                          className="p-1 text-[#92400E] hover:text-[#78350F] rounded cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 no-print">
                    <button
                      type="button"
                      onClick={handleNewAnalysis}
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      Run Agent on New Content
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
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
                        Print Pack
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
                      {hasQuiz && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeMaterial.quizList?.length} Quiz
                          </span>
                        </>
                      )}
                      {hasExamPaper && activeMaterial.examPaper && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeMaterial.examPaper.totalMarks}-pt Exam
                          </span>
                        </>
                      )}
                      {activeMaterial.presentationDeck && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeMaterial.presentationDeck.slides.length} Slides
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

                    {activeSession?.goal && (
                      <p className="text-xs text-[#475569]">
                        <span className="font-medium text-[#0F172A]">Exam / Study Focus: </span>
                        {activeSession.goal}
                      </p>
                    )}

                    {(activeMaterial.summaryDe ||
                      activeMaterial.summaryEn ||
                      activeMaterial.summaryMl) && (
                      <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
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
                        {showMalayalam && activeMaterial.summaryMl && (
                          <p
                            lang="ml"
                            className="font-malayalam text-sm text-[#334155] leading-relaxed"
                          >
                            {activeMaterial.summaryMl}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Selectable German & English Voice-Over Tutor */}
                  <VoiceOverBar
                    material={activeMaterial}
                    enabled={voiceOverEnabled}
                    onToggleEnabled={handleToggleVoiceOver}
                    mode={voiceOverMode}
                    onChangeMode={setVoiceOverMode}
                    speechRate={speechRate}
                    onChangeSpeechRate={setSpeechRate}
                    activeSpeechId={activeSpeechId}
                    nowPlayingLabel={nowPlayingLabel}
                    onSpeechStateChange={handleSpeechStateChange}
                  />

                  {/* PDF & PowerPoint (PPTX) Agent Download Center */}
                  <DownloadCenterCard
                    material={activeMaterial}
                    isExportingPdf={isExportingPdf}
                    isExportingPptx={isExportingPptx}
                    isBuildingDeck={isBuildingDeck}
                    onDownloadPdf={handleDownloadPdf}
                    onDownloadPptx={(scope, includeAnswers, forceRebuild) =>
                      void handleDownloadPptx(scope, includeAnswers, forceRebuild)
                    }
                  />

                  {/* Live & Persistent Agent Execution Trace */}
                  {displayedExecutionEntries.length > 0 && (
                    <AgentExecutionPanel
                      entries={displayedExecutionEntries}
                      isRunning={isAnyAgentRunning}
                      defaultExpanded={isAnyAgentRunning}
                    />
                  )}

                  {/* Deliverable Focus Tabs (clean horizontal scroll on mobile) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
                    <div className="overflow-x-auto -mx-1 px-1 pb-1 sm:pb-0">
                      <div
                        role="tablist"
                        aria-label="Study package sections"
                        className="inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/60 rounded-lg"
                      >
                        {(
                          [
                            { id: "all", label: "Complete Pack" },
                            {
                              id: "study",
                              label: `Study Cards (${activeMaterial.sections.length})`,
                            },
                            { id: "qa", label: `Q&A (${activeMaterial.qaList.length})` },
                            {
                              id: "quiz",
                              label: hasQuiz
                                ? `Quiz (${activeMaterial.quizList?.length})`
                                : "Quiz",
                            },
                            {
                              id: "exam",
                              label:
                                hasExamPaper && activeMaterial.examPaper
                                  ? `Exam Paper (${activeMaterial.examPaper.totalMarks} pts)`
                                  : "Exam Paper",
                            },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={workspaceTab === tab.id}
                            onClick={() => setWorkspaceTab(tab.id)}
                            className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              workspaceTab === tab.id
                                ? "bg-white text-[#0F172A] shadow-xs"
                                : "text-[#475569] hover:text-[#0F172A]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(!hasQuiz || !hasExamPaper) && (
                      <button
                        type="button"
                        disabled={isGeneratingAssessments}
                        onClick={() => void handleRegenerateAssessments()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#94A3B8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isGeneratingAssessments ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            Building Quiz &amp; Exam...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            Generate Quiz &amp; Exam Paper
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </section>

                {/* Stacked Trilingual Study Cards (DE · EN · ML) */}
                {showStudySection && (
                  <section
                    id="study-cards"
                    aria-label="Trilingual study sections"
                    className="space-y-6 scroll-mt-24"
                  >
                    {activeMaterial.sections.map((section, idx) => (
                      <BilingualSectionCard
                        key={`section-${activeSession?.id}-${idx}`}
                        section={section}
                        index={idx}
                        globalShowEnglish={showEnglish}
                        globalShowMalayalam={showMalayalam}
                        showExplanations={showExplanations}
                        voiceOverEnabled={voiceOverEnabled}
                        voiceOverMode={voiceOverMode}
                        speechRate={speechRate}
                        activeSpeechId={activeSpeechId}
                        onSpeechStateChange={handleSpeechStateChange}
                      />
                    ))}
                  </section>
                )}

                {/* Interactive Trilingual Q&A Accordion */}
                {showQaSection && (
                  <QAAccordion
                    key={`qa-${activeSession?.id}`}
                    qaList={activeMaterial.qaList}
                    globalShowEnglish={showEnglish}
                    globalShowMalayalam={showMalayalam}
                    voiceOverEnabled={voiceOverEnabled}
                    voiceOverMode={voiceOverMode}
                    speechRate={speechRate}
                    activeSpeechId={activeSpeechId}
                    onSpeechStateChange={handleSpeechStateChange}
                  />
                )}

                {/* Content-Based Trilingual Multiple-Choice Quiz */}
                {showQuizSection && hasQuiz && activeMaterial.quizList && (
                  <QuizSection
                    key={`quiz-${activeSession?.id}-${activeMaterial.quizList[0]?.questionDe.slice(0, 16)}`}
                    quizList={activeMaterial.quizList}
                    globalShowEnglish={showEnglish}
                    globalShowMalayalam={showMalayalam}
                    voiceOverEnabled={voiceOverEnabled}
                    voiceOverMode={voiceOverMode}
                    speechRate={speechRate}
                    activeSpeechId={activeSpeechId}
                    onSpeechStateChange={handleSpeechStateChange}
                    onRegenerateAssessments={() => void handleRegenerateAssessments()}
                    isRegenerating={isGeneratingAssessments}
                  />
                )}

                {workspaceTab === "quiz" && !hasQuiz && (
                  <section className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-[#0F172A]">
                      No Quiz Generated Yet for This Sheet
                    </h2>
                    <p className="text-sm text-[#64748B] max-w-md mx-auto">
                      Ask the study agent to create a German, English &amp; Malayalam quiz and mock
                      exam paper based on these study sections.
                    </p>
                    <button
                      type="button"
                      disabled={isGeneratingAssessments}
                      onClick={() => void handleRegenerateAssessments()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#94A3B8] rounded-lg transition-colors cursor-pointer"
                    >
                      {isGeneratingAssessments ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          Generating Quiz &amp; Exam Paper...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4" aria-hidden="true" />
                          Generate Quiz &amp; Exam Paper
                        </>
                      )}
                    </button>
                  </section>
                )}

                {/* Trilingual German, English & Malayalam Exam Question Paper */}
                {showExamSection && hasExamPaper && activeMaterial.examPaper && (
                  <ExamPaperSection
                    key={`exam-${activeSession?.id}-${activeMaterial.examPaper.examTitleDe.slice(0, 16)}`}
                    examPaper={activeMaterial.examPaper}
                    cefrLevel={activeMaterial.cefrLevel}
                    globalShowMalayalam={showMalayalam}
                    voiceOverEnabled={voiceOverEnabled}
                    voiceOverMode={voiceOverMode}
                    speechRate={speechRate}
                    activeSpeechId={activeSpeechId}
                    onSpeechStateChange={handleSpeechStateChange}
                    onRegenerateAssessments={() => void handleRegenerateAssessments()}
                    isRegenerating={isGeneratingAssessments}
                    onDownloadExamPdf={(includeAns) => handleDownloadPdf("exam", includeAns)}
                    onDownloadExamPptx={(includeAns) =>
                      void handleDownloadPptx("exam", includeAns, false)
                    }
                  />
                )}

                {workspaceTab === "exam" && !hasExamPaper && (
                  <section className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-[#0F172A]">
                      No Exam Paper Generated Yet for This Sheet
                    </h2>
                    <p className="text-sm text-[#64748B] max-w-md mx-auto">
                      Generate a structured 3-part German &amp; English exam question paper with
                      mark allocations and a bilingual marking scheme.
                    </p>
                    <button
                      type="button"
                      disabled={isGeneratingAssessments}
                      onClick={() => void handleRegenerateAssessments()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#94A3B8] rounded-lg transition-colors cursor-pointer"
                    >
                      {isGeneratingAssessments ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          Generating Exam Paper...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4" aria-hidden="true" />
                          Generate Bilingual Exam Paper
                        </>
                      )}
                    </button>
                  </section>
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
              showMalayalam={showMalayalam}
              onToggleMalayalam={setShowMalayalam}
              showExplanations={showExplanations}
              onToggleExplanations={setShowExplanations}
              voiceOverEnabled={voiceOverEnabled}
              onToggleVoiceOver={handleToggleVoiceOver}
              speechRate={speechRate}
              onChangeSpeechRate={setSpeechRate}
              onSelectSession={(session) => {
                stopSpeech();
                handleSpeechStateChange(null, null);
                setActiveSession(session);
                liveLogRef.current = session.executionLog ?? [];
                setLiveExecutionLog(session.executionLog ?? []);
                setWorkspaceTab("all");
                setError(null);
                setAssessmentNotice(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onDeleteSession={handleDeleteSession}
              onJumpToSection={(anchorId) => {
                if (workspaceTab !== "all") {
                  setWorkspaceTab("all");
                }
                window.setTimeout(() => {
                  document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth" });
                }, 30);
              }}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white mt-12 no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>Lesewerk · German · English · Malayalam Study Agent</span>
          <span>
            Trilingual study sheets, quizzes, exam papers, DE &amp; EN voice-over, PDFs &amp; PPTX decks
          </span>
        </div>
      </footer>
    </div>
  );
}
