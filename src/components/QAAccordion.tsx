import { useState } from "react";
import { Check, ChevronDown, Headphones, Square, Volume2 } from "lucide-react";
import type { StudyQA, VoiceOverMode } from "../types/study";
import {
  buildQaVoiceOverSegments,
  isSpeechSupported,
  speakEnglish,
  speakGerman,
  speakSequence,
  stopSpeech,
} from "../utils/speech";

interface QAAccordionProps {
  qaList: StudyQA[];
  globalShowEnglish: boolean;
  globalShowMalayalam: boolean;
  voiceOverEnabled: boolean;
  voiceOverMode: VoiceOverMode;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null, label?: string | null) => void;
}

export function QAAccordion({
  qaList,
  globalShowEnglish,
  globalShowMalayalam,
  voiceOverEnabled,
  voiceOverMode,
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

  const handleToggleSpeech = (
    id: string,
    text: string,
    lang: "de" | "en",
    label: string
  ) => {
    if (activeSpeechId === id) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }
    const speakFn = lang === "de" ? speakGerman : speakEnglish;
    speakFn(
      text,
      speechRate,
      () => onSpeechStateChange(id, label),
      () => onSpeechStateChange(null, null)
    );
  };

  const handlePlayQaVoiceOver = (qa: StudyQA, idx: number) => {
    const voId = `qa-vo-${idx}`;
    if (activeSpeechId === voId) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }

    // Open the answer automatically so the learner can follow along
    setOpenIndices((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });

    const segments = buildQaVoiceOverSegments(qa, idx, voiceOverMode);
    if (segments.length === 0) return;

    speakSequence(segments, speechRate, {
      onStart: () => onSpeechStateChange(voId, segments[0]?.label ?? `Q${idx + 1}`),
      onSegmentChange: (seg) => onSpeechStateChange(voId, seg.label),
      onEnd: () => onSpeechStateChange(null, null),
    });
  };

  if (!qaList || qaList.length === 0) return null;

  const allOpen = openIndices.size === qaList.length;
  const voiceOverTag =
    voiceOverMode === "bilingual" ? "DE + EN" : voiceOverMode === "de" ? "DE" : "EN";

  return (
    <section id="practice-qa" aria-labelledby="qa-heading" className="scroll-mt-24 pt-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
        <div>
          <h2 id="qa-heading" className="text-2xl font-semibold text-[#0F172A]">
            Comprehension Practice
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Read or listen to each question in German &amp; English, then reveal the trilingual
            answer (DE · EN · ML).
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
          const voId = `qa-vo-${idx}`;
          const qDeSpeechId = `qa-q-de-${idx}`;
          const aDeSpeechId = `qa-a-de-${idx}`;
          const aEnSpeechId = `qa-a-en-${idx}`;
          const isPlayingQaVo = activeSpeechId === voId;

          return (
            <div
              key={`qa-${idx}`}
              className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 transition-colors"
            >
              {/* Question Header */}
              <div className="flex items-start justify-between gap-3">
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

                  {globalShowMalayalam && qa.questionMl && (
                    <p lang="ml" className="font-malayalam text-sm text-[#475569]">
                      {qa.questionMl}
                    </p>
                  )}
                </div>

                {speechAvailable && (
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleSpeech(qDeSpeechId, qa.questionDe, "de", `Q${idx + 1} · Deutsch`)
                    }
                    aria-label={`Listen to German question ${idx + 1}`}
                    className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer no-print ${
                      activeSpeechId === qDeSpeechId
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                        : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                    }`}
                  >
                    {activeSpeechId === qDeSpeechId ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>

              {/* Action Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 no-print">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleOpen(idx)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                      isOpen
                        ? "bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1]"
                        : "bg-white text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#EFF6FF]"
                    }`}
                  >
                    <span>
                      {isOpen
                        ? "Hide Answer"
                        : globalShowMalayalam && qa.answerMl
                        ? "Show Answer (DE · EN · ML)"
                        : "Show Answer (DE + EN)"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {speechAvailable && voiceOverEnabled && (
                    <button
                      type="button"
                      onClick={() => handlePlayQaVoiceOver(qa, idx)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isPlayingQaVo
                          ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                          : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]"
                      }`}
                    >
                      {isPlayingQaVo ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>Stop Q&amp;A Audio</span>
                        </>
                      ) : (
                        <>
                          <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Voice-Over Q&amp;A ({voiceOverTag})</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {isOpen && (
                  <button
                    type="button"
                    onClick={() => toggleReviewed(idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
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
                  {/* German Answer */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs font-medium text-[#64748B]">Antwort (Deutsch)</p>
                      <p
                        lang="de"
                        className="text-[15.5px] font-medium text-[#0F172A] leading-relaxed"
                      >
                        {qa.answerDe}
                      </p>
                    </div>

                    {speechAvailable && (
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSpeech(
                            aDeSpeechId,
                            qa.answerDe,
                            "de",
                            `Q${idx + 1} · Antwort (DE)`
                          )
                        }
                        aria-label={`Listen to German answer ${idx + 1}`}
                        className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer no-print ${
                          activeSpeechId === aDeSpeechId
                            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                            : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                        }`}
                      >
                        {activeSpeechId === aDeSpeechId ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <hr className="border-0 border-t border-[#F1F5F9]" />

                  {/* English Answer */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs font-medium text-[#64748B]">Answer (English)</p>
                      <p lang="en" className="text-[14.5px] text-[#475569] leading-relaxed">
                        {qa.answerEn}
                      </p>
                    </div>

                    {speechAvailable && voiceOverEnabled && (
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSpeech(
                            aEnSpeechId,
                            qa.answerEn,
                            "en",
                            `Q${idx + 1} · Answer (EN)`
                          )
                        }
                        aria-label={`Listen to English answer ${idx + 1}`}
                        className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer no-print ${
                          activeSpeechId === aEnSpeechId
                            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                            : "bg-white text-[#64748B] border-[#E4E7EC] hover:text-[#0F172A]"
                        }`}
                      >
                        {activeSpeechId === aEnSpeechId ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Malayalam Answer */}
                  {globalShowMalayalam && qa.answerMl && (
                    <>
                      <hr className="border-0 border-t border-[#F1F5F9]" />
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[#64748B]">ഉത്തരം · Answer (Malayalam)</p>
                        <p lang="ml" className="font-malayalam text-[14.5px] text-[#475569]">
                          {qa.answerMl}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
