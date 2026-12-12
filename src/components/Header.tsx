interface HeaderProps {
  hasStudySheet: boolean;
  hasQuiz: boolean;
  hasExamPaper: boolean;
  onNavigate: (section: "analyzer" | "cards" | "quiz" | "exam" | "recent") => void;
  onNewAnalysis: () => void;
}

export function Header({
  hasStudySheet,
  hasQuiz,
  hasExamPaper,
  onNavigate,
  onNewAnalysis,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC] no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("analyzer")}
          className="font-editorial text-xl font-semibold tracking-tight text-[#0F172A] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
        >
          Lesewerk
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]"
        >
          <button
            type="button"
            onClick={() => onNavigate("analyzer")}
            className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
          >
            Analyzer
          </button>
          <button
            type="button"
            onClick={() => onNavigate("cards")}
            disabled={!hasStudySheet}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] ${
              hasStudySheet
                ? "hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer"
                : "text-[#94A3B8] cursor-not-allowed"
            }`}
          >
            Study Cards
          </button>
          <button
            type="button"
            onClick={() => onNavigate("quiz")}
            disabled={!hasQuiz}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] ${
              hasQuiz
                ? "hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer"
                : "text-[#94A3B8] cursor-not-allowed"
            }`}
          >
            Quiz
          </button>
          <button
            type="button"
            onClick={() => onNavigate("exam")}
            disabled={!hasExamPaper}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] ${
              hasExamPaper
                ? "hover:text-[#0F172A] hover:underline underline-offset-4 cursor-pointer"
                : "text-[#94A3B8] cursor-not-allowed"
            }`}
          >
            Exam Paper
          </button>
          <button
            type="button"
            onClick={() => onNavigate("recent")}
            className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
          >
            Recent
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            New Analysis
          </button>
        </div>
      </div>
    </header>
  );
}
