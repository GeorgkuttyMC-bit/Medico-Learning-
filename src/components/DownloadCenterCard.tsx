import { useState } from "react";
import { Check, Download, FileText, Loader2, Presentation, RefreshCw } from "lucide-react";
import type { ExportScope, StudyMaterial } from "../types/study";

interface DownloadCenterCardProps {
  material: StudyMaterial;
  isExportingPdf: boolean;
  isExportingPptx: boolean;
  isBuildingDeck: boolean;
  onDownloadPdf: (scope: ExportScope, includeAnswers: boolean) => void;
  onDownloadPptx: (scope: ExportScope, includeAnswers: boolean, forceRebuildDeck?: boolean) => void;
}

export function DownloadCenterCard({
  material,
  isExportingPdf,
  isExportingPptx,
  isBuildingDeck,
  onDownloadPdf,
  onDownloadPptx,
}: DownloadCenterCardProps) {
  const [scope, setScope] = useState<ExportScope>("all");
  const [includeAnswers, setIncludeAnswers] = useState(true);

  const hasQuiz = Boolean(material.quizList && material.quizList.length > 0);
  const hasExam = Boolean(material.examPaper && material.examPaper.parts.length > 0);
  const hasDeck = Boolean(material.presentationDeck && material.presentationDeck.slides.length > 0);

  const isBusy = isExportingPdf || isExportingPptx || isBuildingDeck;

  const scopeDisabled =
    (scope === "quiz" && !hasQuiz) || (scope === "exam" && !hasExam);

  return (
    <section
      aria-label="Download study pack as PDF or PowerPoint"
      className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4 no-print"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Agent Export Center · PDF &amp; PowerPoint (PPTX)
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Download bilingual study materials, quizzes, and exam papers as clean A4 PDFs or 16:9
            PowerPoint slide decks.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none shrink-0">
          <button
            type="button"
            role="checkbox"
            aria-checked={includeAnswers}
            disabled={isBusy}
            onClick={() => setIncludeAnswers((prev) => !prev)}
            className={`w-4 h-4 rounded flex items-center justify-center border transition-colors cursor-pointer ${
              includeAnswers
                ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                : "bg-white border-[#CBD5E1]"
            }`}
          >
            {includeAnswers && <Check className="w-3 h-3" aria-hidden="true" />}
          </button>
          <span className="whitespace-nowrap">Include Answer Keys &amp; Marking Scheme</span>
        </label>
      </div>

      {/* Scope Selector + Export Buttons */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div
          role="group"
          aria-label="Select content to export"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start"
        >
          {(
            [
              { id: "all", label: "Complete Pack", disabled: false },
              { id: "study", label: "Study Cards & Q&A", disabled: false },
              { id: "quiz", label: "Quiz", disabled: !hasQuiz },
              { id: "exam", label: "Exam Paper", disabled: !hasExam },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled || isBusy}
              onClick={() => setScope(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === item.id
                  ? "bg-white text-[#0F172A] shadow-xs cursor-pointer"
                  : item.disabled
                  ? "text-[#94A3B8] cursor-not-allowed"
                  : "text-[#475569] hover:text-[#0F172A] cursor-pointer"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            disabled={isBusy || scopeDisabled}
            onClick={() => onDownloadPdf(scope, includeAnswers)}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[42px] text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:border-[#94A3B8] hover:bg-[#F8FAFC] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {isExportingPdf ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" aria-hidden="true" />
                <span>Compiling PDF...</span>
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <span>Download PDF</span>
                <Download className="w-3.5 h-3.5 text-[#64748B] hidden sm:inline" aria-hidden="true" />
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isBusy || scopeDisabled}
            onClick={() => onDownloadPptx(scope, includeAnswers, false)}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[42px] text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#94A3B8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {isBuildingDeck ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Authoring Slides...</span>
              </>
            ) : isExportingPptx ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Compiling PPTX...</span>
              </>
            ) : (
              <>
                <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PPTX</span>
                <Download className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quiet Slide Deck Agent Status Line */}
      <div className="pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <span>
          {hasDeck
            ? `Slide Deck Agent prepared ${material.presentationDeck!.slides.length} bilingual slides (DE + EN) ready for PPTX.`
            : "Clicking Download PPTX runs the free Gemini Slide Deck Agent to structure paired German + English slides automatically."}
        </span>

        {hasDeck && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDownloadPptx(scope, includeAnswers, true)}
            className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            Rebuild Slides &amp; Download PPTX
          </button>
        )}
      </div>
    </section>
  );
}
