import { GoogleGenAI } from "@google/genai";

// Free-tier Gemini models in priority order:
// 1. gemini-3.1-flash-lite: ultra-fast (~0.6-3s) multimodal + JSON + Malayalam + url_context
// 2. gemini-3.5-flash-lite: fast secondary free-tier model (~1-9s)
// 3. gemini-4-hydrogen: deeper Gemini 4 free-tier model (thinking_level: "low" on Interactions API)
export const FREE_MODELS = {
  FLASH_LITE_31: "gemini-3.1-flash-lite",
  FLASH_LITE: "gemini-3.5-flash-lite",
  HYDROGEN: "gemini-4-hydrogen",
} as const;

export type FreeModelPreference =
  | "auto"
  | "gemini-3.1-flash-lite"
  | "gemini-3.5-flash-lite"
  | "gemini-4-hydrogen";

export const MODEL_NAME = FREE_MODELS.FLASH_LITE_31;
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

type JsonSchema = Record<string, unknown>;

// --- Fast Bilingual (DE + EN) Schemas ---
// Splitting DE+EN extraction from Malayalam localization prevents Malayalam Unicode
// token bloat from pushing a single serverless call past timeout limits.

const studyMaterialSchema: JsonSchema = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description:
        "Concise German title of the educational material (with brief English subtitle if helpful).",
    },
    cefrLevel: {
      type: "string",
      description: "Detected CEFR German proficiency level: A1, A2, B1, B2, C1, or C2.",
    },
    summaryDe: {
      type: "string",
      description: "A concise 1-2 sentence overview of the topic written in clear German.",
    },
    summaryEn: {
      type: "string",
      description: "English translation of the concise overview.",
    },
    sections: {
      type: "array",
      description: "Logical study sections extracted from the source material.",
      items: {
        type: "object",
        properties: {
          germanText: {
            type: "string",
            description: "The original or faithfully extracted German text for this section.",
          },
          englishTranslation: {
            type: "string",
            description: "Accurate, natural English translation of germanText.",
          },
          germanExplanation: {
            type: "string",
            description:
              "Clear, student-friendly 1-2 sentence explanation of the key concept or grammar in simple German.",
          },
          englishExplanation: {
            type: "string",
            description: "English meaning of the German explanation (1-2 crisp sentences).",
          },
          keyVocabulary: {
            type: "array",
            description:
              "2 to 4 notable German words or expressions from this section with English meanings and brief grammar notes.",
            items: {
              type: "object",
              properties: {
                termDe: { type: "string" },
                termEn: { type: "string" },
                note: { type: "string" },
              },
              required: ["termDe", "termEn", "note"],
            },
          },
        },
        required: [
          "germanText",
          "englishTranslation",
          "germanExplanation",
          "englishExplanation",
          "keyVocabulary",
        ],
      },
    },
    qaList: {
      type: "array",
      description: "3 to 5 comprehension questions and model answers in German and English.",
      items: {
        type: "object",
        properties: {
          questionDe: { type: "string" },
          questionEn: { type: "string" },
          answerDe: { type: "string" },
          answerEn: { type: "string" },
        },
        required: ["questionDe", "questionEn", "answerDe", "answerEn"],
      },
    },
  },
  required: ["title", "cefrLevel", "summaryDe", "summaryEn", "sections", "qaList"],
};

const studyMalayalamSchema: JsonSchema = {
  type: "object",
  properties: {
    summaryMl: {
      type: "string",
      description: "Natural Malayalam (മലയാളം) translation of summaryEn in Malayalam script.",
    },
    sectionsMl: {
      type: "array",
      description: "Malayalam translations aligned 1:1 with the input sections array.",
      items: {
        type: "object",
        properties: {
          malayalamTranslation: { type: "string" },
          malayalamExplanation: { type: "string" },
          termsMl: {
            type: "array",
            items: { type: "string" },
            description: "Malayalam meanings aligned 1:1 with termsEn.",
          },
        },
        required: ["malayalamTranslation", "malayalamExplanation", "termsMl"],
      },
    },
    qaMl: {
      type: "array",
      description: "Malayalam translations aligned 1:1 with the input qa array.",
      items: {
        type: "object",
        properties: {
          questionMl: { type: "string" },
          answerMl: { type: "string" },
        },
        required: ["questionMl", "answerMl"],
      },
    },
  },
  required: ["summaryMl", "sectionsMl", "qaMl"],
};

