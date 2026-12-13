import { GoogleGenAI, ThinkingLevel, Type, type Schema } from "@google/genai";

// All available free-tier Gemini models in priority order:
// 1. gemini-3.5-flash-lite: ultra-fast multimodal + JSON + urlContext (~1-4s, prevents 504 timeouts)
// 2. gemini-4-hydrogen: deeper Gemini 4 free-tier model (configured with ThinkingLevel.LOW for fast latency)
export const FREE_MODELS = {
  FLASH_LITE: "gemini-3.5-flash-lite",
  HYDROGEN: "gemini-4-hydrogen",
} as const;

export type FreeModelPreference = "auto" | "gemini-3.5-flash-lite" | "gemini-4-hydrogen";

export const MODEL_NAME = FREE_MODELS.FLASH_LITE;
export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
export const MAX_FILES = 6;
export const MAX_TOTAL_BYTES = 35 * 1024 * 1024; // 35 MB combined per request
export const MAX_TEXT_CHARS = 20000;
export const MAX_GOAL_CHARS = 300;

export const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export interface NormalizedUploadedFile {
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
}

export class RequestValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "RequestValidationError";
  }
}

export const studyMaterialSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description:
        "Concise German title of the educational material (with brief English subtitle if helpful).",
    },
    cefrLevel: {
      type: Type.STRING,
      description: "Detected CEFR German proficiency level: A1, A2, B1, B2, C1, or C2.",
    },
    summaryDe: {
      type: Type.STRING,
      description: "A concise 1-2 sentence overview of the topic written in clear German.",
    },
    summaryEn: {
      type: Type.STRING,
      description: "English translation of the concise overview.",
    },
    summaryMl: {
      type: Type.STRING,
      description:
        "Natural, clear Malayalam (മലയാളം) translation of the concise overview written in Malayalam script.",
    },
    sections: {
      type: Type.ARRAY,
      description: "Logical study sections extracted from the source material.",
      items: {
        type: Type.OBJECT,
        properties: {
          germanText: {
            type: Type.STRING,
            description: "The original or faithfully extracted German text for this section.",
          },
          englishTranslation: {
            type: Type.STRING,
            description: "Accurate, natural English translation of germanText.",
          },
          malayalamTranslation: {
            type: Type.STRING,
            description:
              "Accurate, natural Malayalam (മലയാളം) translation of germanText written in Malayalam script.",
          },
          germanExplanation: {
            type: Type.STRING,
            description:
              "Clear, student-friendly explanation of the key concept or grammar in simple German.",
          },
          englishExplanation: {
            type: Type.STRING,
            description: "English meaning of the German explanation.",
          },
          malayalamExplanation: {
            type: Type.STRING,
            description:
              "Clear, student-friendly Malayalam (മലയാളം) meaning of the explanation written in Malayalam script.",
          },
          keyVocabulary: {
            type: Type.ARRAY,
            description:
              "2 to 4 notable German words or expressions from this section with English and Malayalam meanings and brief grammar notes (e.g. article/plural or verb tense).",
            items: {
              type: Type.OBJECT,
              properties: {
                termDe: { type: Type.STRING },
                termEn: { type: Type.STRING },
                termMl: {
                  type: Type.STRING,
                  description: "Malayalam (മലയാളം) meaning of the German term.",
                },
                note: { type: Type.STRING },
              },
              required: ["termDe", "termEn", "termMl", "note"],
            },
          },
        },
        required: [
          "germanText",
          "englishTranslation",
          "malayalamTranslation",
          "germanExplanation",
          "englishExplanation",
          "malayalamExplanation",
          "keyVocabulary",
        ],
      },
    },
    qaList: {
      type: Type.ARRAY,
      description:
        "3 to 6 comprehension questions and model answers in German, English, and Malayalam.",
      items: {
        type: Type.OBJECT,
        properties: {
          questionDe: { type: Type.STRING },
          questionEn: { type: Type.STRING },
          questionMl: {
            type: Type.STRING,
            description: "Malayalam (മലയാളം) translation of the question.",
          },
          answerDe: { type: Type.STRING },
          answerEn: { type: Type.STRING },
          answerMl: {
            type: Type.STRING,
            description: "Malayalam (മലയാളം) translation of the model answer.",
          },
        },
        required: [
          "questionDe",
          "questionEn",
          "questionMl",
          "answerDe",
          "answerEn",
          "answerMl",
        ],
      },
    },
  },
  required: ["title", "cefrLevel", "summaryDe", "summaryEn", "summaryMl", "sections", "qaList"],
};

