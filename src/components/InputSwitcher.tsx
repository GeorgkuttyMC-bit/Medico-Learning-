import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Cpu,
  FileText,
  FileUp,
  Headphones,
  Link2,
  Loader2,
  Plus,
  Type as TypeIcon,
  X,
} from "lucide-react";
import { SAMPLE_PASSAGES, SAMPLE_URLS, type SamplePassage } from "../data/samples";
import type {
  AgentDeliverables,
  FreeModelPreference,
  InputSourceType,
  VoiceOverMode,
} from "../types/study";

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

const FREE_MODEL_OPTIONS: Array<{
  id: FreeModelPreference;
  label: string;
  caption: string;
}> = [
  {
    id: "auto",
    label: "Auto Free Pool",
    caption: "3 free models · Instant failover",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Flash Lite 3.1",
    caption: "Fastest (~1–3s) · Free",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Hydrogen 4",
    caption: "Deeper · Auto-fallback",
  },
];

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
  const [voiceOverEnabled, setVoiceOverEnabled] = useState(true);
  const [voiceOverMode, setVoiceOverMode] = useState<VoiceOverMode>("bilingual");
  const [studyGoal, setStudyGoal] = useState("");
  const [modelPreference, setModelPreference] = useState<FreeModelPreference>("auto");

  const currentDeliverables = (): AgentDeliverables => ({
    studyMaterials: true,
    quizzes: includeQuizzes,
    examPaper: includeExamPaper,
    presentationDeck: includePresentationDeck,
    voiceOverEnabled,
    voiceOverMode,
    goal: studyGoal.trim(),
    modelPreference,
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
          "Combined file size exceeds 35 MB. Switch to 'Separate Sheets' or remove a file."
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
      className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-8"
    >
      {/* Step 1 Header & Segmented Input Switcher */}
      <div className="space-y-3 pb-5 border-b border-[#E4E7EC]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">01</span>
            <h2 className="text-sm font-semibold text-[#0F172A]">Add your German content</h2>
          </div>
          <p className="text-xs text-[#64748B] whitespace-nowrap">
            Up to {MAX_FILES} images or PDFs · 15 MB each
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Input mode"
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-full sm:w-auto"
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
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "file"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Files &amp; PDFs</span>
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
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "url"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Web Link</span>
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
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "text"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <TypeIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Paste Text</span>
          </button>
        </div>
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
                className={`flex flex-col items-center justify-center text-center rounded-lg border border-dashed px-5 ${
                  compact ? "py-8" : "py-10 sm:py-12"
                } transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                  isDragging
                    ? "border-[#1D4ED8] bg-[#EFF6FF]"
                    : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] hover:bg-[#F1F5F9]/60"
                }`}
              >
                <FileUp className="w-7 h-7 text-[#1D4ED8] mb-3" aria-hidden="true" />
                <p className="text-base font-medium text-[#0F172A]">
                  Tap or drop German worksheet photos or PDFs
                </p>
                <p className="mt-1.5 text-sm text-[#64748B] max-w-md">
                  Select multiple textbook pages, handouts, or scans at once (up to {MAX_FILES}{" "}
                  files).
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] bg-white border border-[#BFDBFE] hover:bg-[#EFF6FF] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add More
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

                      <div className="flex items-center gap-0.5 shrink-0">
                        {queuedFiles.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveFile(idx, -1)}
                              disabled={isAnalyzing || idx === 0}
                              aria-label={`Move ${item.file.name} up`}
                              className="p-2 text-[#64748B] hover:text-[#0F172A] disabled:text-[#CBD5E1] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveFile(idx, 1)}
                              disabled={isAnalyzing || idx === queuedFiles.length - 1}
                              aria-label={`Move ${item.file.name} down`}
                              className="p-2 text-[#64748B] hover:text-[#0F172A] disabled:text-[#CBD5E1] rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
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
                          className="p-2 text-[#64748B] hover:text-[#DC2626] rounded-md transition-colors cursor-pointer disabled:opacity-50"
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
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A]">
                      Multi-document output mode
                    </span>
                    <span className="block text-xs text-[#64748B] mt-0.5">
                      {multiFileMode === "combined"
                        ? "Merge all pages into one ordered bilingual study sheet."
                        : "Analyze each file individually and save separate sheets in Recent."}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg shrink-0">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => setMultiFileMode("combined")}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        multiFileMode === "combined"
                          ? "bg-white text-[#0F172A] shadow-xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      Combine Sheet
                    </button>
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => setMultiFileMode("separate")}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        multiFileMode === "separate"
                          ? "bg-white text-[#0F172A] shadow-xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      Separate Sheets
                    </button>
                  </div>
                </div>

                {multiFileMode === "combined" && queuedFiles.length > 2 && (
                  <p className="text-xs text-[#1D4ED8] pt-2 border-t border-[#E4E7EC]">
                    Smart batching active: your {queuedFiles.length} pages are processed 2 at a
                    time and merged into one study sheet for fast, timeout-free results.
                  </p>
                )}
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
              rows={compact ? 5 : 6}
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

        {/* Step 2: Agent Deliverables & Free AI Engine */}
        <div className="pt-5 border-t border-[#E4E7EC] space-y-5">
          <div className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">02</span>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Choose what the agent creates (DE · EN · മലയാളം)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center gap-3 px-3.5 py-3 min-h-[54px] rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 text-left">
                <span className="w-4 h-4 rounded flex items-center justify-center bg-[#1D4ED8] text-white shrink-0">
                  <Check className="w-3 h-3" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#0F172A] truncate">
                    Study Materials &amp; Q&amp;A
                  </span>
                  <span className="block text-[11px] text-[#475569] truncate">
                    German, English &amp; Malayalam cards
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={isAnalyzing}
                aria-pressed={includeQuizzes}
                onClick={() => setIncludeQuizzes((prev) => !prev)}
                className={`flex items-center gap-3 px-3.5 py-3 min-h-[54px] rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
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
                    DE · EN · ML MCQs &amp; explanations
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={isAnalyzing}
                aria-pressed={includeExamPaper}
                onClick={() => setIncludeExamPaper((prev) => !prev)}
                className={`flex items-center gap-3 px-3.5 py-3 min-h-[54px] rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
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
                    3-part DE · EN · ML paper &amp; key
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={isAnalyzing}
                aria-pressed={includePresentationDeck}
                onClick={() => setIncludePresentationDeck((prev) => !prev)}
                className={`flex items-center gap-3 px-3.5 py-3 min-h-[54px] rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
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
                    16:9 trilingual deck + PDF export
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Optional Voice-Over Tutor Selector */}
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E4E7EC] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Headphones
                  className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#0F172A]">
                    Voice-Over Audio Explanations (Optional)
                  </span>
                  <span className="block text-[11px] text-[#64748B] mt-0.5">
                    Spoken explanations of content &amp; Q&amp;A in German and English.
                  </span>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={voiceOverEnabled}
                aria-label="Enable Voice-Over Audio Explanations"
                disabled={isAnalyzing}
                onClick={() => setVoiceOverEnabled((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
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

            {voiceOverEnabled && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#E4E7EC]">
                <span className="text-[11px] font-medium text-[#475569]">
                  Default narration language
                </span>
                <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
                  {(
                    [
                      { id: "bilingual", label: "DE + EN" },
                      { id: "de", label: "Deutsch" },
                      { id: "en", label: "English" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => setVoiceOverMode(opt.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        voiceOverMode === opt.id
                          ? "bg-white text-[#0F172A] shadow-xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Free AI Model Pool Selector */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155]">
                <Cpu className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                Free AI Model Pool
              </span>
              <span className="text-[11px] text-[#64748B]">
                Automatically switches free models if one is busy
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Free AI model selection"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              {FREE_MODEL_OPTIONS.map((opt) => {
                const selected = modelPreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isAnalyzing}
                    onClick={() => setModelPreference(opt.id)}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                      selected
                        ? "border-[#1D4ED8] bg-[#EFF6FF]/70"
                        : "border-[#E4E7EC] bg-[#F8FAFC] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className={`block text-xs font-semibold ${
                        selected ? "text-[#1D4ED8]" : "text-[#0F172A]"
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-[#64748B] mt-0.5 truncate">
                      {opt.caption}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Study Focus */}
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
              placeholder="e.g., Goethe B1 exam prep, focus on dative verbs and comprehension"
              className="w-full h-11 px-3.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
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
              <span className="font-semibold">Agent Notice: </span>
              <span>{displayedError}</span>
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#64748B] leading-relaxed">
            Live step-by-step execution trace with one-click PDF &amp; PPTX downloads.
          </p>

          <button
            type="submit"
            disabled={isAnalyzing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] disabled:bg-[#94A3B8] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[260px]">
                  {analysisStatus || "Running Study Agent..."}
                </span>
              </>
            ) : (
              <>
                <span>
                  {activeTab === "file" && queuedFiles.length > 1
                    ? `Run Agent on ${queuedFiles.length} Documents`
                    : "Run Study Agent"}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Instant Sample Library (when not compact) */}
      {!compact && (
        <div className="mt-8 pt-6 border-t border-[#E4E7EC]">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Or test immediately with a German study passage
            </h2>
            <span className="text-xs text-[#64748B] whitespace-nowrap">
              Instant free AI demo
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
