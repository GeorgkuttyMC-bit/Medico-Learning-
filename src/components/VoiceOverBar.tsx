import { Headphones, Play, Square, Volume2 } from "lucide-react";
import type { StudyMaterial, VoiceOverMode } from "../types/study";
import {
  buildLessonVoiceOverSegments,
  isSpeechSupported,
  speakSequence,
  stopSpeech,
} from "../utils/speech";

interface VoiceOverBarProps {
  material: StudyMaterial;
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  mode: VoiceOverMode;
  onChangeMode: (mode: VoiceOverMode) => void;
  speechRate: number;
  onChangeSpeechRate: (rate: number) => void;
  activeSpeechId: string | null;
  nowPlayingLabel: string | null;
  onSpeechStateChange: (id: string | null, label?: string | null) => void;
}

const VOICE_MODES: Array<{ id: VoiceOverMode; label: string }> = [
  { id: "bilingual", label: "German + English" },
  { id: "de", label: "Deutsch Only" },
  { id: "en", label: "English Only" },
];

const PACE_OPTIONS: Array<{ rate: number; label: string }> = [
  { rate: 0.8, label: "0.8×" },
  { rate: 1.0, label: "1.0×" },
  { rate: 1.15, label: "1.15×" },
];

export function VoiceOverBar({
  material,
  enabled,
  onToggleEnabled,
  mode,
  onChangeMode,
  speechRate,
  onChangeSpeechRate,
  activeSpeechId,
  nowPlayingLabel,
  onSpeechStateChange,
}: VoiceOverBarProps) {
  const speechAvailable = isSpeechSupported();

  if (!speechAvailable) return null;

  const isPlayingLesson = activeSpeechId?.startsWith("lesson-vo-");

  const handleToggleMaster = () => {
    const next = !enabled;
    if (!next) {
      stopSpeech();
      onSpeechStateChange(null, null);
    }
    onToggleEnabled(next);
  };

  const handlePlayScope = (scope: "full" | "study" | "qa") => {
    const targetId = `lesson-vo-${scope}`;
    if (activeSpeechId === targetId) {
      stopSpeech();
      onSpeechStateChange(null, null);
      return;
    }

    const segments = buildLessonVoiceOverSegments(material, mode, scope);
    if (segments.length === 0) return;

    speakSequence(segments, speechRate, {
      onStart: () => onSpeechStateChange(targetId, segments[0]?.label ?? "Voice-Over"),
      onSegmentChange: (seg, idx, total) =>
        onSpeechStateChange(targetId, `${seg.label} (${idx + 1}/${total})`),
      onEnd: () => onSpeechStateChange(null, null),
    });
  };

  const handleStopAll = () => {
    stopSpeech();
    onSpeechStateChange(null, null);
  };

  return (
    <section
      aria-label="Voice-Over Audio Tutor"
      className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5 space-y-4 no-print"
    >
      {/* Top Row: Title + Master On/Off Switch */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
            <Headphones className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Voice-Over Tutor (Deutsch &amp; English)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {enabled
                ? "Narrates explanations, translations, and Q&A aloud in your chosen language."
                : "Turn on to listen to spoken German & English explanations and Q&A."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-medium text-[#475569] hidden sm:inline">
            {enabled ? "On" : "Off"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle Voice-Over Tutor"
            onClick={handleToggleMaster}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
              enabled ? "bg-[#1D4ED8]" : "bg-[#CBD5E1]"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Controls when Voice-Over is enabled */}
      {enabled && (
        <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
          {/* Language Mode + Speed Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Voice-Over language"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg"
            >
              {VOICE_MODES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (activeSpeechId) handleStopAll();
                    onChangeMode(opt.id);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === opt.id
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Voice-Over speed"
              className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start sm:self-auto"
            >
              {PACE_OPTIONS.map((p) => (
                <button
                  key={p.rate}
                  type="button"
                  onClick={() => onChangeSpeechRate(p.rate)}
                  className={`px-2.5 py-1.5 min-h-[34px] text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    speechRate === p.rate
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handlePlayScope("full")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSpeechId === "lesson-vo-full"
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE]"
              }`}
            >
              {activeSpeechId === "lesson-vo-full" ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop Full Lesson</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Play Full Lesson</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handlePlayScope("study")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSpeechId === "lesson-vo-study"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]"
                  : "bg-white text-[#334155] border-[#E4E7EC] hover:border-[#CBD5E1] hover:text-[#0F172A]"
              }`}
            >
              {activeSpeechId === "lesson-vo-study" ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop Explanations</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>Explain Study Cards</span>
                </>
              )}
            </button>

            {material.qaList.length > 0 && (
              <button
                type="button"
                onClick={() => handlePlayScope("qa")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSpeechId === "lesson-vo-qa"
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]"
                    : "bg-white text-[#334155] border-[#E4E7EC] hover:border-[#CBD5E1] hover:text-[#0F172A]"
                }`}
              >
                {activeSpeechId === "lesson-vo-qa" ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Stop Q&amp;A</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    <span>Play Q&amp;A ({material.qaList.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Live Now Playing Strip */}
          {activeSpeechId && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E3A8A]">
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span className="truncate font-medium">
                  {nowPlayingLabel || (isPlayingLesson ? "Playing lesson voice-over..." : "Playing audio...")}
                </span>
              </div>
              <button
                type="button"
                onClick={handleStopAll}
                className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                Stop
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