export const assessmentSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    quizList: {
      type: Type.ARRAY,
      description:
        "5 to 6 multiple-choice quiz questions directly based on the source content, vocabulary, and grammar in German, English, and Malayalam.",
      items: {
        type: Type.OBJECT,
        properties: {
          questionDe: { type: Type.STRING },
          questionEn: { type: Type.STRING },
          questionMl: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            description:
              "Exactly 4 concise answer choices in German with English and Malayalam translations.",
            items: {
              type: Type.OBJECT,
              properties: {
                textDe: { type: Type.STRING },
                textEn: { type: Type.STRING },
                textMl: { type: Type.STRING },
              },
              required: ["textDe", "textEn", "textMl"],
            },
          },
          correctIndex: {
            type: Type.INTEGER,
            description: "Zero-based index (0, 1, 2, or 3) of the single correct option.",
          },
          explanationDe: {
            type: Type.STRING,
            description: "Brief explanation in German of why the correct choice is right.",
          },
          explanationEn: {
            type: Type.STRING,
            description: "English translation of the quiz answer explanation.",
          },
          explanationMl: {
            type: Type.STRING,
            description: "Malayalam (മലയാളം) translation of the quiz answer explanation.",
          },
        },
        required: [
          "questionDe",
          "questionEn",
          "questionMl",
          "options",
          "correctIndex",
          "explanationDe",
          "explanationEn",
          "explanationMl",
        ],
      },
    },
    examPaper: {
      type: Type.OBJECT,
      description:
        "A complete structured German-English-Malayalam mock examination paper based strictly on the study content.",
      properties: {
        examTitleDe: { type: Type.STRING },
        examTitleEn: { type: Type.STRING },
        examTitleMl: { type: Type.STRING },
        instructionsDe: { type: Type.STRING },
        instructionsEn: { type: Type.STRING },
        instructionsMl: { type: Type.STRING },
        durationMinutes: { type: Type.INTEGER },
        totalMarks: { type: Type.INTEGER },
        parts: {
          type: Type.ARRAY,
          description:
            "3 exam sections: Part 1 Reading Comprehension (Leseverständnis), Part 2 Vocabulary & Grammar (Wortschatz & Grammatik), and Part 3 Written Response (Schriftlicher Ausdruck).",
          items: {
            type: Type.OBJECT,
            properties: {
              partTitleDe: { type: Type.STRING },
              partTitleEn: { type: Type.STRING },
              partTitleMl: { type: Type.STRING },
              instructionsDe: { type: Type.STRING },
              instructionsEn: { type: Type.STRING },
              instructionsMl: { type: Type.STRING },
              marks: { type: Type.INTEGER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    promptDe: { type: Type.STRING },
                    promptEn: { type: Type.STRING },
                    promptMl: { type: Type.STRING },
                    marks: { type: Type.INTEGER },
                    questionType: {
                      type: Type.STRING,
                      description:
                        "One of: short_answer, fill_blank, true_false, written_response",
                    },
                    modelAnswerDe: { type: Type.STRING },
                    modelAnswerEn: { type: Type.STRING },
                    modelAnswerMl: { type: Type.STRING },
                  },
                  required: [
                    "promptDe",
                    "promptEn",
                    "promptMl",
                    "marks",
                    "questionType",
                    "modelAnswerDe",
                    "modelAnswerEn",
                    "modelAnswerMl",
                  ],
                },
              },
            },
            required: [
              "partTitleDe",
              "partTitleEn",
              "partTitleMl",
              "instructionsDe",
              "instructionsEn",
              "instructionsMl",
              "marks",
              "questions",
            ],
          },
        },
      },
      required: [
        "examTitleDe",
        "examTitleEn",
        "examTitleMl",
        "instructionsDe",
        "instructionsEn",
        "instructionsMl",
        "durationMinutes",
        "totalMarks",
        "parts",
      ],
    },
  },
  required: ["quizList", "examPaper"],
};

