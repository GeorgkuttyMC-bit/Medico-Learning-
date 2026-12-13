import type { StudyMaterial, StudyQA, StudySection, VoiceOverMode } from "../types/study";

export type SpeechLang = "de" | "en";

export interface VoiceOverSegment {
  lang: SpeechLang;
  text: string;
  label: string;
  pauseAfterMs?: number;
}

export interface SequenceCallbacks {
  onStart?: () => void;
  onSegmentChange?: (segment: VoiceOverSegment, index: number, total: number) => void;
  onEnd?: () => void;
}

let activePlaybackToken = 0;
let activePauseTimer: number | null = null;

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeech(): void {
  activePlaybackToken += 1;
  if (activePauseTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(activePauseTimer);
    activePauseTimer = null;
  }
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function stopGermanSpeech(): void {
  stopSpeech();
}

function pickVoiceForLang(lang: SpeechLang): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const preferredPrefixes =
    lang === "de"
      ? ["de-de", "de-at", "de-ch", "de"]
      : ["en-us", "en-gb", "en-au", "en"];

  for (const prefix of preferredPrefixes) {
    // Prefer higher-quality / natural local or Google voices first
    const naturalMatch = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith(prefix) &&
        /google|natural|enhanced|anna|helena|samantha|daniel|karen/i.test(v.name)
    );
    if (naturalMatch) return naturalMatch;

    const exactOrPrefix = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (exactOrPrefix) return exactOrPrefix;
  }

  return null;
}

/**
 * Splits long text into natural sentence chunks (<= 220 chars) so browsers never stall mid-utterance.
 */
function chunkTextForSpeech(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= 220) return [cleaned];

  const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned];
  const chunks: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if ((buffer + " " + trimmed).trim().length <= 220) {
      buffer = (buffer + " " + trimmed).trim();
    } else {
      if (buffer) chunks.push(buffer);
      buffer = trimmed;
    }
  }
  if (buffer) chunks.push(buffer);

  return chunks;
}