const assessmentSchema: JsonSchema = {
  type: "object",
  properties: {
    quizList: {
      type: "array",
      description:
        "5 multiple-choice quiz questions directly based on the source content, vocabulary, and grammar in German and English.",
      items: {
        type: "object",
        properties: {
          questionDe: { type: "string" },
          questionEn: { type: "string" },
          options: {
            type: "array",
            description: "Exactly 4 concise answer choices in German with English translations.",
            items: {
              type: "object",
              properties: {
                textDe: { type: "string" },
                textEn: { type: "string" },
              },
              required: ["textDe", "textEn"],
            },
          },
          correctIndex: {
            type: "integer",
            description: "Zero-based index (0, 1, 2, or 3) of the single correct option.",
          },
          explanationDe: {
            type: "string",
            description: "Brief 1-sentence explanation in German of why the correct choice is right.",
          },
          explanationEn: {
            type: "string",
            description: "English translation of the quiz answer explanation.",
          },
        },
        required: [
          "questionDe",
          "questionEn",
          "options",
          "correctIndex",
          "explanationDe",
          "explanationEn",
        ],
      },
    },
    examPaper: {
      type: "object",
      description:
        "A complete structured German-English mock examination paper based strictly on the study content.",
      properties: {
        examTitleDe: { type: "string" },
        examTitleEn: { type: "string" },
        instructionsDe: { type: "string" },
        instructionsEn: { type: "string" },
        durationMinutes: { type: "integer" },
        totalMarks: { type: "integer" },
        parts: {
          type: "array",
          description:
            "3 exam sections: Part 1 Reading Comprehension (Leseverständnis), Part 2 Vocabulary & Grammar (Wortschatz & Grammatik), and Part 3 Written Response (Schriftlicher Ausdruck).",
          items: {
            type: "object",
            properties: {
              partTitleDe: { type: "string" },
              partTitleEn: { type: "string" },
              instructionsDe: { type: "string" },
              instructionsEn: { type: "string" },
              marks: { type: "integer" },
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    promptDe: { type: "string" },
                    promptEn: { type: "string" },
                    marks: { type: "integer" },
                    questionType: {
                      type: "string",
                      description:
                        "One of: short_answer, fill_blank, true_false, written_response",
                    },
                    modelAnswerDe: { type: "string" },
                    modelAnswerEn: { type: "string" },
                  },
                  required: [
                    "promptDe",
                    "promptEn",
                    "marks",
                    "questionType",
                    "modelAnswerDe",
                    "modelAnswerEn",
                  ],
                },
              },
            },
            required: [
              "partTitleDe",
              "partTitleEn",
              "instructionsDe",
              "instructionsEn",
              "marks",
              "questions",
            ],
          },
        },
      },
      required: [
        "examTitleDe",
        "examTitleEn",
        "instructionsDe",
        "instructionsEn",
        "durationMinutes",
        "totalMarks",
        "parts",
      ],
    },
  },
  required: ["quizList", "examPaper"],
};

const quizMalayalamSchema: JsonSchema = {
  type: "object",
  properties: {
    quizMl: {
      type: "array",
      description: "Malayalam translations aligned 1:1 with the input quizList.",
      items: {
        type: "object",
        properties: {
          questionMl: { type: "string" },
          optionsMl: { type: "array", items: { type: "string" } },
          explanationMl: { type: "string" },
        },
        required: ["questionMl", "optionsMl", "explanationMl"],
      },
    },
  },
  required: ["quizMl"],
};

const examMalayalamSchema: JsonSchema = {
  type: "object",
  properties: {
    examTitleMl: { type: "string" },
    instructionsMl: { type: "string" },
    partsMl: {
      type: "array",
      items: {
        type: "object",
        properties: {
          partTitleMl: { type: "string" },
          instructionsMl: { type: "string" },
          questionsMl: {
            type: "array",
            items: {
              type: "object",
              properties: {
                promptMl: { type: "string" },
                modelAnswerMl: { type: "string" },
              },
              required: ["promptMl", "modelAnswerMl"],
            },
          },
        },
        required: ["partTitleMl", "instructionsMl", "questionsMl"],
      },
    },
  },
  required: ["examTitleMl", "instructionsMl", "partsMl"],
};