export const presentationDeckSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    deckTitleDe: { type: Type.STRING },
    deckTitleEn: { type: Type.STRING },
    deckTitleMl: { type: Type.STRING },
    subtitleDe: { type: Type.STRING },
    subtitleEn: { type: Type.STRING },
    subtitleMl: { type: Type.STRING },
    slides: {
      type: Type.ARRAY,
      description:
        "7 to 12 concise, presentation-ready trilingual slides (German, English, Malayalam) covering overview, core study topics, key vocabulary, comprehension Q&A, quiz review, and exam prep.",
      items: {
        type: Type.OBJECT,
        properties: {
          slideNumber: { type: Type.INTEGER },
          category: {
            type: Type.STRING,
            description: "One of: overview, study, vocabulary, qa, quiz, exam, summary",
          },
          titleDe: { type: Type.STRING },
          titleEn: { type: Type.STRING },
          titleMl: { type: Type.STRING },
          bulletsDe: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "3 to 4 crisp German bullet points (max 18 words each).",
          },
          bulletsEn: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Matching 3 to 4 concise English bullet points.",
          },
          bulletsMl: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Matching 3 to 4 concise Malayalam (മലയാളം) bullet points.",
          },
          takeawayDe: {
            type: Type.STRING,
            description: "One-line German key takeaway or grammar tip.",
          },
          takeawayEn: {
            type: Type.STRING,
            description: "Matching one-line English takeaway.",
          },
          takeawayMl: {
            type: Type.STRING,
            description: "Matching one-line Malayalam (മലയാളം) takeaway.",
          },
          speakerNotes: {
            type: Type.STRING,
            description: "Brief bilingual German & English presenter notes (2-3 sentences).",
          },
        },
        required: [
          "slideNumber",
          "category",
          "titleDe",
          "titleEn",
          "titleMl",
          "bulletsDe",
          "bulletsEn",
          "bulletsMl",
          "takeawayDe",
          "takeawayEn",
          "takeawayMl",
          "speakerNotes",
        ],
      },
    },
  },
  required: [
    "deckTitleDe",
    "deckTitleEn",
    "deckTitleMl",
    "subtitleDe",
    "subtitleEn",
    "subtitleMl",
    "slides",
  ],
};

const DECK_AGENT_INSTRUCTION = `You are a trilingual German–English–Malayalam Educational Presentation Design Agent.
Given structured study material (plus optional quiz and exam questions):
1. Distill the material into 7 to 10 crisp, scannable widescreen presentation slides.
2. EVERY slide MUST contain paired German, English, AND natural Malayalam (മലയാളം) content (titleDe + titleEn + titleMl, bulletsDe + bulletsEn + bulletsMl, takeawayDe + takeawayEn + takeawayMl).
3. Keep bullets short and slide-friendly (3 to 4 concise points per language, under 18 words each) — never dump long paragraphs onto slides.
4. Cover: (a) Lesson Overview, (b) Core Study Concepts (1 slide per major section), (c) Essential Vocabulary & Grammar, (d) Key Comprehension Q&A, (e) Practice Quiz / Exam Prep Highlights, and (f) Final Review Summary.
5. Add practical bilingual (German + English) speakerNotes for teachers or self-study revision.`;