export function speakSequence(
  rawSegments: VoiceOverSegment[],
  rate = 0.95,
  callbacks: SequenceCallbacks = {}
): void {
  const expanded: Array<VoiceOverSegment & { isFinalChunkOfSegment: boolean }> = [];

  for (const seg of rawSegments) {
    const pieces = chunkTextForSpeech(seg.text);
    pieces.forEach((piece, idx) => {
      expanded.push({
        ...seg,
        text: piece,
        isFinalChunkOfSegment: idx === pieces.length - 1,
      });
    });
  }

  if (!isSpeechSupported() || expanded.length === 0) {
    callbacks.onEnd?.();
    return;
  }

  stopSpeech();
  const token = activePlaybackToken;
  callbacks.onStart?.();

  let cursor = 0;

  const playNext = () => {
    if (token !== activePlaybackToken) return;
    if (cursor >= expanded.length) {
      callbacks.onEnd?.();
      return;
    }

    const item = expanded[cursor];
    const currentIdx = cursor;
    cursor += 1;

    callbacks.onSegmentChange?.(item, currentIdx, expanded.length);

    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.lang = item.lang === "de" ? "de-DE" : "en-US";
    utterance.rate = rate;

    const voice = pickVoiceForLang(item.lang);
    if (voice) {
      utterance.voice = voice;
    }

    const finishChunk = () => {
      if (token !== activePlaybackToken) return;
      const pauseMs = item.isFinalChunkOfSegment ? item.pauseAfterMs ?? 280 : 90;
      if (pauseMs > 0 && cursor < expanded.length) {
        activePauseTimer = window.setTimeout(() => {
          activePauseTimer = null;
          playNext();
        }, pauseMs);
      } else {
        playNext();
      }
    };

    utterance.onend = finishChunk;
    utterance.onerror = () => {
      if (token !== activePlaybackToken) return;
      callbacks.onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
  };

  playNext();
}

export function speakText(
  text: string,
  lang: SpeechLang,
  rate = 0.95,
  onStart?: () => void,
  onEnd?: () => void
): void {
  if (!text.trim()) {
    onEnd?.();
    return;
  }
  speakSequence(
    [
      {
        lang,
        text,
        label: lang === "de" ? "Deutsch" : "English",
      },
    ],
    rate,
    { onStart, onEnd }
  );
}

export function speakGerman(
  text: string,
  rate = 0.95,
  onStart?: () => void,
  onEnd?: () => void
): void {
  speakText(text, "de", rate, onStart, onEnd);
}

export function speakEnglish(
  text: string,
  rate = 0.95,
  onStart?: () => void,
  onEnd?: () => void
): void {
  speakText(text, "en", rate, onStart, onEnd);
}

export function buildSectionVoiceOverSegments(
  section: StudySection,
  index: number,
  mode: VoiceOverMode
): VoiceOverSegment[] {
  const num = String(index + 1).padStart(2, "0");
  const segments: VoiceOverSegment[] = [];

  if (mode === "bilingual" || mode === "de") {
    if (section.germanText?.trim()) {
      segments.push({
        lang: "de",
        text: section.germanText,
        label: `Card ${num} · Deutsch`,
        pauseAfterMs: 420,
      });
    }
    if (section.germanExplanation?.trim()) {
      segments.push({
        lang: "de",
        text: `Erklärung: ${section.germanExplanation}`,
        label: `Card ${num} · Erklärung (DE)`,
        pauseAfterMs: 520,
      });
    }
  }

  if (mode === "bilingual" || mode === "en") {
    if (section.englishTranslation?.trim()) {
      segments.push({
        lang: "en",
        text: section.englishTranslation,
        label: `Card ${num} · English Meaning`,
        pauseAfterMs: 380,
      });
    }
    if (section.englishExplanation?.trim()) {
      segments.push({
        lang: "en",
        text: `Explanation: ${section.englishExplanation}`,
        label: `Card ${num} · Explanation (EN)`,
        pauseAfterMs: 520,
      });
    }
  }

  return segments;
}

export function buildQaVoiceOverSegments(
  qa: StudyQA,
  index: number,
  mode: VoiceOverMode
): VoiceOverSegment[] {
  const num = index + 1;
  const segments: VoiceOverSegment[] = [];

  if (mode === "bilingual" || mode === "de") {
    if (qa.questionDe?.trim()) {
      segments.push({
        lang: "de",
        text: `Frage ${num}: ${qa.questionDe}`,
        label: `Q${num} · Frage (DE)`,
        pauseAfterMs: mode === "bilingual" ? 360 : 850,
      });
    }
  }

  if (mode === "bilingual" || mode === "en") {
    if (qa.questionEn?.trim()) {
      segments.push({
        lang: "en",
        text: `Question ${num}: ${qa.questionEn}`,
        label: `Q${num} · Question (EN)`,
        pauseAfterMs: 850,
      });
    }
  }

  if (mode === "bilingual" || mode === "de") {
    if (qa.answerDe?.trim()) {
      segments.push({
        lang: "de",
        text: `Antwort: ${qa.answerDe}`,
        label: `Q${num} · Antwort (DE)`,
        pauseAfterMs: 420,
      });
    }
  }

  if (mode === "bilingual" || mode === "en") {
    if (qa.answerEn?.trim()) {
      segments.push({
        lang: "en",
        text: `Answer: ${qa.answerEn}`,
        label: `Q${num} · Answer (EN)`,
        pauseAfterMs: 550,
      });
    }
  }

  return segments;
}

export function buildLessonVoiceOverSegments(
  material: StudyMaterial,
  mode: VoiceOverMode,
  scope: "full" | "study" | "qa"
): VoiceOverSegment[] {
  const segments: VoiceOverSegment[] = [];

  if (scope === "full" || scope === "study") {
    if ((mode === "bilingual" || mode === "de") && material.summaryDe?.trim()) {
      segments.push({
        lang: "de",
        text: `Überblick: ${material.summaryDe}`,
        label: "Overview · Deutsch",
        pauseAfterMs: 420,
      });
    }
    if ((mode === "bilingual" || mode === "en") && material.summaryEn?.trim()) {
      segments.push({
        lang: "en",
        text: `Overview: ${material.summaryEn}`,
        label: "Overview · English",
        pauseAfterMs: 520,
      });
    }

    material.sections.forEach((sec, idx) => {
      segments.push(...buildSectionVoiceOverSegments(sec, idx, mode));
    });
  }

  if (scope === "full" || scope === "qa") {
    material.qaList.forEach((qa, idx) => {
      segments.push(...buildQaVoiceOverSegments(qa, idx, mode));
    });
  }

  return segments;
}
