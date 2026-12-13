import { useEffect, useState } from "react";
import { Eye, EyeOff, Headphones, Square, Volume2 } from "lucide-react";
import type { StudySection, VoiceOverMode } from "../types/study";
import {
  buildSectionVoiceOverSegments,
  isSpeechSupported,
  speakEnglish,
  speakGerman,
  speakSequence,
  stopSpeech,
} from "../utils/speech";

interface BilingualSectionCardProps {
  section: StudySection;
  index: number;
  globalShowEnglish: boolean;
  globalShowMalayalam: boolean;
  showExplanations: boolean;
  voiceOverEnabled: boolean;
  voiceOverMode: VoiceOverMode;
  speechRate: number;
  activeSpeechId: string | null;
  onSpeechStateChange: (id: string | null, label?: string | null) => void;
}

export function BilingualSectionCard({
  section,
  index,
  globalShowEnglish,
  globalShowMalayalam,
  showExplanations,
  voiceOverEnabled,
  voiceOverMode,
  speechRate,
  activeSpeechId,
  onSpeechStateChange,
}: BilingualSectionCardProps) {
  const [localRevealTranslations, setLocalRevealTranslations] = useState(false);

  // Sync local override whenever the global toggle changes
  useEffect(() => {
    setLocalRevealTranslations(false);
  }, [globalShowEnglish, globalShowMalayalam]);

  const showEnglish = globalShowEnglish || localRevealTranslations;
  const showMalayalam =
    (globalShowMalayalam || localRevealTranslations) &&
    Boolean(section.malayalamTranslation || section.malayalamExplanation);

  const cardNum = String(index + 1).padStart(2, "0");
  const voiceOverCardId = `section-vo-${index}`;
  const deSpeechId = `section-de-${index}`;
  const enSpeechId = `section-en-${index}`;

  const isVoiceOverActive = activeSpeechId === voiceOverCardId;
  const isSpeakingDe = activeSpeechId === deSpeechId;
  const isSpeakingEn = activeSpeechId === enSpeechId;
  const speechAvailable = isSpeechSupported();

  const handleToggleSingleSpeech = (id: string, text: string, lang: "de" | "en", label: string) => {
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

  const handleToggleCardVoiceOver = () => {
    if (isVoiceOverActive) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }
    const segments = buildSectionVoiceOverSegments(section, index, voiceOverMode);
    if (segments.length === 0) return;

    speakSequence(segments, speechRate, {
      onStart: () => onSpeechStateChange(voiceOverCardId, segments[0]?.label ?? `Card ${cardNum}`),
      onSegmentChange: (seg) => onSpeechStateChange(voiceOverCardId, seg.label),
      onEnd: () => onSpeechStateChange(null, null),
    });
  };

  const voiceOverModeTag =
    voiceOverMode === "bilingual" ? "DE + EN" : voiceOverMode === "de" ? "DE" : "EN";

  return (
    <article
      id={`study-section-${index + 1}`}
      className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-8 scroll-mt-24"
    >
      {/* Top Meta & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <span className="font-mono font-medium tabular-nums text-[#1D4ED8]">{cardNum}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#334155]">Deutsch</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {speechAvailable && voiceOverEnabled && (
            <button
              type="button"
              onClick={handleToggleCardVoiceOver}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                isVoiceOverActive
                  ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                  : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]"
              }`}
            >
              {isVoiceOverActive ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop Voice-Over</span>
                </>
              ) : (
                <>
                  <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Explain Aloud ({voiceOverModeTag})</span>
                </>
              )}
            </button>
          )}

          {speechAvailable && (
            <button
              type="button"
              onClick={() =>
                handleToggleSingleSpeech(deSpeechId, section.germanText, "de", `Card ${cardNum} · Deutsch`)
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                isSpeakingDe
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                  : "bg-white text-[#475569] border-[#E4E7EC] hover:text-[#0F172A] hover:border-[#CBD5E1]"
              }`}
            >
              {isSpeakingDe ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop DE</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Listen DE</span>
                </>
              )}
            </button>
          )}

          {!globalShowEnglish && (
            <button
              type="button"
              onClick={() => setLocalRevealTranslations((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              {localRevealTranslations ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hide Translations</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reveal EN &amp; ML</span>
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
            <p className="text-xs font-medium text-[#64748B] mb-1">Erklärung auf Deutsch</p>
            <p lang="de" className="text-[15px] text-[#334155] leading-relaxed">
              {section.germanExplanation}
            </p>
          </div>
        )}
      </div>

      {/* SUBTLE HAIRLINE DIVIDER */}
      <hr className="my-6 border-0 border-t border-[#E4E7EC]" />

      {/* ENGLISH MIDDLE BLOCK */}
      {showEnglish ? (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#64748B] mb-1">English Translation</p>
              <p lang="en" className="text-[15.5px] font-medium text-[#1E293B] leading-relaxed">
                {section.englishTranslation}
              </p>
            </div>

            {speechAvailable && voiceOverEnabled && (
              <button
                type="button"
                onClick={() =>
                  handleToggleSingleSpeech(
                    enSpeechId,
                    [section.englishTranslation, showExplanations ? section.englishExplanation : ""]
                      .filter(Boolean)
                      .join(". "),
                    "en",
                    `Card ${cardNum} · English`
                  )
                }
                aria-label={`Listen to English explanation for section ${index + 1}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer no-print ${
                  isSpeakingEn
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                    : "bg-white text-[#475569] border-[#E4E7EC] hover:text-[#0F172A]"
                }`}
              >
                {isSpeakingEn ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Stop EN</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Listen EN</span>
                  </>
                )}
              </button>
            )}
          </div>

          {showExplanations && section.englishExplanation && (
            <div className="pt-1">
              <p className="text-xs font-medium text-[#64748B] mb-1">Explanation in English</p>
              <p lang="en" className="text-[14.5px] text-[#475569] leading-relaxed">
                {section.englishExplanation}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4 py-1 text-sm text-[#64748B]">
          <span>Translations hidden for German reading practice.</span>
          <button
            type="button"
            onClick={() => setLocalRevealTranslations(true)}
            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reveal for this card
          </button>
        </div>
      )}

      {/* MALAYALAM BOTTOM BLOCK */}
      {showMalayalam && (
        <>
          <hr className="my-6 border-0 border-t border-[#F1F5F9]" />
          <div className="space-y-4">
            {section.malayalamTranslation && (
              <div>
                <p className="text-xs font-medium text-[#64748B] mb-1">
                  മലയാളം · Malayalam Translation
                </p>
                <p
                  lang="ml"
                  className="font-malayalam text-[15.5px] font-medium text-[#1E293B]"
                >
                  {section.malayalamTranslation}
                </p>
              </div>
            )}

            {showExplanations && section.malayalamExplanation && (
              <div className="pt-1">
                <p className="text-xs font-medium text-[#64748B] mb-1">
                  മലയാളം വിശദീകരണം · Explanation in Malayalam
                </p>
                <p lang="ml" className="font-malayalam text-[14.5px] text-[#475569]">
                  {section.malayalamExplanation}
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* KEY VOCABULARY (Unboxed typographic rows) */}
      {section.keyVocabulary && section.keyVocabulary.length > 0 && (
        <div className="mt-6 pt-5 border-t border-[#F1F5F9]">
          <p className="text-xs font-medium text-[#64748B] mb-3">Key Vocabulary (DE · EN · ML)</p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
            {section.keyVocabulary.map((vocab, vIdx) => {
              const vocabId = `vocab-${index}-${vIdx}`;
              const isSpeakingVocab = activeSpeechId === vocabId;
              return (
                <div
                  key={`${vocab.termDe}-${vIdx}`}
                  className="flex items-baseline justify-between gap-3 py-1"
                >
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
                    {showMalayalam && vocab.termMl && (
                      <dd
                        lang="ml"
                        className="block font-malayalam text-[13px] text-[#475569] mt-0.5"
                      >
                        {vocab.termMl}
                      </dd>
                    )}
                    {vocab.note && (
                      <span className="block text-xs text-[#64748B] mt-0.5">{vocab.note}</span>
                    )}
                  </div>
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSingleSpeech(vocabId, vocab.termDe, "de", vocab.termDe)
                      }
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