const STUDY_AGENT_INSTRUCTION = `You are a trilingual German–English–Malayalam Educational Study Agent.
Given German educational material (one or more worksheet photos, PDF documents, web articles, or passages):
1. Accurately extract and preserve the German content, organizing it into logical, digestible study sections (2 to 6 sections for a single document, or up to 10 sections when synthesizing multiple pages or documents in order).
2. Detect the CEFR proficiency level (A1, A2, B1, B2, C1, or C2) accurately.
3. For EVERY section, provide complete German, English, AND Malayalam (മലയാളം) blocks:
   - germanText: faithful German passage/excerpt
   - germanExplanation: clear, pedagogical explanation in simpler German covering meaning, context, or notable grammar
   - englishTranslation: natural English translation of germanText
   - englishExplanation: clear English equivalent of germanExplanation
   - malayalamTranslation: accurate, natural Malayalam (മലയാളം) translation of germanText in native Malayalam Unicode script
   - malayalamExplanation: clear, student-friendly Malayalam (മലയാളം) explanation matching germanExplanation
   - keyVocabulary: 2 to 4 important terms with English meaning (termEn), Malayalam meaning (termMl), and brief grammar note
4. Create 3 to 6 comprehension Q&A pairs in German, English, AND Malayalam (questionDe/En/Ml and answerDe/En/Ml) so students can self-test understanding across the full material.
If the source contains mixed languages or English instructions around German content, focus the German blocks on the German educational material and ensure German, English, and Malayalam sections are thoroughly completed.`;

const ASSESSMENT_AGENT_INSTRUCTION = `You are a trilingual German–English–Malayalam Examination & Quiz Authoring Agent.
Given extracted study material and an optional student exam goal:
1. Author 5 to 6 high-quality multiple-choice quiz questions (quizList) grounded strictly in the material's facts, vocabulary, and grammar.
   - Every question, option, and explanation MUST have German, English, AND natural Malayalam (മലയാളം) versions.
   - Keep each option concise (a short phrase or brief sentence, never revealing hints or whether it is correct inside the option text).
   - Vary correctIndex across 0, 1, 2, and 3.
2. Author a complete, realistic, print-ready Trilingual Exam Question Paper (examPaper) calibrated to the material's CEFR level:
   - Include 3 distinct parts, each with German, English, AND Malayalam titles, instructions, mark totals, questions, and trilingual model answers (marking scheme):
     * Part 1: Leseverständnis / Reading Comprehension (3–4 short-answer or true/false justification questions)
     * Part 2: Wortschatz & Grammatik / Vocabulary & Grammar (3–4 fill-in-the-blank or sentence transformation items using exact terms/grammar from the material)
     * Part 3: Schriftlicher Ausdruck / Written Response (1–2 structured short paragraph / essay prompts tied to the topic, with sample high-scoring model responses in German, English, and Malayalam)
   - Ensure the sum of question marks inside each part equals part.marks, and the sum of part.marks equals examPaper.totalMarks.`;

const BASE_STUDY_PROMPT =
  "Analyze this German educational content. Break it into logical sections, explain each concept clearly in German, and provide both the English and natural Malayalam (മലയാളം) translations and explanations directly beneath each German block. Also extract key vocabulary (DE + EN + ML) and generate trilingual comprehension Q&A in German, English, and Malayalam.";

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets (or Vercel Environment Variables)."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    normalized === "localhost" ||
    normalized === "0.0.0.0" ||
    normalized === "::1" ||
    normalized === "metadata.google.internal" ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal") ||
    normalized.endsWith(".localhost")
  ) {
    return true;
  }

  const ipv4Match = normalized.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  if (
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  ) {
    return true;
  }

  return false;
}

export function validatePublicUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new RequestValidationError("Please enter a valid web URL (up to 2,048 characters).");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new RequestValidationError(
      "Invalid URL format. Include https:// at the beginning of the link."
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new RequestValidationError("Only http:// and https:// web links are supported.");
  }

  if (parsed.username || parsed.password) {
    throw new RequestValidationError("URLs with embedded credentials are not supported.");
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new RequestValidationError("Local or private network URLs cannot be analyzed.");
  }

  return parsed.toString();
}

function parseJsonResponse(rawText: string | undefined): Record<string, unknown> {
  if (!rawText || !rawText.trim()) {
    throw new Error("The analyzer returned an empty response. Please try again.");
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(cleaned) as Record<string, unknown>;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const status = (error as { status?: number })?.status;
      const isTransient = status === 503 || status === 500 || status === 502;
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  throw lastError;
}

export function formatApiError(error: unknown): { status: number; message: string } {
  if (error instanceof RequestValidationError) {
    return { status: 400, message: error.message };
  }

  const errObj = error as { status?: number; message?: string };
  const rawMessage = errObj?.message || "Unexpected error while analyzing content.";
  const status = errObj?.status;

  if (
    status === 403 ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("GEMINI_API_KEY")
  ) {
    return {
      status: 403,
      message:
        "Unable to authenticate with Gemini. Please verify your GEMINI_API_KEY in Settings > Secrets (or Vercel Environment Variables).",
    };
  }

  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "API rate limit or quota reached. Please wait a moment and try again, or check your API key tier.",
    };
  }

  if (status === 400) {
    return {
      status: 400,
      message: `The input could not be processed: ${rawMessage}`,
    };
  }

  return {
    status: 500,
    message: rawMessage,
  };
}