const presentationDeckSchema: JsonSchema = {
  type: "object",
  properties: {
    deckTitleDe: { type: "string" },
    deckTitleEn: { type: "string" },
    subtitleDe: { type: "string" },
    subtitleEn: { type: "string" },
    slides: {
      type: "array",
      description:
        "7 to 9 concise, presentation-ready bilingual slides (German, English) covering overview, core study topics, key vocabulary, comprehension Q&A, quiz review, and exam prep.",
      items: {
        type: "object",
        properties: {
          slideNumber: { type: "integer" },
          category: {
            type: "string",
            description: "One of: overview, study, vocabulary, qa, quiz, exam, summary",
          },
          titleDe: { type: "string" },
          titleEn: { type: "string" },
          bulletsDe: {
            type: "array",
            items: { type: "string" },
            description: "3 to 4 crisp German bullet points (max 16 words each).",
          },
          bulletsEn: {
            type: "array",
            items: { type: "string" },
            description: "Matching 3 to 4 concise English bullet points.",
          },
          takeawayDe: {
            type: "string",
            description: "One-line German key takeaway or grammar tip.",
          },
          takeawayEn: {
            type: "string",
            description: "Matching one-line English takeaway.",
          },
          speakerNotes: {
            type: "string",
            description: "Brief bilingual German & English presenter notes (2 sentences).",
          },
        },
        required: [
          "slideNumber",
          "category",
          "titleDe",
          "titleEn",
          "bulletsDe",
          "bulletsEn",
          "takeawayDe",
          "takeawayEn",
          "speakerNotes",
        ],
      },
    },
  },
  required: ["deckTitleDe", "deckTitleEn", "subtitleDe", "subtitleEn", "slides"],
};

const deckMalayalamSchema: JsonSchema = {
  type: "object",
  properties: {
    deckTitleMl: { type: "string" },
    subtitleMl: { type: "string" },
    slidesMl: {
      type: "array",
      items: {
        type: "object",
        properties: {
          titleMl: { type: "string" },
          bulletsMl: { type: "array", items: { type: "string" } },
          takeawayMl: { type: "string" },
        },
        required: ["titleMl", "bulletsMl", "takeawayMl"],
      },
    },
  },
  required: ["deckTitleMl", "subtitleMl", "slidesMl"],
};

const STUDY_AGENT_INSTRUCTION = `You are a bilingual German–English Educational Study Agent.
Given German educational material (worksheet photos, PDF documents, web articles, or passages):
1. Accurately extract and preserve the German content, organizing it into logical, digestible study sections (2 to 4 sections per page/document, concise and clear).
2. Detect the CEFR proficiency level (A1, A2, B1, B2, C1, or C2) accurately.
3. For EVERY section, provide:
   - germanText: faithful German passage/excerpt
   - germanExplanation: concise, student-friendly explanation (1-2 sentences) in simpler German
   - englishTranslation: natural English translation of germanText
   - englishExplanation: clear English equivalent (1-2 sentences) of germanExplanation
   - keyVocabulary: 2 to 3 important terms with English meaning (termEn) and brief grammar note
4. Create 3 to 5 comprehension Q&A pairs in German and English (questionDe/En and answerDe/En) so students can self-test understanding.
If the source contains mixed languages around German content, focus the German blocks on the German educational material.`;

