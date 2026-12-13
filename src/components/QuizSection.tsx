import { useState } from "react";
import { Check, Headphones, Loader2, RefreshCw, RotateCcw, Square, Volume2, X } from "lucide-react";
import type { StudyQuizQuestion, VoiceOverMode } from "../types/study";
import {
  isSpeechSupported,
  speakGerman,
  speakSequence,
  stopSpeech,
  type VoiceOverSegment,
} from "../utils/speech";

interface QuizSectionProps {
  quizList: StudyQuizQuestion[];
  globalShowEnglish: boolean;
  globalShowMalayalam: boolean;
  voiceOverEnabled: boolean;
  voiceOverMode: VoiceOverMode;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null, label?: string | null) => void;
  onRegenerateAssessments?: () => void;
  isRegenerating?: boolean;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function QuizSection({
  quizList,
  globalShowEnglish,
  globalShowMalayalam,
  voiceOverEnabled,
  voiceOverMode,
  speechRate,
  activeSpeechId,
  onSpeechStateChange,
  onRegenerateAssessments,
  isRegenerating = false,
}: QuizSectionProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const speechAvailable = isSpeechSupported();

  if (!quizList || quizList.length === 0) return null;

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = quizList.reduce((sum, question, idx) => {
    const chosen = selectedAnswers[idx];
    if (chosen === undefined) return sum;
    return chosen === question.correctIndex ? sum + 1 : sum;
  }, 0);

  const allAnswered = answeredCount === quizList.length;
  const accuracyPercent = allAnswered
    ? Math.round((correctCount / quizList.length) * 100)
    : null;

  const handleSelectOption = (questionIndex: number, optionIndex: number) => {
    if (selectedAnswers[questionIndex] !== undefined) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionIndex]: optionIndex,
    }));
  };

  const handleResetQuiz = () => {
    setSelectedAnswers({});
  };

  const handleToggleSpeech = (id: string, text: string, label: string) => {
    if (activeSpeechId === id) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }
    speakGerman(
      text,
      speechRate,
      () => onSpeechStateChange(id, label),
      () => onSpeechStateChange(null, null)
    );
  };

  const handleToggleQuizVoiceOver = (
    item: StudyQuizQuestion,
    qIdx: number,
    includeExplanation: boolean
  ) => {
    const voId = `quiz-vo-${qIdx}`;
    if (activeSpeechId === voId) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }

    const segments: VoiceOverSegment[] = [];
    if (voiceOverMode === "bilingual" || voiceOverMode === "de") {
      segments.push({
        lang: "de",
        text: item.questionDe,
        label: `Quiz ${qIdx + 1} · Deutsch`,
        pauseAfterMs: 360,
      });
    }
    if (voiceOverMode === "bilingual" || voiceOverMode === "en") {
      segments.push({
        lang: "en",
        text: item.questionEn,
        label: `Quiz ${qIdx + 1} · English`,
        pauseAfterMs: 420,
      });
    }
    if (includeExplanation) {
      if (voiceOverMode === "bilingual" || voiceOverMode === "de") {
        segments.push({
          lang: "de",
          text: `Erklärung: ${item.explanationDe}`,
          label: `Quiz ${qIdx + 1} · Erklärung (DE)`,
          pauseAfterMs: 380,
        });
      }
      if (voiceOverMode === "bilingual" || voiceOverMode === "en") {
        segments.push({
          lang: "en",
          text: `Explanation: ${item.explanationEn}`,
          label: `Quiz ${qIdx + 1} · Explanation (EN)`,
        });
      }
    }

    speakSequence(segments, speechRate, {
      onStart: () => onSpeechStateChange(voId, segments[0]?.label ?? `Quiz ${qIdx + 1}`),
      onSegmentChange: (seg) => onSpeechStateChange(voId, seg.label),
      onEnd: () => onSpeechStateChange(null, null),
    });
  };

  return (
    <section id="content-quiz" aria-labelledby="quiz-heading" className="scroll-mt-24 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <h2 id="quiz-heading" className="text-2xl font-semibold text-[#0F172A]">
            Content Quiz
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Test your recall of key concepts, vocabulary, and grammar from this material.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs shrink-0 no-print">
          <span className="text-[#475569] font-mono tabular-nums">
            Score {correctCount} / {quizList.length}
            {answeredCount > 0 && ` · Answered ${answeredCount}/${quizList.length}`}
          </span>

          {answeredCount > 0 && (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">
                ·
              </span>
              <button
                type="button"
                onClick={handleResetQuiz}
                className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Retake Quiz
              </button>
            </>
          )}

          {onRegenerateAssessments && (
            <button
              type="button"
              disabled={isRegenerating}
              onClick={onRegenerateAssessments}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] bg-white border border-[#BFDBFE] hover:bg-[#EFF6FF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Generating...
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  New Quiz
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Completion Summary Strip */}
      {allAnswered && accuracyPercent !== null && (
        <div
          role="status"
          className="mb-5 bg-white border border-[#E4E7EC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#1D4ED8] font-mono tabular-nums">
              Quiz Complete · {correctCount} of {quizList.length} Correct ({accuracyPercent}%)
            </p>
            <p className="text-sm text-[#334155]">
              {accuracyPercent >= 80
                ? "Strong comprehension of this German material."
                : accuracyPercent >= 50
                ? "Good progress. Review the explanations below and try once more."
                : "Re-read the bilingual study cards above, then retake the quiz to reinforce key terms."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetQuiz}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer no-print"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Retake Quiz
          </button>
        </div>
      )}

      <div className="space-y-5">
        {quizList.map((item, qIdx) => {
          const chosenIndex = selectedAnswers[qIdx];
          const isAnswered = chosenIndex !== undefined;
          const isCorrectChoice = isAnswered && chosenIndex === item.correctIndex;
          const speechId = `quiz-q-${qIdx}`;

          return (
            <article
              key={`quiz-${qIdx}`}
              className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5"
            >
              {/* Question Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-mono font-medium tabular-nums text-[#1D4ED8]">
                      Quiz {String(qIdx + 1).padStart(2, "0")}
                    </span>
                    {isAnswered && (
                      <>
                        <span aria-hidden="true">·</span>
                        {isCorrectChoice ? (
                          <span className="inline-flex items-center gap-1 text-[#059669] font-medium">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            Incorrect
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <p lang="de" className="text-base font-semibold text-[#0F172A] leading-relaxed">
                    {item.questionDe}
                  </p>

                  {globalShowEnglish && (
                    <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                      {item.questionEn}
                    </p>
                  )}

                  {globalShowMalayalam && item.questionMl && (
                    <p lang="ml" className="font-malayalam text-sm text-[#475569]">
                      {item.questionMl}
                    </p>
                  )}
                </div>

                {speechAvailable && (
                  <div className="flex items-center gap-1.5 shrink-0 no-print">
                    {voiceOverEnabled && (
                      <button
                        type="button"
                        onClick={() => handleToggleQuizVoiceOver(item, qIdx, isAnswered)}
                        aria-label={`Play voice-over for quiz question ${qIdx + 1}`}
                        className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          activeSpeechId === `quiz-vo-${qIdx}`
                            ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                            : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]"
                        }`}
                      >
                        {activeSpeechId === `quiz-vo-${qIdx}` ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Headphones className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSpeech(speechId, item.questionDe, `Quiz ${qIdx + 1} · Deutsch`)
                      }
                      aria-label={`Listen to German quiz question ${qIdx + 1}`}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        activeSpeechId === speechId
                          ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                          : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                      }`}
                    >
                      {activeSpeechId === speechId ? (
                        <Square className="w-4 h-4 fill-current" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Multiple-Choice Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {item.options.slice(0, 4).map((opt, optIdx) => {
                  const isSelected = chosenIndex === optIdx;
                  const isRightAnswer = optIdx === item.correctIndex;

                  let stateClasses =
                    "bg-[#F8FAFC] border-[#E4E7EC] hover:border-[#94A3B8] hover:bg-[#F1F5F9]/70 text-[#0F172A]";
                  let statusLabel: string | null = null;

                  if (isAnswered) {
                    if (isRightAnswer) {
                      stateClasses = "bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]";
                      statusLabel = "Correct answer";
                    } else if (isSelected) {
                      stateClasses = "bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]";
                      statusLabel = "Your answer";
                    } else {
                      stateClasses = "bg-white border-[#F1F5F9] text-[#94A3B8]";
                    }
                  }

                  return (
                    <button
                      key={`quiz-${qIdx}-opt-${optIdx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(qIdx, optIdx)}
                      className={`text-left p-4 min-h-[56px] rounded-lg border transition-all duration-150 flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${stateClasses} ${
                        isAnswered ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <span className="font-mono text-xs font-medium pt-0.5 shrink-0 tabular-nums opacity-80">
                        {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                      </span>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <span lang="de" className="block text-sm font-medium leading-snug">
                          {opt.textDe}
                        </span>
                        {(globalShowEnglish || isAnswered) && (
                          <span lang="en" className="block text-xs opacity-80 leading-snug">
                            {opt.textEn}
                          </span>
                        )}
                        {(globalShowMalayalam || isAnswered) && opt.textMl && (
                          <span
                            lang="ml"
                            className="block font-malayalam text-xs opacity-80 leading-snug"
                          >
                            {opt.textMl}
                          </span>
                        )}
                        {statusLabel && (
                          <span className="inline-flex items-center gap-1 pt-1 text-[11px] font-medium">
                            {isRightAnswer ? (
                              <Check className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <X className="w-3 h-3" aria-hidden="true" />
                            )}
                            {statusLabel}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Explanation Reveal After Answering */}
              {isAnswered && (
                <div className="pt-4 border-t border-[#E4E7EC] space-y-2">
                  <p className="text-xs font-medium text-[#64748B]">
                    Erklärung · Explanation{globalShowMalayalam && item.explanationMl ? " · വിശദീകരണം" : ""}
                  </p>
                  <p lang="de" className="text-sm font-medium text-[#0F172A] leading-relaxed">
                    {item.explanationDe}
                  </p>
                  <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                    {item.explanationEn}
                  </p>
                  {globalShowMalayalam && item.explanationMl && (
                    <p lang="ml" className="font-malayalam text-sm text-[#475569]">
                      {item.explanationMl}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