function sanitizeGoal(goal?: string): string {
  if (!goal || typeof goal !== "string") return "";
  return goal.replace(/[\r\n]+/g, " ").trim().slice(0, MAX_GOAL_CHARS);
}

function sanitizeModelPreference(pref?: string): FreeModelPreference {
  if (pref === FREE_MODELS.FLASH_LITE || pref === FREE_MODELS.HYDROGEN || pref === "auto") {
    return pref;
  }
  return "auto";
}

function getOrderedFreeModels(preference: FreeModelPreference): string[] {
  if (preference === FREE_MODELS.HYDROGEN) {
    return [FREE_MODELS.HYDROGEN, FREE_MODELS.FLASH_LITE];
  }
  return [FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
}

function getModelThinkingConfig(model: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  // gemini-4-hydrogen defaults to ThinkingLevel.HIGH which can exceed 60s on large multimodal inputs.
  // ThinkingLevel.LOW keeps it fast and well within serverless time limits.
  if (model === FREE_MODELS.HYDROGEN) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
          (err as { status?: number }).status = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runWithFreeModelPool<T extends Record<string, unknown>>(
  preference: FreeModelPreference,
  executor: (model: string) => Promise<T>,
  perModelTimeoutMs = 44000
): Promise<T & { _meta: { modelUsed: string; attemptedModels: string[]; fallbackUsed: boolean } }> {
  const models = getOrderedFreeModels(preference);
  const attemptedModels: string[] = [];
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    attemptedModels.push(model);
    try {
      const result = await runWithTimeout(
        executor(model),
        i === 0 && models.length > 1 ? Math.min(perModelTimeoutMs, 36000) : perModelTimeoutMs,
        model
      );
      return {
        ...result,
        _meta: {
          modelUsed: model,
          attemptedModels,
          fallbackUsed: i > 0,
        },
      };
    } catch (error: unknown) {
      lastError = error;
      if (error instanceof RequestValidationError) {
        throw error;
      }
      const status = (error as { status?: number })?.status;
      const msg = error instanceof Error ? error.message : "";
      const isAuthFailure =
        status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID");
      if (isAuthFailure || i === models.length - 1) {
        throw error;
      }
      // Automatically fail over to the next free Gemini model in the pool
    }
  }

  throw lastError;
}

export async function analyzeEducationalInput(params: {
  files?: NormalizedUploadedFile[];
  url?: string;
  text?: string;
  goal?: string;
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  const files = params.files ?? [];
  const rawUrl = params.url?.trim() ?? "";
  const rawText = params.text?.trim() ?? "";
  const safeGoal = sanitizeGoal(params.goal);
  const modelPref = sanitizeModelPreference(params.modelPreference);

  if (files.length === 0 && !rawUrl && !rawText) {
    throw new RequestValidationError(
      "Please provide one or more images or PDF documents, a web URL, or German text to analyze."
    );
  }

  const ai = getAiClient();
  const goalAddendum = safeGoal ? `\n\nStudent Study / Exam Focus: ${safeGoal}` : "";

  if (files.length > 0) {
    if (files.length > MAX_FILES) {
      throw new RequestValidationError(`You can analyze up to ${MAX_FILES} documents at once.`);
    }

    let totalBytes = 0;
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.mimeType)) {
        throw new RequestValidationError(
          `Unsupported file type for "${file.name}". Please upload JPEG, PNG, WebP, GIF, or PDF files.`
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        throw new RequestValidationError(
          `"${file.name}" exceeds the 15 MB per-file upload limit.`
        );
      }
      totalBytes += file.size;
    }

    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new RequestValidationError(
        "Combined file size exceeds 35 MB. Remove a file or analyze them as separate study sheets."
      );
    }

    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
      {
        text:
          (files.length > 1
            ? `${BASE_STUDY_PROMPT}\n\nYou are receiving ${files.length} German educational documents/pages in sequence. Read all ${files.length} documents in order and synthesize them into one cohesive bilingual study sheet covering all documents.`
            : BASE_STUDY_PROMPT) + goalAddendum,
      },
    ];

    files.forEach((file, idx) => {
      if (files.length > 1) {
        const safeName = file.name.replace(/[\r\n]/g, " ").slice(0, 120);
        parts.push({ text: `Document ${idx + 1} of ${files.length} (${safeName}):` });
      }
      parts.push({
        inlineData: {
          data: file.base64Data,
          mimeType: file.mimeType,
        },
      });
    });

    return runWithFreeModelPool(modelPref, async (model) => {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction: STUDY_AGENT_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: studyMaterialSchema,
            ...getModelThinkingConfig(model),
          },
        })
      );
      return parseJsonResponse(response.text);
    });
  }

  if (rawUrl) {
    const safeUrl = validatePublicUrl(rawUrl);

    return runWithFreeModelPool(modelPref, async (model) => {
      try {
        const response = await withRetry(() =>
          ai.models.generateContent({
            model,
            contents: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nAnalyze the German educational content at this URL: ${safeUrl}`,
            config: {
              systemInstruction: STUDY_AGENT_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: studyMaterialSchema,
              tools: [{ urlContext: {} }],
              ...getModelThinkingConfig(model),
            },
          })
        );

        return parseJsonResponse(response.text);
      } catch (urlStepErr: unknown) {
        const status = (urlStepErr as { status?: number })?.status;
        if (status !== 400) {
          throw urlStepErr;
        }

        const extracted = await withRetry(() =>
          ai.models.generateContent({
            model,
            contents: `Read the German educational article or study page at ${safeUrl} and extract the full German title and main German educational text accurately without summarizing away key details.`,
            config: {
              tools: [{ urlContext: {} }],
              ...getModelThinkingConfig(model),
            },
          })
        );

        const extractedText = extracted.text?.trim();
        if (!extractedText) {
          throw new Error(
            "Could not retrieve readable text from that URL. Try pasting the text or uploading a screenshot/PDF."
          );
        }

        const structured = await withRetry(() =>
          ai.models.generateContent({
            model,
            contents: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nSource URL: ${safeUrl}\n\nExtracted Content:\n${extractedText}`,
            config: {
              systemInstruction: STUDY_AGENT_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: studyMaterialSchema,
              ...getModelThinkingConfig(model),
            },
          })
        );

        return parseJsonResponse(structured.text);
      }
    });
  }

  if (rawText.length > MAX_TEXT_CHARS) {
    throw new RequestValidationError(
      `Text passage is too long (${rawText.length.toLocaleString()} characters). Please keep passages under ${MAX_TEXT_CHARS.toLocaleString()} characters.`
    );
  }

  return runWithFreeModelPool(modelPref, async (model) => {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model,
        contents: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nGerman Passage:\n${rawText}`,
        config: {
          systemInstruction: STUDY_AGENT_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: studyMaterialSchema,
          ...getModelThinkingConfig(model),
        },
      })
    );
    return parseJsonResponse(response.text);
  });
}

export async function generateBilingualAssessments(params: {
  title: string;
  cefrLevel: string;
  sections: Array<{
    germanText: string;
    englishTranslation: string;
    germanExplanation?: string;
    keyVocabulary?: Array<{ termDe: string; termEn: string; note?: string }>;
  }>;
  goal?: string;
  variationSeed?: string;
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  if (!params.title || !Array.isArray(params.sections) || params.sections.length === 0) {
    throw new RequestValidationError(
      "Study material sections are required to generate quizzes and exam question papers."
    );
  }

  const ai = getAiClient();
  const safeGoal = sanitizeGoal(params.goal);
  const modelPref = sanitizeModelPreference(params.modelPreference);

  const condensedContext = params.sections
    .slice(0, 12)
    .map((sec, idx) => {
      const vocab = (sec.keyVocabulary ?? [])
        .map((v) => `${v.termDe} (${v.termEn})`)
        .join(", ");
      return [
        `Section ${idx + 1}:`,
        `DE: ${sec.germanText.slice(0, 1500)}`,
        `EN: ${sec.englishTranslation.slice(0, 1500)}`,
        sec.germanExplanation ? `Explanation DE: ${sec.germanExplanation.slice(0, 800)}` : "",
        vocab ? `Vocabulary: ${vocab}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const prompt = [
    `Create both a bilingual multiple-choice Quiz (quizList) and a structured Bilingual Exam Question Paper (examPaper) based strictly on the study material below.`,
    `Title: ${params.title.slice(0, 200)}`,
    `Detected CEFR Level: ${params.cefrLevel.slice(0, 10)}`,
    safeGoal ? `Student Exam / Study Focus: ${safeGoal}` : "",
    params.variationSeed
      ? `Generate a fresh, distinct set of questions different from prior attempts (request variation: ${params.variationSeed.slice(0, 40)}).`
      : "",
    "",
    "Extracted Study Content:",
    condensedContext,
  ]
    .filter(Boolean)
    .join("\n");

  return runWithFreeModelPool(modelPref, async (model) => {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: ASSESSMENT_AGENT_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: assessmentSchema,
          ...getModelThinkingConfig(model),
        },
      })
    );
    return parseJsonResponse(response.text);
  });
}