const ASSESSMENT_AGENT_INSTRUCTION = `You are a bilingual German–English Examination & Quiz Authoring Agent.
Given extracted study material and an optional student exam goal:
1. Author 5 concise multiple-choice quiz questions (quizList) grounded strictly in the material's facts, vocabulary, and grammar.
   - Every question, option, and explanation MUST have German and English versions.
   - Keep each option concise (short phrase or brief sentence). Vary correctIndex across 0, 1, 2, and 3.
2. Author a complete, realistic, print-ready Bilingual Exam Question Paper (examPaper) calibrated to the material's CEFR level:
   - Include 3 distinct parts:
     * Part 1: Leseverständnis / Reading Comprehension (2–3 short-answer or true/false questions)
     * Part 2: Wortschatz & Grammatik / Vocabulary & Grammar (2–3 fill-in-the-blank or sentence transformation items)
     * Part 3: Schriftlicher Ausdruck / Written Response (1 structured short paragraph prompt with sample high-scoring model answer in German and English)
   - Ensure the sum of question marks inside each part equals part.marks, and the sum of part.marks equals examPaper.totalMarks.`;

const DECK_AGENT_INSTRUCTION = `You are a bilingual German–English Educational Presentation Design Agent.
Given structured study material:
1. Distill the material into 7 to 9 crisp, scannable widescreen presentation slides.
2. EVERY slide MUST contain paired German and English content (titleDe + titleEn, bulletsDe + bulletsEn, takeawayDe + takeawayEn).
3. Keep bullets short (3 concise points per language, under 16 words each).
4. Cover: Lesson Overview, Core Study Concepts, Essential Vocabulary & Grammar, Comprehension Q&A, Quiz/Exam Prep, and Summary.
5. Add practical bilingual (German + English) speakerNotes (2 sentences).`;

const MALAYALAM_AGENT_INSTRUCTION = `You are a professional Malayalam (മലയാളം) Educational Translation Agent.
Translate all provided English educational strings into natural, accurate, student-friendly Malayalam written ONLY in native Malayalam Unicode script (keep technical German grammar markers only if essential, otherwise translate clearly).
Preserve array lengths and element ordering EXACTLY 1:1 with the input JSON.`;

