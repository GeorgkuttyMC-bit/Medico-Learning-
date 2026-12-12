import { useState } from "react";
import {
  CheckSquare,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Printer,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import type { ExamPaper } from "../types/study";
import { isSpeechSupported, speakGerman, stopGermanSpeech } from "../utils/speech";

interface ExamPaperSectionProps {
  examPaper: ExamPaper;
  cefrLevel: string;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null) => void;
  onRegenerateAssessments?: () => void;
  isRegenerating?: boolean;
  onDownloadExamPdf?: (includeAnswers: boolean) => void;
  onDownloadExamPptx?: (includeAnswers: boolean) => void;
}

type ExamLanguageView = "bilingual" | "de" | "en";

const QUESTION_TYPE_LABELS: Record<string, { de: string; en: string }> = {
  short_answer: { de: "Kurzantwort", en: "Short Answer" },
  fill_blank: { de: "Lückentext", en: "Fill in the Blank" },
  true_false: { de: "Richtig / Falsch", en: "True / False" },
  written_response: { de: "Schriftlicher Ausdruck", en: "Written Response" },
};

export function ExamPaperSection({
  examPaper,
  cefrLevel,
  speechRate,
  activeSpeechId,
  onSpeechStateChange,
  onRegenerateAssessments,
  isRegenerating = false,
  onDownloadExamPdf,
  onDownloadExamPptx,
}: ExamPaperSectionProps) {
  const [languageView, setLanguageView] = useState<ExamLanguageView>("bilingual");
  const [showAllAnswers, setShowAllAnswers] = useState(false);
  const [revealedQuestions, setRevealedQuestions] = useState<Record<string, boolean>>({});
  const [studentAnswers, setStudentAnswers] = useState<Record<string, string>>({});

  const speechAvailable = isSpeechSupported();

  if (!examPaper || !examPaper.parts || examPaper.parts.length === 0) return null;

  const showDe = languageView === "bilingual" || languageView === "de";
  const showEn = languageView === "bilingual" || languageView === "en";

  const answeredCount = Object.values(studentAnswers).filter((v) => v.trim().length > 0).length;
  const totalQuestions = examPaper.parts.reduce((sum, part) => sum + part.questions.length, 0);

  const toggleQuestionAnswer = (key: string) => {
    setRevealedQuestions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleAllAnswers = () => {
    const next = !showAllAnswers;
    setShowAllAnswers(next);
    if (!next) {
      setRevealedQuestions({});
    }
  };

  const handleToggleSpeech = (id: string, text: string) => {
    if (activeSpeechId === id) {
      stopGermanSpeech();
      onSpeechStateChange(null);
      return;
    }
    speakGerman(
      text,
      speechRate,
      () => onSpeechStateChange(id),
      () => onSpeechStateChange(null)
    );
  };

  return (
    <section id="exam-paper" aria-labelledby="exam-paper-heading" className="scroll-mt-24 pt-6">
      {/* Section Header & Controls */}
      <div className="flex flex-col gap-4 mb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 id="exam-paper-heading" className="text-2xl font-semibold text-[#0F172A]">
              Exam Question Paper
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Structured German &amp; English examination sheet with mark allocations and model
              marking scheme.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handleToggleAllAnswers}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllAnswers ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Hide Marking Scheme
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Show Marking Scheme
                </>
              )}
            </button>

            {onDownloadExamPdf && (
              <button
                type="button"
                onClick={() => onDownloadExamPdf(showAllAnswers)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                Exam PDF
              </button>
            )}

            {onDownloadExamPptx && (
              <button
                type="button"
                onClick={() => onDownloadExamPptx(showAllAnswers)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                Exam PPTX
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print
            </button>

            {onRegenerateAssessments && (
              <button
                type="button"
                disabled={isRegenerating}
                onClick={onRegenerateAssessments}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] bg-white border border-[#BFDBFE] hover:bg-[#EFF6FF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isRegenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Generating...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    New Paper &amp; Quiz
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Language View Switcher + Written Progress */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div
            role="group"
            aria-label="Exam paper language view"
            className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg"
          >
            {(
              [
                { id: "bilingual", label: "Bilingual (DE + EN)" },
                { id: "de", label: "Deutsch Only" },
                { id: "en", label: "English Only" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguageView(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  languageView === opt.id
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#64748B] font-mono tabular-nums">
            <span>
              Responses {answeredCount} / {totalQuestions}
            </span>
            {answeredCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setStudentAnswers({})}
                  className="font-sans font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer"
                >
                  Clear Answers
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Formal Examination Sheet Container */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        {/* Examination Cover / Masthead */}
        <div className="p-6 sm:p-8 border-b border-[#E4E7EC] space-y-5 bg-[#FAFBFD]">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono tabular-nums">
              <span className="font-medium text-[#1D4ED8]">CEFR {cefrLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{examPaper.durationMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span>{examPaper.totalMarks} Marks</span>
              <span aria-hidden="true">·</span>
              <span>{examPaper.parts.length} Sections</span>
            </div>
            <span className="text-xs text-[#64748B]">Prüfungsbogen · Examination Paper</span>
          </div>

          <div className="space-y-4">
            {showDe && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#1D4ED8]">
                  Deutsch
                </p>
                <h3
                  lang="de"
                  className="font-editorial text-xl sm:text-2xl font-semibold text-[#0F172A] leading-snug"
                >
                  {examPaper.examTitleDe}
                </h3>
                <p lang="de" className="text-sm text-[#334155] leading-relaxed">
                  {examPaper.instructionsDe}
                </p>
              </div>
            )}

            {showDe && showEn && <div className="border-t border-[#E4E7EC]" />}

            {showEn && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#64748B]">
                  English
                </p>
                <h3
                  lang="en"
                  className="text-lg sm:text-xl font-semibold text-[#1E293B] leading-snug"
                >
                  {examPaper.examTitleEn}
                </h3>
                <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                  {examPaper.instructionsEn}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Examination Parts */}
        <div className="divide-y divide-[#E4E7EC]">
          {examPaper.parts.map((part, pIdx) => (
            <div key={`exam-part-${pIdx}`} className="p-6 sm:p-8 space-y-6">
              {/* Part Header (Explicit DE + EN sections) */}
              <div className="space-y-3 pb-4 border-b border-[#F1F5F9]">
                <div className="flex items-center justify-between gap-4 text-xs font-mono tabular-nums">
                  <span className="font-medium text-[#1D4ED8]">
                    Teil {pIdx + 1} · Part {pIdx + 1}
                  </span>
                  <span className="text-[#475569] font-medium">{part.marks} Marks</span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {showDe && (
                    <div className="space-y-1">
                      <h4 lang="de" className="text-base font-semibold text-[#0F172A]">
                        {part.partTitleDe}
                      </h4>
                      <p lang="de" className="text-sm text-[#334155] leading-relaxed">
                        {part.instructionsDe}
                      </p>
                    </div>
                  )}

                  {showDe && showEn && <div className="border-t border-[#F1F5F9]" />}

                  {showEn && (
                    <div className="space-y-1">
                      <h4 lang="en" className="text-sm font-semibold text-[#334155]">
                        {part.partTitleEn}
                      </h4>
                      <p lang="en" className="text-sm text-[#64748B] leading-relaxed">
                        {part.instructionsEn}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Part Questions */}
              <ol className="space-y-6">
                {part.questions.map((question, qIdx) => {
                  const qKey = `${pIdx}-${qIdx}`;
                  const isAnswerVisible = showAllAnswers || Boolean(revealedQuestions[qKey]);
                  const typeLabel = QUESTION_TYPE_LABELS[question.questionType] ?? {
                    de: "Aufgabe",
                    en: "Question",
                  };
                  const speechId = `exam-q-${qKey}`;
                  const isWrittenResponse = question.questionType === "written_response";

                  return (
                    <li
                      key={qKey}
                      className="rounded-lg border border-[#E4E7EC] bg-[#FAFBFD]/60 p-5 space-y-4"
                    >
                      {/* Question Meta Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                          <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                            Q{pIdx + 1}.{qIdx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {showDe && showEn
                              ? `${typeLabel.de} / ${typeLabel.en}`
                              : showDe
                              ? typeLabel.de
                              : typeLabel.en}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#1D4ED8] font-medium">
                            {question.marks} {question.marks === 1 ? "mark" : "marks"}
                          </span>
                        </div>

                        {speechAvailable && showDe && (
                          <button
                            type="button"
                            onClick={() => handleToggleSpeech(speechId, question.promptDe)}
                            aria-label={`Listen to German exam question ${pIdx + 1}.${qIdx + 1}`}
                            className={`p-1.5 rounded-md border transition-colors shrink-0 cursor-pointer no-print ${
                              activeSpeechId === speechId
                                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                                : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                            }`}
                          >
                            {activeSpeechId === speechId ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Stacked German & English Prompt */}
                      <div className="space-y-3">
                        {showDe && (
                          <div className="space-y-1">
                            {showEn && (
                              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#1D4ED8]">
                                Deutsch
                              </span>
                            )}
                            <p
                              lang="de"
                              className="text-[15px] font-medium text-[#0F172A] leading-relaxed"
                            >
                              {question.promptDe}
                            </p>
                          </div>
                        )}

                        {showDe && showEn && <div className="border-t border-[#E4E7EC]/80" />}

                        {showEn && (
                          <div className="space-y-1">
                            {showDe && (
                              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#64748B]">
                                English
                              </span>
                            )}
                            <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                              {question.promptEn}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Practice Answer Area */}
                      <div className="pt-1">
                        <label htmlFor={`exam-answer-${qKey}`} className="sr-only">
                          Your answer for question {pIdx + 1}.{qIdx + 1}
                        </label>
                        <textarea
                          id={`exam-answer-${qKey}`}
                          rows={isWrittenResponse ? 4 : 2}
                          value={studentAnswers[qKey] ?? ""}
                          onChange={(e) =>
                            setStudentAnswers((prev) => ({
                              ...prev,
                              [qKey]: e.target.value,
                            }))
                          }
                          placeholder={
                            showDe
                              ? "Schreiben Sie hier Ihre Antwort... / Write your answer here..."
                              : "Write your answer here..."
                          }
                          className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors resize-y"
                        />
                      </div>

                      {/* Per-Question Marking Scheme Reveal */}
                      <div className="flex items-center justify-between gap-3 pt-1 no-print">
                        <button
                          type="button"
                          onClick={() => toggleQuestionAnswer(qKey)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer"
                        >
                          <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          {isAnswerVisible ? "Hide Model Answer" : "Check Model Answer (DE + EN)"}
                        </button>
                      </div>

                      {isAnswerVisible && (
                        <div className="pt-3 border-t border-[#E4E7EC] space-y-2.5 bg-white rounded-lg p-4 border">
                          {showDe && (
                            <div className="space-y-1">
                              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#059669]">
                                Musterlösung (Deutsch)
                              </span>
                              <p
                                lang="de"
                                className="text-sm font-medium text-[#0F172A] leading-relaxed"
                              >
                                {question.modelAnswerDe}
                              </p>
                            </div>
                          )}

                          {showDe && showEn && <div className="border-t border-[#F1F5F9]" />}

                          {showEn && (
                            <div className="space-y-1">
                              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#475569]">
                                Model Answer (English)
                              </span>
                              <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                                {question.modelAnswerEn}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