export async function generateBilingualPresentationDeck(params: {
  title: string;
  cefrLevel: string;
  summaryDe?: string;
  summaryEn?: string;
  sections: Array<{
    germanText: string;
    englishTranslation: string;
    germanExplanation?: string;
    keyVocabulary?: Array<{ termDe: string; termEn: string; note?: string }>;
  }>;
  qaCount?: number;
  quizCount?: number;
  examTitleDe?: string;
  examTotalMarks?: number;
  goal?: string;
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  if (!params.title || !Array.isArray(params.sections) || params.sections.length === 0) {
    throw new RequestValidationError(
      "Study material sections are required to author a bilingual presentation deck."
    );
  }

  const ai = getAiClient();
  const safeGoal = sanitizeGoal(params.goal);
  const modelPref = sanitizeModelPreference(params.modelPreference);

  const condensedSections = params.sections
    .slice(0, 10)
    .map((sec, idx) => {
      const vocab = (sec.keyVocabulary ?? [])
        .map((v) => `${v.termDe} = ${v.termEn}`)
        .join("; ");
      return [
        `Section ${idx + 1}:`,
        `DE: ${sec.germanText.slice(0, 900)}`,
        `EN: ${sec.englishTranslation.slice(0, 900)}`,
        sec.germanExplanation ? `Note DE: ${sec.germanExplanation.slice(0, 500)}` : "",
        vocab ? `Vocab: ${vocab}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const prompt = [
    "Design a clean bilingual German-English presentation slide deck based strictly on the educational content below.",
    `Title: ${params.title.slice(0, 200)}`,
    `CEFR Level: ${params.cefrLevel.slice(0, 10)}`,
    params.summaryDe ? `Summary DE: ${params.summaryDe.slice(0, 400)}` : "",
    params.summaryEn ? `Summary EN: ${params.summaryEn.slice(0, 400)}` : "",
    safeGoal ? `Exam / Study Focus: ${safeGoal}` : "",
    params.qaCount ? `Includes ${params.qaCount} comprehension Q&A items.` : "",
    params.quizCount ? `Includes ${params.quizCount} multiple-choice quiz questions.` : "",
    params.examTitleDe
      ? `Includes Exam Paper: ${params.examTitleDe.slice(0, 160)} (${params.examTotalMarks ?? 30} marks).`
      : "",
    "",
    "Study Material:",
    condensedSections,
  ]
    .filter(Boolean)
    .join("\n");

  return runWithFreeModelPool(modelPref, async (model) => {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: DECK_AGENT_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: presentationDeckSchema,
          ...getModelThinkingConfig(model),
        },
      })
    );
    return parseJsonResponse(response.text);
  });
}