const BASE_STUDY_PROMPT =
  "Analyze this German educational content. Break it into logical sections, explain each concept clearly in German, and provide the English translation and explanation beneath each German block. Extract key vocabulary and generate comprehension Q&A in German and English.";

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
      // Prevent silent SDK retries from hanging past serverless timeout limits on 503/504 spikes
      timeout: 22000,
      retryOptions: { attempts: 1 },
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
    throw new Error("The agent returned an empty response. Please try again.");
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    // Attempt extracting the outermost JSON object if model wrapped commentary around it
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error("The agent returned invalid JSON. Retrying with another free model.");
  }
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
        "Free API rate limit reached briefly. Please wait a few seconds and try again.",
    };
  }

  if (status === 504 || /timed out/i.test(rawMessage)) {
    return {
      status: 504,
      message:
        "Both free AI models were busy and timed out. Please retry — or switch to Flash Lite for fastest results.",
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
  if (
    pref === FREE_MODELS.FLASH_LITE_31 ||
    pref === FREE_MODELS.FLASH_LITE ||
    pref === FREE_MODELS.HYDROGEN ||
    pref === "auto"
  ) {
    return pref;
  }
  return "auto";
}

function getOrderedFreeModels(preference: FreeModelPreference): string[] {
  if (preference === FREE_MODELS.HYDROGEN) {
    return [FREE_MODELS.HYDROGEN, FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE];
  }
  if (preference === FREE_MODELS.FLASH_LITE) {
    return [FREE_MODELS.FLASH_LITE, FREE_MODELS.FLASH_LITE_31, FREE_MODELS.HYDROGEN];
  }
  if (preference === FREE_MODELS.FLASH_LITE_31) {
    return [FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
  }
  // Auto Free Pool: fastest verified free model first, then automatic failover
  return [FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
}

function getInteractionGenerationConfig(model: string): Record<string, string> | undefined {
  if (model === FREE_MODELS.FLASH_LITE) {
    return { thinking_level: "minimal" };
  }
  if (model === FREE_MODELS.HYDROGEN) {
    return { thinking_level: "low" };
  }
  return undefined;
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
  perModelTimeoutMs = 24000
): Promise<T & { _meta: { modelUsed: string; attemptedModels: string[]; fallbackUsed: boolean } }> {
  const models = getOrderedFreeModels(preference);
  const attemptedModels: string[] = [];
  let lastError: unknown;

  // Keep total pool execution safely under Vercel's 60s serverless limit
  const poolDeadline = Date.now() + 50000;

  for (let i = 0; i < models.length; i++) {
    const remainingMs = poolDeadline - Date.now();
    if (remainingMs < 5000 && i > 0) {
      break;
    }

    const model = models[i];
    attemptedModels.push(model);

    // Give Hydrogen a slightly tighter cap when it's not the final attempt so Flash Lite can rescue fast
    const stepCapMs =
      i === models.length - 1
        ? Math.min(perModelTimeoutMs, remainingMs)
        : Math.min(model === FREE_MODELS.HYDROGEN ? 18000 : perModelTimeoutMs, remainingMs);

    try {
      const result = await runWithTimeout(executor(model), Math.max(stepCapMs, 5000), model);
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
      // Small backoff on 429 before failing over to the next free model
      if (status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  throw lastError;
}

async function createJsonInteraction(
  ai: GoogleGenAI,
  params: {
    model: string;
    input: string | Array<Record<string, unknown>>;
    systemInstruction?: string;
    schema: JsonSchema;
    tools?: Array<Record<string, unknown>>;
  }
): Promise<Record<string, unknown>> {
  const genConfig = getInteractionGenerationConfig(params.model);
  const interaction = await ai.interactions.create({
    model: params.model,
    input: params.input as never,
    ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
    ...(params.tools ? { tools: params.tools as never } : {}),
    ...(genConfig ? { generation_config: genConfig as never } : {}),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.schema,
    } as never,
    store: false,
  });

  return parseJsonResponse(interaction.output_text);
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
      throw new RequestValidationError(`You can analyze up to ${MAX_FILES} documents at a time.`);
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

    const inputBlocks: Array<Record<string, unknown>> = [
      {
        type: "text",
        text:
          (files.length > 1
            ? `${BASE_STUDY_PROMPT}\n\nYou are receiving ${files.length} German educational documents/pages in sequence. Read all ${files.length} documents in order and synthesize them into one cohesive bilingual study sheet.`
            : BASE_STUDY_PROMPT) + goalAddendum,
      },
    ];

    files.forEach((file, idx) => {
      if (files.length > 1) {
        const safeName = file.name.replace(/[\r\n]/g, " ").slice(0, 120);
        inputBlocks.push({
          type: "text",
          text: `Document ${idx + 1} of ${files.length} (${safeName}):`,
        });
      }
      inputBlocks.push({
        type: file.mimeType === "application/pdf" ? "document" : "image",
        mime_type: file.mimeType,
        data: file.base64Data,
      });
    });

    return runWithFreeModelPool(
      modelPref,
      (model) =>
        createJsonInteraction(ai, {
          model,
          input: inputBlocks,
          systemInstruction: STUDY_AGENT_INSTRUCTION,
          schema: studyMaterialSchema,
        }),
      26000
    );
  }

  if (rawUrl) {
    const safeUrl = validatePublicUrl(rawUrl);

    return runWithFreeModelPool(
      modelPref,
      async (model) => {
        try {
          return await createJsonInteraction(ai, {
            model,
            input: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nAnalyze the German educational content at this URL: ${safeUrl}`,
            systemInstruction: STUDY_AGENT_INSTRUCTION,
            schema: studyMaterialSchema,
            tools: [{ type: "url_context" }],
          });
        } catch (urlStepErr: unknown) {
          const status = (urlStepErr as { status?: number })?.status;
          if (status !== 400) {
            throw urlStepErr;
          }

          const extractGenConfig = getInteractionGenerationConfig(model);
          const extracted = await ai.interactions.create({
            model,
            input: `Read the German educational article at ${safeUrl} and extract the full German title and main educational text accurately.`,
            tools: [{ type: "url_context" }] as never,
            ...(extractGenConfig ? { generation_config: extractGenConfig as never } : {}),
            store: false,
          });

          const extractedText = extracted.output_text?.trim();
          if (!extractedText) {
            throw new Error(
              "Could not retrieve readable text from that URL. Try pasting the text or uploading a screenshot/PDF."
            );
          }

          return createJsonInteraction(ai, {
            model,
            input: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nSource URL: ${safeUrl}\n\nExtracted Content:\n${extractedText.slice(0, MAX_TEXT_CHARS)}`,
            systemInstruction: STUDY_AGENT_INSTRUCTION,
            schema: studyMaterialSchema,
          });
        }
      },
      30000
    );
  }

  if (rawText.length > MAX_TEXT_CHARS) {
    throw new RequestValidationError(
      `Text passage is too long (${rawText.length.toLocaleString()} characters). Please keep passages under ${MAX_TEXT_CHARS.toLocaleString()} characters.`
    );
  }

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: `${BASE_STUDY_PROMPT}${goalAddendum}\n\nGerman Passage:\n${rawText}`,
        systemInstruction: STUDY_AGENT_INSTRUCTION,
        schema: studyMaterialSchema,
      }),
    24000
  );
}

/**
 * Lightweight Malayalam Localization Agent for Study Materials & Q&A.
 * Runs as a separate fast request (~2-5s) so Malayalam Unicode tokens never block DE+EN extraction.
 */
export async function translateStudyMaterialToMalayalam(params: {
  summaryEn?: string;
  sections?: Array<{
    englishTranslation?: string;
    englishExplanation?: string;
    keyVocabulary?: Array<{ termEn?: string }>;
  }>;
  qaList?: Array<{
    questionEn?: string;
    answerEn?: string;
  }>;
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  const sections = Array.isArray(params.sections) ? params.sections : [];
  const qaList = Array.isArray(params.qaList) ? params.qaList : [];
  const modelPref = sanitizeModelPreference(params.modelPreference);

  if (!params.summaryEn && sections.length === 0 && qaList.length === 0) {
    throw new RequestValidationError("No study content provided for Malayalam translation.");
  }

  const ai = getAiClient();
  const payload = {
    summaryEn: String(params.summaryEn || "").slice(0, 600),
    sections: sections.slice(0, 6).map((s) => ({
      englishTranslation: String(s.englishTranslation || "").slice(0, 1200),
      englishExplanation: String(s.englishExplanation || "").slice(0, 600),
      termsEn: (s.keyVocabulary ?? []).slice(0, 5).map((v) => String(v.termEn || "").slice(0, 80)),
    })),
    qa: qaList.slice(0, 6).map((q) => ({
      questionEn: String(q.questionEn || "").slice(0, 300),
      answerEn: String(q.answerEn || "").slice(0, 600),
    })),
  };

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: `Translate these English educational fields into natural Malayalam (മലയാളം script). Keep array counts identical.\n\n${JSON.stringify(payload)}`,
        systemInstruction: MALAYALAM_AGENT_INSTRUCTION,
        schema: studyMalayalamSchema,
      }),
    22000
  );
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
    .slice(0, 10)
    .map((sec, idx) => {
      const vocab = (sec.keyVocabulary ?? [])
        .map((v) => `${v.termDe} (${v.termEn})`)
        .join(", ");
      return [
        `Section ${idx + 1}:`,
        `DE: ${sec.germanText.slice(0, 1200)}`,
        `EN: ${sec.englishTranslation.slice(0, 1200)}`,
        sec.germanExplanation ? `Explanation DE: ${sec.germanExplanation.slice(0, 500)}` : "",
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

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: prompt,
        systemInstruction: ASSESSMENT_AGENT_INSTRUCTION,
        schema: assessmentSchema,
      }),
    26000
  );
}

