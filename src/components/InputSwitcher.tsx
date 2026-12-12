import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  FileText,
  FileUp,
  Link2,
  Loader2,
  Plus,
  Type as TypeIcon,
  X,
} from "lucide-react";
import { SAMPLE_PASSAGES, SAMPLE_URLS, type SamplePassage } from "../data/samples";
import type { AgentDeliverables, InputSourceType } from "../types/study";

export type MultiFileMode = "combined" | "separate";

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

interface InputSwitcherProps {
  isAnalyzing: boolean;
  analysisStatus?: string | null;
  error: string | null;
  onClearError: () => void;
  onAnalyzeFiles: (files: File[], mode: MultiFileMode, deliverables: AgentDeliverables) => void;
  onAnalyzeUrl: (url: string, deliverables: AgentDeliverables) => void;
  onAnalyzeText: (text: string, deliverables: AgentDeliverables, label?: string) => void;
  compact?: boolean;
}

const MAX_FILES = 6;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_COMBINED_BYTES = 35 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileFingerprint(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export function InputSwitcher({
  isAnalyzing,
  analysisStatus,
  error,
  onClearError,
  onAnalyzeFiles,
  onAnalyzeUrl,
  onAnalyzeText,
  compact = false,
}: InputSwitcherProps) {
  const [activeTab, setActiveTab] = useState<InputSourceType>("file");
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [multiFileMode, setMultiFileMode] = useState<MultiFileMode>("combined");
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [urlInput, setUrlInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [textLabel, setTextLabel] = useState<string | undefined>(undefined);

  const [includeQuizzes, setIncludeQuizzes] = useState(true);
  const [includeExamPaper, setIncludeExamPaper] = useState(true);
  const [includePresentationDeck, setIncludePresentationDeck] = useState(true);
  const [studyGoal, setStudyGoal] = useState("");

  const currentDeliverables = (): AgentDeliverables => ({
    studyMaterials: true,
    quizzes: includeQuizzes,
    examPaper: includeExamPaper,
    presentationDeck: includePresentationDeck,
    goal: studyGoal.trim(),
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const queuedFilesRef = useRef<QueuedFile[]>([]);

  useEffect(() => {
    queuedFilesRef.current = queuedFiles;
  }, [queuedFiles]);

  // Revoke any remaining object URLs on unmount
  useEffect(() => {
    return () => {
      queuedFilesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const displayedError = localError || error;
  const totalBytes = queuedFiles.reduce((sum, item) => sum + item.file.size, 0);

  const validateAndAddFiles = (incomingList: FileList | File[]) => {
    setLocalError(null);
    onClearError();

    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    const existingFingerprints = new Set(queuedFiles.map((q) => fileFingerprint(q.file)));
    const nextToAdd: QueuedFile[] = [];
    const skippedReasons: string[] = [];

    for (const file of incoming) {
      if (queuedFiles.length + nextToAdd.length >= MAX_FILES) {
        skippedReasons.push(`Maximum of ${MAX_FILES} documents reached.`);
        break;
      }
      if (!ACCEPTED_TYPES.has(file.type)) {
        skippedReasons.push(`"${file.name}" is not a supported image or PDF.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        skippedReasons.push(`"${file.name}" exceeds the 15 MB per-file limit.`);
        continue;
      }
      const fp = fileFingerprint(file);
      if (existingFingerprints.has(fp)) {
        continue;
      }
      existingFingerprints.add(fp);
      nextToAdd.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      });
    }

    if (nextToAdd.length > 0) {
      setQueuedFiles((prev) => [...prev, ...nextToAdd]);
    }
    if (skippedReasons.length > 0) {
      setLocalError(skippedReasons[0]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      validateAndAddFiles(e.target.files);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      validateAndAddFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveFile = (id: string) => {
    setQueuedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
    setLocalError(null);
  };

  const handleClearFiles = () => {
    queuedFiles.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setQueuedFiles([]);
    setLocalError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleMoveFile = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= queuedFiles.length) return;
    setQueuedFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    if (activeTab === "file") {
      if (queuedFiles.length === 0) {
        setLocalError("Select one or more German worksheet images or PDF documents first.");
        return;
      }
      if (
        queuedFiles.length > 1 &&
        multiFileMode === "combined" &&
        totalBytes > MAX_COMBINED_BYTES
      ) {
        setLocalError(
          "Combined file size exceeds 35 MB. Switch to 'Separate Study Sheets' or remove a file."
        );
        return;
      }
      onAnalyzeFiles(
        queuedFiles.map((q) => q.file),
        queuedFiles.length > 1 ? multiFileMode : "combined",
        currentDeliverables()
      );
    } else if (activeTab === "url") {
      const trimmed = urlInput.trim();
      if (!trimmed) {
        setLocalError("Paste a German article or lesson URL first.");
        return;
      }
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          setLocalError("URL must start with https:// or http://.");
          return;
        }
      } catch {
        setLocalError("Please enter a valid web address including https://.");
        return;
      }
      onAnalyzeUrl(trimmed, currentDeliverables());
    } else {
      const trimmed = textInput.trim();
      if (!trimmed) {
        setLocalError("Paste a German passage or choose one of the sample texts below.");
        return;
      }
      onAnalyzeText(trimmed, currentDeliverables(), textLabel);
    }
  };

  const handleRunSample = (sample: SamplePassage) => {
    setLocalError(null);
    onClearError();
    setActiveTab("text");
    setTextInput(sample.text);
    setTextLabel(`${sample.level} · ${sample.title}`);
    onAnalyzeText(sample.text, currentDeliverables(), `${sample.level} · ${sample.title}`);
  };

  return (
    <section
      aria-label="Source input"
      className="bg-white border border-[#E4E7EC] rounded-xl p-6 sm:p-8"
    >
      {/* Segmented Input Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#E4E7EC]">
        <div
          role="tablist"
          aria-label="Input mode"
          className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "file"}
            onClick={() => {
              setActiveTab("file");
              setLocalError(null);
              onClearError();
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "file"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <FileUp className="w-4 h-4" aria-hidden="true" />
            Upload Image / PDF
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "url"}
            onClick={() => {
              setActiveTab("url");
              setLocalError(null);
              onClearError();
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "url"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <Link2 className="w-4 h-4" aria-hidden="true" />
            Paste Link
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "text"}
            onClick={() => {
              setActiveTab("text");
              setLocalError(null);
              onClearError();
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "text"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <TypeIcon className="w-4 h-4" aria-hidden="true" />
            Paste Text
          </button>
        </div>

        <p className="text-xs text-[#64748B] whitespace-nowrap">
          Up to {MAX_FILES} images or PDFs · 15 MB each
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* Tab 1: Upload Image / PDF (Single or Multi-Document) */}
        {activeTab === "file" && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="sr-only"
              id="study-file-upload"
            />

            {queuedFiles.length === 0 ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex flex-col items-center justify-center text-center rounded-lg border border-dashed px-6 ${
                  compact ? "py-8" : "py-12"
                } transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                  isDragging
                    ? "border-[#1D4ED8] bg-[#EFF6FF]"
                    : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] hover:bg-[#F1F5F9]/60"
                }`}
              >
                <FileUp className="w-7 h-7 text-[#475569] mb-3" aria-hidden="true" />
                <p className="text-base font-medium text-[#0F172A]">
                  Drop one or more German worksheet images or PDFs here
                </p>
                <p className="mt-1.5 text-sm text-[#64748B]">
                  or click to select multiple files · Textbook pages, handouts, scans, and PDFs (up
                  to {MAX_FILES} documents)
                </p>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-lg border transition-colors ${
                  isDragging
                    ? "border-[#1D4ED8] bg-[#EFF6FF]/40"
                    : "border-[#E4E7EC] bg-[#F8FAFC]"
                }`}
              >
                {/* Queue Summary Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#E4E7EC]">
                  <div className="flex items-center gap-2 text-xs text-[#475569] font-mono tabular-nums">
                    <span className="font-medium text-[#0F172A]">
                      {queuedFiles.length} of {MAX_FILES}{" "}
                      {queuedFiles.length === 1 ? "document" : "documents"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(totalBytes)} total</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {queuedFiles.length < MAX_FILES && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isAnalyzing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] bg-white border border-[#BFDBFE] hover:bg-[#EFF6FF] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add More Files
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleClearFiles}
                      disabled={isAnalyzing}
                      className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* Ordered File List */}
                <ul className="divide-y divide-[#E4E7EC]">
                  {queuedFiles.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 bg-white first:rounded-none last:rounded-b-lg"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono tabular-nums text-[#94A3B8] w-5 shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>

                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={`Preview of ${item.file.name}`}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-md object-cover border border-[#E4E7EC] shrink-0 bg-[#F8FAFC]"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-md bg-[#F8FAFC] border border-[#E4E7EC] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A] truncate">
                            {item.file.name}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap">
                            {item.file.type === "application/pdf" ? "PDF" : "Image"} ·{" "}
                            {formatBytes(item.file.size)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {queuedFiles.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveFile(idx, -1)}
                              disabled={isAnalyzing || idx === 0}
                              aria-label={`Move ${item.file.name} up`}
                              className="p-1.5 text-[#64748B] hover:text-[#0F172A] disabled:text-[#CBD5E1] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveFile(idx, 1)}
                              disabled={isAnalyzing || idx === queuedFiles.length - 1}
                              aria-label={`Move ${item.file.name} down`}
                              className="p-1.5 text-[#64748B] hover:text-[#0F172A] disabled:text-[#CBD5E1] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveFile(item.id)}
                          disabled={isAnalyzing}
                          aria-label={`Remove ${item.file.name}`}
                          className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Multi-Document Output Mode Control (shown when 2+ files are queued) */}
            {queuedFiles.length > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                  <span className="block text-xs font-medium text-[#0F172A]">
                    Multi-document study output
                  </span>
                  <span className="block text-xs text-[#64748B]">
                    {multiFileMode === "combined"
                      ? "Merge all pages into one ordered bilingual study sheet."
                      : "Analyze each file individually and save separate sheets in Recent."}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => setMultiFileMode("combined")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      multiFileMode === "combined"
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    Combine into One Sheet
                  </button>
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => setMultiFileMode("separate")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      multiFileMode === "separate"
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    Separate Sheets
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Paste Web URL */}
        {activeTab === "url" && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="german-source-url"
                className="block text-sm font-medium text-[#0F172A] mb-2"
              >
                German article or educational webpage URL
              </label>
              <input
                id="german-source-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://de.wikipedia.org/wiki/Photosynthese"
                disabled={isAnalyzing}
                className="w-full h-11 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
              <span>Try a public German article:</span>
              {SAMPLE_URLS.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => setUrlInput(item.url)}
                  className="text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Paste German Text */}
        {activeTab === "text" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="german-source-text"
                className="block text-sm font-medium text-[#0F172A]"
              >
                German passage, dialogue, or study notes
              </label>
              <span className="text-xs font-mono tabular-nums text-[#64748B]">
                {textInput.length.toLocaleString()} / 20,000
              </span>
            </div>
            <textarea
              id="german-source-text"
              rows={compact ? 5 : 7}
              value={textInput}
              onChange={(e) => {
                setTextInput(e.target.value);
                setTextLabel(undefined);
              }}
              placeholder="Fügen Sie hier einen deutschen Text, eine Geschichte oder ein Arbeitsblatt ein..."
              disabled={isAnalyzing}
              className="w-full p-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[15px] leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors resize-y"
            />
          </div>
        )}

        {/* Agent Deliverables & Study Focus */}
        <div className="pt-5 border-t border-[#E4E7EC] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-semibold text-[#0F172A]">
                Agent Output Plan (German + English)
              </span>
              <span className="block text-xs text-[#64748B]">
                Every generated section includes paired Deutsch and English blocks.
              </span>
            </div>
            <span className="text-xs font-mono text-[#64748B] whitespace-nowrap">
              Free Gemini Model
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 text-left">
              <span className="w-4 h-4 rounded flex items-center justify-center bg-[#1D4ED8] text-white shrink-0">
                <Check className="w-3 h-3" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#0F172A] truncate">
                  Study Materials &amp; Q&amp;A
                </span>
                <span className="block text-[11px] text-[#475569] truncate">
                  DE + EN cards, grammar &amp; vocab
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              aria-pressed={includeQuizzes}
              onClick={() => setIncludeQuizzes((prev) => !prev)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                includeQuizzes
                  ? "border-[#BFDBFE] bg-[#EFF6FF]/60"
                  : "border-[#E4E7EC] bg-[#F8FAFC] hover:border-[#CBD5E1]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  includeQuizzes
                    ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                    : "bg-white border-[#CBD5E1]"
                }`}
              >
                {includeQuizzes && <Check className="w-3 h-3" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#0F172A] truncate">
                  Interactive Quizzes
                </span>
                <span className="block text-[11px] text-[#475569] truncate">
                  Bilingual MCQs &amp; explanations
                </span>
              </div>
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              aria-pressed={includeExamPaper}
              onClick={() => setIncludeExamPaper((prev) => !prev)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                includeExamPaper
                  ? "border-[#BFDBFE] bg-[#EFF6FF]/60"
                  : "border-[#E4E7EC] bg-[#F8FAFC] hover:border-[#CBD5E1]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  includeExamPaper
                    ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                    : "bg-white border-[#CBD5E1]"
                }`}
              >
                {includeExamPaper && <Check className="w-3 h-3" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#0F172A] truncate">
                  Exam Question Paper
                </span>
                <span className="block text-[11px] text-[#475569] truncate">
                  3-part DE + EN paper &amp; key
                </span>
              </div>
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              aria-pressed={includePresentationDeck}
              onClick={() => setIncludePresentationDeck((prev) => !prev)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                includePresentationDeck
                  ? "border-[#BFDBFE] bg-[#EFF6FF]/60"
                  : "border-[#E4E7EC] bg-[#F8FAFC] hover:border-[#CBD5E1]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  includePresentationDeck
                    ? "bg-[#1D4ED8] border-[#1D4ED8] text-white"
                    : "bg-white border-[#CBD5E1]"
                }`}
              >
                {includePresentationDeck && <Check className="w-3 h-3" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#0F172A] truncate">
                  Presentation Slides (PPTX)
                </span>
                <span className="block text-[11px] text-[#475569] truncate">
                  16:9 bilingual deck + PDF export
                </span>
              </div>
            </button>
          </div>

          <div>
            <label
              htmlFor="agent-study-goal"
              className="block text-xs font-medium text-[#334155] mb-1.5"
            >
              Optional exam or study focus
            </label>
            <input
              id="agent-study-goal"
              type="text"
              maxLength={300}
              value={studyGoal}
              onChange={(e) => setStudyGoal(e.target.value)}
              disabled={isAnalyzing}
              placeholder="e.g., Goethe B1 exam prep, focus on dative/accusative verbs and reading comprehension"
              className="w-full h-10 px-3.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            />
          </div>
        </div>

        {/* Error Display (Dual-coded icon + clear message) */}
        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <div className="flex-1">
              <span className="font-semibold">Agent Error: </span>
              <span>{displayedError}</span>
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <p className="text-xs text-[#64748B]">
            Runs live in-browser with full step execution trace and one-click PDF &amp; PPTX
            downloads.
          </p>

          <button
            type="submit"
            disabled={isAnalyzing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#94A3B8] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                {analysisStatus || "Running Study Agent..."}
              </>
            ) : (
              <>
                {activeTab === "file" && queuedFiles.length > 1
                  ? `Run Agent on ${queuedFiles.length} Documents`
                  : "Run Study Agent"}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Instant Sample Library (when not compact) */}
      {!compact && (
        <div className="mt-8 pt-6 border-t border-[#E4E7EC]">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Or test immediately with a German study passage
            </h2>
            <span className="text-xs text-[#64748B] whitespace-nowrap">
              Live Gemini analysis
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {SAMPLE_PASSAGES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => handleRunSample(sample)}
                className="group text-left p-4 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF]/60 border border-[#E4E7EC] hover:border-[#BFDBFE] transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
              >
                <div className="flex items-center gap-1.5 text-xs text-[#64748B] font-mono tabular-nums">
                  <span className="font-medium text-[#1D4ED8]">{sample.level}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans truncate">{sample.topic}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                  {sample.title}
                </p>
                <p className="mt-1 text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                  {sample.text}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
