import { useEffect, useState } from "react";
import { Eye, EyeOff, Volume2, Square } from "lucide-react";
import type { StudySection } from "../types/study";
import { isSpeechSupported, speakGerman, stopGermanSpeech } from "../utils/speech";

interface BilingualSectionCardProps {
  section: StudySection;
  index: number;
  globalShowEnglish: boolean;
  showExplanations: boolean;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null) => void;
}

export function BilingualSectionCard({
  section,
  index,
  globalShowEnglish,
  showExplanations,
  speechRate,
  activeSpeechId,
  onSpeechStateChange,
}: BilingualSectionCardProps) {
  const [localRevealEnglish, setLocalRevealEnglish] = useState(false);

  // Sync local override whenever the global toggle changes
  useEffect(() => {
    setLocalRevealEnglish(false);
  }, [globalShowEnglish]);

  const showEnglish = globalShowEnglish || localRevealEnglish;
  const sectionSpeechId = `section-${index}`;
  const isSpeakingSection = activeSpeechId === sectionSpeechId;
  const speechAvailable = isSpeechSupported();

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
    <article
      id={`study-section-${index + 1}`}
      className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8 scroll-mt-24"
    >
      {/* Top Meta & Controls Row */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <span className="font-mono font-medium tabular-nums text-[#1D4ED8]">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#334155]">Deutsch</span>
        </div>

        <div className="flex items-center gap-2 no-print">
          {speechAvailable && (
            <button
              type="button"
              onClick={() => handleToggleSpeech(sectionSpeechId, section.germanText)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                isSpeakingSection
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                  : "bg-white text-[#475569] border-[#E4E7EC] hover:text-[#0F172A] hover:border-[#CBD5E1]"
              }`}
            >
              {isSpeakingSection ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  Stop Audio
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Listen DE
                </>
              )}
            </button>
          )}

          {!globalShowEnglish && (
            <button
              type="button"
              onClick={() => setLocalRevealEnglish((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              {localRevealEnglish ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Hide English
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Reveal English
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* GERMAN TOP BLOCK */}
      <div className="space-y-4">
        <p
          lang="de"
          className="text-[1.075rem] sm:text-[1.15rem] font-semibold text-[#0F172A] leading-[1.65]"
        >
          {section.germanText}
        </p>

        {showExplanations && section.germanExplanation && (
          <div className="pt-1">
            <p className="text-xs font-medium text-[#64748B] mb-1">
              Erklärung auf Deutsch
            </p>
            <p lang="de" className="text-[15px] text-[#334155] leading-relaxed">
              {section.germanExplanation}
            </p>
          </div>
        )}
      </div>

      {/* SUBTLE HAIRLINE DIVIDER */}
      <hr className="my-6 border-0 border-t border-[#E4E7EC]" />

      {/* ENGLISH BOTTOM BLOCK */}
      {showEnglish ? (
        <div className="space-y-4">
          <div>
            <p className="text-xs font-medium text-[#64748B] mb-1">
              English Translation
            </p>
            <p lang="en" className="text-[15.5px] font-medium text-[#1E293B] leading-relaxed">
              {section.englishTranslation}
            </p>
          </div>

          {showExplanations && section.englishExplanation && (
            <div className="pt-1">
              <p className="text-xs font-medium text-[#64748B] mb-1">
                Explanation in English
              </p>
              <p lang="en" className="text-[14.5px] text-[#475569] leading-relaxed">
                {section.englishExplanation}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4 py-1 text-sm text-[#64748B]">
          <span>English translation hidden for German reading practice.</span>
          <button
            type="button"
            onClick={() => setLocalRevealEnglish(true)}
            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reveal for this card
          </button>
        </div>
      )}

      {/* KEY VOCABULARY (Unboxed typographic rows) */}
      {section.keyVocabulary && section.keyVocabulary.length > 0 && (
        <div className="mt-6 pt-5 border-t border-[#F1F5F9]">
          <p className="text-xs font-medium text-[#64748B] mb-3">
            Key Vocabulary
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
            {section.keyVocabulary.map((vocab, vIdx) => {
              const vocabId = `vocab-${index}-${vIdx}`;
              const isSpeakingVocab = activeSpeechId === vocabId;
              return (
                <div key={`${vocab.termDe}-${vIdx}`} className="flex items-baseline justify-between gap-3 py-1">
                  <div className="min-w-0">
                    <dt lang="de" className="inline text-sm font-semibold text-[#0F172A]">
                      {vocab.termDe}
                    </dt>
                    <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">
                      —
                    </span>
                    <dd className="inline text-sm text-[#334155]">
                      {showEnglish ? vocab.termEn : "•••••"}
                    </dd>
                    {vocab.note && (
                      <span className="block text-xs text-[#64748B] mt-0.5">
                        {vocab.note}
                      </span>
                    )}
                  </div>
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={() => handleToggleSpeech(vocabId, vocab.termDe)}
                      aria-label={`Pronounce ${vocab.termDe}`}
                      className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer no-print ${
                        isSpeakingVocab
                          ? "text-[#1D4ED8] bg-[#EFF6FF]"
                          : "text-[#94A3B8] hover:text-[#0F172A]"
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </article>
  );
}