export async function translateAssessmentsToMalayalam(params: {
  target: "quiz" | "exam";
  quizList?: Array<{
    questionEn?: string;
    options?: Array<{ textEn?: string }>;
    explanationEn?: string;
  }>;
  examPaper?: {
    examTitleEn?: string;
    instructionsEn?: string;
    parts?: Array<{
      partTitleEn?: string;
      instructionsEn?: string;
      questions?: Array<{
        promptEn?: string;
        modelAnswerEn?: string;
      }>;
    }>;
  };
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  const ai = getAiClient();
  const modelPref = sanitizeModelPreference(params.modelPreference);

  if (params.target === "quiz") {
    const quizList = Array.isArray(params.quizList) ? params.quizList : [];
    if (quizList.length === 0) {
      throw new RequestValidationError("Quiz list is required for Malayalam translation.");
    }
    const payload = quizList.slice(0, 8).map((q) => ({
      questionEn: String(q.questionEn || "").slice(0, 300),
      optionsEn: (q.options ?? []).slice(0, 4).map((o) => String(o.textEn || "").slice(0, 160)),
      explanationEn: String(q.explanationEn || "").slice(0, 400),
    }));
    return runWithFreeModelPool(
      modelPref,
      (model) =>
        createJsonInteraction(ai, {
          model,
          input: `Translate these English multiple-choice quiz questions, options, and explanations into natural Malayalam (മലയാളം script). Keep array counts identical.\n\n${JSON.stringify(payload)}`,
          systemInstruction: MALAYALAM_AGENT_INSTRUCTION,
          schema: quizMalayalamSchema,
        }),
      22000
    );
  }

  const exam = params.examPaper;
  if (!exam || !Array.isArray(exam.parts) || exam.parts.length === 0) {
    throw new RequestValidationError("Exam paper is required for Malayalam translation.");
  }

  const payload = {
    examTitleEn: String(exam.examTitleEn || "").slice(0, 200),
    instructionsEn: String(exam.instructionsEn || "").slice(0, 400),
    parts: exam.parts.slice(0, 4).map((p) => ({
      partTitleEn: String(p.partTitleEn || "").slice(0, 160),
      instructionsEn: String(p.instructionsEn || "").slice(0, 350),
      questions: (p.questions ?? []).slice(0, 5).map((q) => ({
        promptEn: String(q.promptEn || "").slice(0, 350),
        modelAnswerEn: String(q.modelAnswerEn || "").slice(0, 500),
      })),
    })),
  };

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: `Translate this English exam paper title, instructions, prompts, and model answers into natural Malayalam (മലയാളം script). Keep array counts identical.\n\n${JSON.stringify(payload)}`,
        systemInstruction: MALAYALAM_AGENT_INSTRUCTION,
        schema: examMalayalamSchema,
      }),
    24000
  );
}

