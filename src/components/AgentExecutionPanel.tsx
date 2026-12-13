import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  RefreshCw,
} from "lucide-react";
import type { AgentExecutionEntry } from "../types/study";

interface AgentExecutionPanelProps {
  entries: AgentExecutionEntry[];
  isRunning: boolean;
  defaultExpanded?: boolean;
  onRetry?: () => void;
}

function formatDuration(ms?: number): string {
  if (ms === undefined || ms < 0) return "";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function AgentExecutionPanel({
  entries,
  isRunning,
  defaultExpanded = true,
  onRetry,
}: AgentExecutionPanelProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [openDetails, setOpenDetails] = useState<Record<string, boolean>>({});

  const completedCount = entries.filter((e) => e.status === "completed").length;
  const skippedCount = entries.filter((e) => e.status === "skipped").length;
  const errorCount = entries.filter((e) => e.status === "error").length;

  // Auto-expand while live agents are running or when an error needs attention
  useEffect(() => {
    if (isRunning || errorCount > 0) {
      setIsExpanded(true);
    }
  }, [isRunning, errorCount]);

  // Respect explicit defaultExpanded changes when switching sessions
  useEffect(() => {
    if (!isRunning && errorCount === 0) {
      setIsExpanded(defaultExpanded);
    }
  }, [defaultExpanded, isRunning, errorCount]);

  if (entries.length === 0) return null;

  const finishedCount = completedCount + skippedCount;
  const progressPercent = Math.min(
    100,
    Math.round(((finishedCount + errorCount) / Math.max(1, entries.length)) * 100)
  );
  const totalDurationMs = entries.reduce((sum, entry) => sum + (entry.durationMs ?? 0), 0);

  // Collect unique AI models used across steps for the concise subtitle
  const aiModelsUsed = Array.from(
    new Set(
      entries
        .map((e) => e.modelOrEngine)
        .filter((m) => m.toLowerCase().includes("gemini"))
    )
  );

  const toggleDetail = (id: string) => {
    setOpenDetails((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <section
      id="agent-execution"
      aria-live="polite"
      aria-label="Live agent execution log"
      className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden no-print"
    >
      {/* Header Row */}
      <div className="px-4 py-4 sm:px-6 flex items-start sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A]">Agent Execution Trace</h2>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                isRunning
                  ? "text-[#1D4ED8]"
                  : errorCount > 0
                  ? "text-[#DC2626]"
                  : "text-[#059669]"
              }`}
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Executing</span>
                </>
              ) : errorCount > 0 ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Needs attention</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Complete</span>
                </>
              )}
            </span>
          </div>

          <p className="text-xs text-[#64748B] font-mono tabular-nums truncate">
            {completedCount}/{entries.length} steps
            {totalDurationMs > 0 ? ` · ${formatDuration(totalDurationMs)}` : ""}
            {aiModelsUsed.length > 0 ? ` · ${aiModelsUsed[0]}` : " · Free Gemini Pool"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E4E7EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isExpanded ? (
            <>
              <span>Hide</span>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Trace ({entries.length})</span>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>

      {/* Slim Progress Bar */}
      <div className="h-1 w-full bg-[#F1F5F9] overflow-hidden" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
        <div
          className={`h-full transition-all duration-300 ${
            errorCount > 0 && !isRunning
              ? "bg-[#DC2626]"
              : isRunning
              ? "bg-[#1D4ED8]"
              : "bg-[#059669]"
          }`}
          style={{ width: `${Math.max(isRunning ? 15 : 0, progressPercent)}%` }}
        />
      </div>

      {/* Execution Steps Timeline */}
      {isExpanded && (
        <>
          <ol className="divide-y divide-[#F1F5F9]">
            {entries.map((entry, idx) => {
              const isStepRunning = entry.status === "running";
              const isStepDone = entry.status === "completed";
              const isStepError = entry.status === "error";
              const isStepSkipped = entry.status === "skipped";
              const hasDetails = Boolean(entry.details && entry.details.length > 0);
              const detailOpen = Boolean(openDetails[entry.id]);

              return (
                <li
                  key={entry.id}
                  className={`px-4 py-3.5 sm:px-6 transition-colors ${
                    isStepRunning
                      ? "bg-[#EFF6FF]/40"
                      : isStepError
                      ? "bg-[#FEF2F2]/40"
                      : "bg-white"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Step Status Icon */}
                    <div
                      className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                        isStepDone
                          ? "bg-[#ECFDF5] border-[#6EE7B7] text-[#059669]"
                          : isStepRunning
                          ? "bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]"
                          : isStepError
                          ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626]"
                          : "bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]"
                      }`}
                    >
                      {isStepDone ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : isStepRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : isStepError ? (
                        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </div>

                    {/* Step Content */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-mono text-xs tabular-nums text-[#94A3B8] shrink-0">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="text-sm font-semibold text-[#0F172A] truncate">
                            {entry.agentName}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#64748B] shrink-0">
                          <span className="hidden sm:inline">{formatTime(entry.timestamp)}</span>
                          {entry.durationMs !== undefined && (
                            <>
                              <span className="hidden sm:inline" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#0F172A] font-medium">
                                {formatDuration(entry.durationMs)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-[#64748B]">{entry.action}</p>

                      <div className="space-y-0.5 pt-0.5 text-xs">
                        <p className="font-mono text-[11px] text-[#1D4ED8] break-words">
                          {entry.modelOrEngine}
                        </p>
                        <p
                          className={
                            isStepError
                              ? "text-[#991B1B] leading-relaxed"
                              : isStepSkipped
                              ? "text-[#94A3B8] leading-relaxed"
                              : "text-[#334155] leading-relaxed"
                          }
                        >
                          {entry.summary}
                        </p>
                      </div>

                      {hasDetails && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => toggleDetail(entry.id)}
                            aria-expanded={detailOpen}
                            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 cursor-pointer"
                          >
                            {detailOpen
                              ? "Hide step output"
                              : `View step output (${entry.details!.length})`}
                          </button>

                          {detailOpen && (
                            <ul className="mt-2 space-y-1 pl-3 border-t border-[#F1F5F9] pt-2 text-xs text-[#475569] font-mono">
                              {entry.details!.map((line, dIdx) => (
                                <li
                                  key={`${entry.id}-d-${dIdx}`}
                                  className="leading-relaxed break-words"
                                >
                                  {line}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* 1-Tap Recovery Footer when a step errors */}
          {errorCount > 0 && !isRunning && onRetry && (
            <div className="px-4 py-3 sm:px-6 bg-[#FEF2F2]/60 border-t border-[#FECACA] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#991B1B]">
                Retry automatically uses the free Gemini failover pool.
              </span>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry Now
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
