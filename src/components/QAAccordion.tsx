import { useState } from "react";
import { Check, ChevronDown, Volume2, Square } from "lucide-react";
import type { StudyQA } from "../types/study";
import { isSpeechSupported, speakGerman, stopGermanSpeech } from "../utils/speech";

interface QAAccordionProps {
  qaList: StudyQA[];
  globalShowEnglish: boolean;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null) => void;
}

export function QAAccordion({
  qaList,
  globalShowEnglish,
  speechRate,
  activeSpeechId,
  onSpeechStateChange,
}: QAAccordionProps) {
  const [openIndices, setOpenIndices] = useState<Set<number>>(() => new Set());
  const [reviewedIndices, setReviewedIndices] = useState<Set<number>>(() => new Set());

  const speechAvailable = isSpeechSupported();

  const toggleOpen = (idx: number) => {
    setOpenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const toggleReviewed = (idx: number) => {
    setReviewedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const revealAll = () => {
    setOpenIndices(new Set(qaList.map((_, i) => i)));
  };

  const hideAll = () => {
    setOpenIndices(new Set());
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

  if (!qaList || qaList.length === 0) return null;

  const allOpen = openIndices.size === qaList.length;

  return (
    <section id="practice-qa" aria-labelledby="qa-heading" className="scroll-mt-24 pt-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <h2 id="qa-heading" className="text-2xl font-semibold text-[#0F172A]">
            Comprehension Practice
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Read each German question and formulate your own answer before revealing the bilingual
            solution.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0 no-print">
          <span className="text-[#475569] font-mono tabular-nums">
            Reviewed {reviewedIndices.size} / {qaList.length}
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">
            ·
          </span>
          <button
            type="button"
            onClick={allOpen ? hideAll : revealAll}
            className="font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap cursor-pointer"
          >
            {allOpen ? "Hide All Answers" : "Reveal All Answers"}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {qaList.map((qa, idx) => {
          const isOpen = openIndices.has(idx);
          const isReviewed = reviewedIndices.has(idx);
          const qSpeechId = `qa-q-${idx}`;
          const aSpeechId = `qa-a-${idx}`;

          return (
            <div
              key={`qa-${idx}`}
              className="bg-white border border-[#E4E7EC] rounded-xl p-6 transition-colors"
            >
              {/* Question Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-mono font-medium tabular-nums text-[#1D4ED8]">
                      Q{idx + 1}
                    </span>
                    {isReviewed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#059669] font-medium">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Reviewed
                        </span>
                      </>
                    )}
                  </div>

                  <p lang="de" className="text-base font-semibold text-[#0F172A] leading-relaxed">
                    {qa.questionDe}
                  </p>

                  {globalShowEnglish && (
                    <p lang="en" className="text-sm text-[#475569] leading-relaxed">
                      {qa.questionEn}
                    </p>
                  )}
                </div>

                {speechAvailable && (
                  <button
                    type="button"
                    onClick={() => handleToggleSpeech(qSpeechId, qa.questionDe)}
                    aria-label={`Listen to German question ${idx + 1}`}
                    className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer no-print ${
                      activeSpeechId === qSpeechId
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                        : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                    }`}
                  >
                    {activeSpeechId === qSpeechId ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>

              {/* Action Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 no-print">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleOpen(idx)}
                  className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                    isOpen
                      ? "bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1]"
                      : "bg-white text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#EFF6FF]"
                  }`}
                >
                  <span>{isOpen ? "Hide Answer" : "Show Answer (DE + EN)"}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <button
                    type="button"
                    onClick={() => toggleReviewed(idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                      isReviewed
                        ? "text-[#059669] bg-[#ECFDF5] hover:bg-[#D1FAE5]"
                        : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {isReviewed ? "Marked Reviewed" : "Mark as Reviewed"}
                  </button>
                )}
              </div>

              {/* Answer Reveal Block */}
              {isOpen && (
                <div className="mt-5 pt-5 border-t border-[#E4E7EC] space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[#64748B]">Antwort (Deutsch)</p>
                      <p lang="de" className="text-[15.5px] font-medium text-[#0F172A] leading-relaxed">
                        {qa.answerDe}
                      </p>
                    </div>

                    {speechAvailable && (
                      <button
                        type="button"
                        onClick={() => handleToggleSpeech(aSpeechId, qa.answerDe)}
                        aria-label={`Listen to German answer ${idx + 1}`}
                        className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer no-print ${
                          activeSpeechId === aSpeechId
                            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                            : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                        }`}
                      >
                        {activeSpeechId === aSpeechId ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <hr className="border-0 border-t border-[#F1F5F9]" />

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">Answer (English)</p>
                    <p lang="en" className="text-[14.5px] text-[#475569] leading-relaxed">
                      {qa.answerEn}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