export async function generateBilingualPresentationDeck(params: {
  title: string;
  cefrLevel: string;
  summaryDe?: string;
  summaryEn?: string;
  summaryMl?: string;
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
        `DE: ${sec.germanText.slice(0, 800)}`,
        `EN: ${sec.englishTranslation.slice(0, 800)}`,
        sec.germanExplanation ? `Note DE: ${sec.germanExplanation.slice(0, 400)}` : "",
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

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: prompt,
        systemInstruction: DECK_AGENT_INSTRUCTION,
        schema: presentationDeckSchema,
      }),
    24000
  );
}

export async function translateDeckToMalayalam(params: {
  deckTitleEn?: string;
  subtitleEn?: string;
  slides?: Array<{
    titleEn?: string;
    bulletsEn?: string[];
    takeawayEn?: string;
  }>;
  modelPreference?: string;
}): Promise<Record<string, unknown>> {
  const slides = Array.isArray(params.slides) ? params.slides : [];
  if (slides.length === 0) {
    throw new RequestValidationError("Slides are required for Malayalam translation.");
  }

  const ai = getAiClient();
  const modelPref = sanitizeModelPreference(params.modelPreference);

  const payload = {
    deckTitleEn: String(params.deckTitleEn || "").slice(0, 160),
    subtitleEn: String(params.subtitleEn || "").slice(0, 240),
    slides: slides.slice(0, 12).map((s) => ({
      titleEn: String(s.titleEn || "").slice(0, 140),
      bulletsEn: (s.bulletsEn ?? []).slice(0, 4).map((b) => String(b).slice(0, 160)),
      takeawayEn: String(s.takeawayEn || "").slice(0, 180),
    })),
  };

  return runWithFreeModelPool(
    modelPref,
    (model) =>
      createJsonInteraction(ai, {
        model,
        input: `Translate this English presentation slide deck into natural Malayalam (മലയാളം script). Keep array counts identical.\n\n${JSON.stringify(payload)}`,
        systemInstruction: MALAYALAM_AGENT_INSTRUCTION,
        schema: deckMalayalamSchema,
      }),
    22000
  );
}
