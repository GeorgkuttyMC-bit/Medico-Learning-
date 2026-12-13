import { useState } from "react";
import { BookOpen, Trash2 } from "lucide-react";
import type { SavedStudySession, StudyMaterial } from "../types/study";

interface StudySidebarProps {
  activeMaterial: StudyMaterial | null;
  activeSessionId: string | null;
  recentSessions: SavedStudySession[];
  showEnglish: boolean;
  onToggleEnglish: (show: boolean) => void;
  showMalayalam: boolean;
  onToggleMalayalam: (show: boolean) => void;
  showExplanations: boolean;
  onToggleExplanations: (show: boolean) => void;
  voiceOverEnabled: boolean;
  onToggleVoiceOver: (enabled: boolean) => void;
  speechRate: number;
  onChangeSpeechRate: (rate: number) => void;
  onSelectSession: (session: SavedStudySession) => void;
  onDeleteSession: (id: string) => void;
  onJumpToSection?: (anchorId: string) => void;
}

const EDITORIAL_DESK_IMAGE = "/src/assets/images/editorial_german_desk_1797047241087.jpg";

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function StudySidebar({
  activeMaterial,
  activeSessionId,
  recentSessions,
  showEnglish,
  onToggleEnglish,
  showMalayalam,
  onToggleMalayalam,
  showExplanations,
  onToggleExplanations,
  voiceOverEnabled,
  onToggleVoiceOver,
  speechRate,
  onChangeSpeechRate,
  onSelectSession,
  onDeleteSession,
  onJumpToSection,
}: StudySidebarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const handleOutlineClick = (anchorId: string) => {
    if (onJumpToSection) {
      onJumpToSection(anchorId);
    } else {
      document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <aside className="space-y-6 lg:sticky lg:top-24 self-start no-print">
      {/* Contextual Top Deck: Reading Controls when studying, Editorial Guide when on Analyzer */}
      {activeMaterial ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Study Controls</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Choose languages (DE · EN · ML) and voice-over tutor pace.
            </p>
          </div>

          {/* Reading Mode Toggle */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#334155]">Translation Display</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              <button
                type="button"
                onClick={() => onToggleEnglish(true)}
                className={`py-2 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  showEnglish
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                DE + EN
              </button>
              <button
                type="button"
                onClick={() => onToggleEnglish(false)}
                className={`py-2 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  !showEnglish
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                German Only
              </button>
            </div>
          </div>

          {/* Malayalam Display Toggle */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <span className="block text-xs font-medium text-[#334155]">
                Malayalam (മലയാളം)
              </span>
              <span className="block text-xs text-[#64748B]">
                Show Malayalam meanings &amp; Q&amp;A
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showMalayalam}
              onClick={() => onToggleMalayalam(!showMalayalam)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                showMalayalam ? "bg-[#1D4ED8]" : "bg-[#CBD5E1]"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                  showMalayalam ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Explanations Toggle */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <span className="block text-xs font-medium text-[#334155]">Concept Explanations</span>
              <span className="block text-xs text-[#64748B]">Show DE, EN &amp; ML commentary</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showExplanations}
              onClick={() => onToggleExplanations(!showExplanations)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                showExplanations ? "bg-[#1D4ED8]" : "bg-[#CBD5E1]"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                  showExplanations ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Voice-Over Tutor Switch */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <span className="block text-xs font-medium text-[#334155]">
                Voice-Over Tutor
              </span>
              <span className="block text-xs text-[#64748B]">Spoken DE &amp; EN explanations</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={voiceOverEnabled}
              onClick={() => onToggleVoiceOver(!voiceOverEnabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                voiceOverEnabled ? "bg-[#1D4ED8]" : "bg-[#CBD5E1]"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                  voiceOverEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Speech Speed Control */}
          <div className="space-y-2 pt-1">
            <span className="block text-xs font-medium text-[#334155]">Voice-Over Pace</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(
                [
                  { rate: 0.8, label: "0.8×" },
                  { rate: 1.0, label: "1.0×" },
                  { rate: 1.15, label: "1.15×" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.rate}
                  type="button"
                  onClick={() => onChangeSpeechRate(opt.rate)}
                  className={`py-2 px-2 text-xs font-medium font-mono tabular-nums rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    speechRate === opt.rate
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section Jump Outline */}
          <div className="pt-5 border-t border-[#E4E7EC]">
            <h3 className="text-xs font-medium text-[#64748B] mb-3">Document Outline</h3>
            <ol className="space-y-1.5 text-sm">
              {activeMaterial.sections.map((sec, idx) => (
                <li key={`outline-${idx}`}>
                  <button
                    type="button"
                    onClick={() => handleOutlineClick(`study-section-${idx + 1}`)}
                    className="w-full text-left flex items-baseline gap-2.5 py-1 text-[#334155] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-xs tabular-nums text-[#94A3B8] shrink-0">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate">{sec.germanText}</span>
                  </button>
                </li>
              ))}
              {activeMaterial.qaList.length > 0 && (
                <li className="pt-2 mt-2 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => handleOutlineClick("practice-qa")}
                    className="w-full text-left flex items-baseline gap-2.5 py-1 font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-xs tabular-nums shrink-0">QA</span>
                    <span>
                      Comprehension Questions ({activeMaterial.qaList.length})
                    </span>
                  </button>
                </li>
              )}
              {activeMaterial.quizList && activeMaterial.quizList.length > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => handleOutlineClick("content-quiz")}
                    className="w-full text-left flex items-baseline gap-2.5 py-1 font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-xs tabular-nums shrink-0">QZ</span>
                    <span>
                      Content Quiz ({activeMaterial.quizList.length})
                    </span>
                  </button>
                </li>
              )}
              {activeMaterial.examPaper && activeMaterial.examPaper.parts.length > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => handleOutlineClick("exam-paper")}
                    className="w-full text-left flex items-baseline gap-2.5 py-1 font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-xs tabular-nums shrink-0">EX</span>
                    <span>
                      Exam Paper ({activeMaterial.examPaper.totalMarks} pts)
                    </span>
                  </button>
                </li>
              )}
            </ol>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="aspect-[4/3] w-full bg-[#EFF6FF] relative overflow-hidden">
            {!imageFailed ? (
              <img
                src={EDITORIAL_DESK_IMAGE}
                alt="Minimalist oak study desk with an open German literature textbook, annotations notebook, fountain pen, and reading glasses"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0]">
                <BookOpen className="w-8 h-8 text-[#475569] mb-2" aria-hidden="true" />
                <p className="font-editorial text-base font-medium text-[#0F172A]">
                  Lesewerk Study Agent
                </p>
              </div>
            )}
          </div>

          <div className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A]">How the Study Agent Works</h2>
            <ol className="space-y-3 text-sm text-[#475569] leading-relaxed">
              <li className="flex gap-3">
                <span className="font-mono text-xs font-medium text-[#1D4ED8] pt-0.5 tabular-nums">
                  01
                </span>
                <span>
                  Upload German worksheet photos or PDFs, paste a link, or paste German text and
                  set an optional exam goal.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-medium text-[#1D4ED8] pt-0.5 tabular-nums">
                  02
                </span>
                <span>
                  The agent builds stacked German &amp; English study materials with grammar
                  explanations, vocabulary, and comprehension Q&amp;A.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-medium text-[#1D4ED8] pt-0.5 tabular-nums">
                  03
                </span>
                <span>
                  Automatically generates interactive bilingual quizzes and a full German + English
                  exam question paper with marking scheme.
                </span>
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Recent Study Sheets (Browser localStorage cache) */}
      <section
        id="recent-sessions"
        aria-labelledby="recent-heading"
        className="bg-white border border-[#E4E7EC] rounded-xl p-6 scroll-mt-24"
      >
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h2 id="recent-heading" className="text-base font-semibold text-[#0F172A]">
            Recent Study Sheets
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            {recentSessions.length} saved
          </span>
        </div>

        {recentSessions.length === 0 ? (
          <p className="text-sm text-[#64748B] leading-relaxed">
            Analyzed worksheets and articles will appear here in your browser for quick revision.
          </p>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {recentSessions.map((session) => {
              const isCurrent = session.id === activeSessionId;
              return (
                <li key={session.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectSession(session)}
                    className="flex-1 min-w-0 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
                  >
                    <p
                      className={`text-sm font-medium truncate transition-colors ${
                        isCurrent
                          ? "text-[#1D4ED8]"
                          : "text-[#0F172A] group-hover:text-[#1D4ED8]"
                      }`}
                    >
                      {session.material.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] font-mono tabular-nums truncate">
                      {session.material.cefrLevel} · {session.material.sections.length} sections ·{" "}
                      <span className="font-sans">{formatShortDate(session.createdAt)}</span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    aria-label={`Remove ${session.material.title} from recent sheets`}
                    className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] rounded-md transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
