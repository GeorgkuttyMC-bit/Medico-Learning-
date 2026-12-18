import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;

// Free-tier Gemini models in priority order:
// 1. gemini-3.1-flash-lite: ultra-fast (~0.6-3s) multimodal + JSON + Malayalam + url_context
// 2. gemini-3.5-flash-lite: fast secondary free-tier model (~1-9s)
// 3. gemini-4-hydrogen: deeper Gemini 4 free-tier model (thinking_level: "low" on Interactions API)
const FREE_MODELS = {
  FLASH_LITE_31: "gemini-3.1-flash-lite",
  FLASH_LITE: "gemini-3.5-flash-lite",
  HYDROGEN: "gemini-4-hydrogen",
};

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
const MAX_FILES = 6;
const MAX_TOTAL_BYTES = 35 * 1024 * 1024; // 35 MB combined
const MAX_TEXT_CHARS = 20000;
const MAX_GOAL_CHARS = 300;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

class RequestValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "RequestValidationError";
    this.status = 400;
  }
}

// --- Fast Bilingual (DE + EN) Schemas ---
// Splitting DE+EN extraction from Malayalam localization prevents Malayalam Unicode
// token bloat from pushing a single Vercel serverless call past timeout limits.

const studyMaterialSchema = {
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

const studyMalayalamSchema = {
  type: "object",
  properties: {
    summaryMl: {
      type: "string",
      description: "Natural Malayalam (മലയാളം) translation of summaryEn in Malayalam script.",
    },
    sectionsMl: {
      type: "array",
      items: {
        type: "object",
        properties: {
          malayalamTranslation: { type: "string" },
          malayalamExplanation: { type: "string" },
          termsMl: { type: "array", items: { type: "string" } },
        },
        required: ["malayalamTranslation", "malayalamExplanation", "termsMl"],
      },
    },
    qaMl: {
      type: "array",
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

const assessmentSchema = {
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
          explanationDe: { type: "string" },
          explanationEn: { type: "string" },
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
      properties: {
        examTitleDe: { type: "string" },
        examTitleEn: { type: "string" },
        instructionsDe: { type: "string" },
        instructionsEn: { type: "string" },
        durationMinutes: { type: "integer" },
        totalMarks: { type: "integer" },
        parts: {
          type: "array",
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
                    questionType: { type: "string" },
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

const quizMalayalamSchema = {
  type: "object",
  properties: {
    quizMl: {
      type: "array",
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

const examMalayalamSchema = {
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

const presentationDeckSchema = {
  type: "object",
  properties: {
    deckTitleDe: { type: "string" },
    deckTitleEn: { type: "string" },
    subtitleDe: { type: "string" },
    subtitleEn: { type: "string" },
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slideNumber: { type: "integer" },
          category: { type: "string" },
          titleDe: { type: "string" },
          titleEn: { type: "string" },
          bulletsDe: { type: "array", items: { type: "string" } },
          bulletsEn: { type: "array", items: { type: "string" } },
          takeawayDe: { type: "string" },
          takeawayEn: { type: "string" },
          speakerNotes: { type: "string" },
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

const deckMalayalamSchema = {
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

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Environment Variables and redeploy."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
      timeout: 22000,
      retryOptions: { attempts: 1 },
    },
  });
}

function sanitizeGoal(goal) {
  if (!goal || typeof goal !== "string") return "";
  return goal.replace(/[\r\n]+/g, " ").trim().slice(0, MAX_GOAL_CHARS);
}

function sanitizeModelPreference(pref) {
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

function getOrderedFreeModels(preference) {
  if (preference === FREE_MODELS.HYDROGEN) {
    return [FREE_MODELS.HYDROGEN, FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE];
  }
  if (preference === FREE_MODELS.FLASH_LITE) {
    return [FREE_MODELS.FLASH_LITE, FREE_MODELS.FLASH_LITE_31, FREE_MODELS.HYDROGEN];
  }
  if (preference === FREE_MODELS.FLASH_LITE_31) {
    return [FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
  }
  return [FREE_MODELS.FLASH_LITE_31, FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
}

function getInteractionGenerationConfig(model) {
  if (model === FREE_MODELS.FLASH_LITE) {
    return { thinking_level: "minimal" };
  }
  if (model === FREE_MODELS.HYDROGEN) {
    return { thinking_level: "low" };
  }
  return undefined;
}

async function runWithTimeout(promise, timeoutMs, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
          err.status = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runWithFreeModelPool(preference, executor, perModelTimeoutMs = 24000) {
  const models = getOrderedFreeModels(preference);
  const attemptedModels = [];
  let lastError;
  const poolDeadline = Date.now() + 50000;

  for (let i = 0; i < models.length; i++) {
    const remainingMs = poolDeadline - Date.now();
    if (remainingMs < 5000 && i > 0) {
      break;
    }

    const model = models[i];
    attemptedModels.push(model);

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
    } catch (error) {
      lastError = error;
      if (error instanceof RequestValidationError) {
        throw error;
      }
      const status = error && typeof error === "object" ? error.status : undefined;
      const msg = error instanceof Error ? error.message : "";
      const isAuthFailure =
        status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID");
      if (isAuthFailure || i === models.length - 1) {
        throw error;
      }
      if (status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  throw lastError;
}

function isBlockedHostname(hostname) {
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
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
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

function validatePublicUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new RequestValidationError("Please enter a valid web URL (up to 2,048 characters).");
  }

  let parsed;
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

function parseJsonResponse(rawText) {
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
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("The agent returned invalid JSON. Retrying with another free model.");
  }
}

async function createJsonInteraction(ai, params) {
  const genConfig = getInteractionGenerationConfig(params.model);
  const interaction = await ai.interactions.create({
    model: params.model,
    input: params.input,
    ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
    ...(params.tools ? { tools: params.tools } : {}),
    ...(genConfig ? { generation_config: genConfig } : {}),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.schema,
    },
    store: false,
  });

  return parseJsonResponse(interaction.output_text);
}

function formatApiError(error) {
  if (error instanceof RequestValidationError) {
    return { status: 400, message: error.message };
  }

  const rawMessage =
    error && typeof error === "object" && typeof error.message === "string"
      ? error.message
      : "Unexpected error while analyzing content.";
  const status = error && typeof error === "object" ? error.status : undefined;

  if (
    status === 403 ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("GEMINI_API_KEY")
  ) {
    return {
      status: 403,
      message:
        "Unable to authenticate with Gemini. Verify GEMINI_API_KEY in Vercel Environment Variables and redeploy.",
    };
  }

  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Free API rate limit reached briefly. Please wait a few seconds and try again.",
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

async function handleTranslateStudyMl(body) {
  const sections = Array.isArray(body?.sections) ? body.sections : [];
  const qaList = Array.isArray(body?.qaList) ? body.qaList : [];
  const summaryEn = typeof body?.summaryEn === "string" ? body.summaryEn : "";
  const modelPref = sanitizeModelPreference(body?.modelPreference);

  if (!summaryEn && sections.length === 0 && qaList.length === 0) {
    throw new RequestValidationError("No study content provided for Malayalam translation.");
  }

  const ai = getAiClient();
  const payload = {
    summaryEn: summaryEn.slice(0, 600),
    sections: sections.slice(0, 6).map((s) => ({
      englishTranslation: String(s.englishTranslation || "").slice(0, 1200),
      englishExplanation: String(s.englishExplanation || "").slice(0, 600),
      termsEn: Array.isArray(s.keyVocabulary)
        ? s.keyVocabulary.slice(0, 5).map((v) => String(v.termEn || "").slice(0, 80))
        : [],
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

async function handleTranslateAssessmentsMl(body) {
  const target = body?.target === "exam" ? "exam" : "quiz";
  const modelPref = sanitizeModelPreference(body?.modelPreference);
  const ai = getAiClient();

  if (target === "quiz") {
    const quizList = Array.isArray(body?.quizList) ? body.quizList : [];
    if (quizList.length === 0) {
      throw new RequestValidationError("Quiz list is required for Malayalam translation.");
    }
    const payload = quizList.slice(0, 8).map((q) => ({
      questionEn: String(q.questionEn || "").slice(0, 300),
      optionsEn: Array.isArray(q.options)
        ? q.options.slice(0, 4).map((o) => String(o.textEn || "").slice(0, 160))
        : [],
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

  const exam = body?.examPaper;
  if (!exam || !Array.isArray(exam.parts) || exam.parts.length === 0) {
    throw new RequestValidationError("Exam paper is required for Malayalam translation.");
  }

  const payload = {
    examTitleEn: String(exam.examTitleEn || "").slice(0, 200),
    instructionsEn: String(exam.instructionsEn || "").slice(0, 400),
    parts: exam.parts.slice(0, 4).map((p) => ({
      partTitleEn: String(p.partTitleEn || "").slice(0, 160),
      instructionsEn: String(p.instructionsEn || "").slice(0, 350),
      questions: Array.isArray(p.questions)
        ? p.questions.slice(0, 5).map((q) => ({
            promptEn: String(q.promptEn || "").slice(0, 350),
            modelAnswerEn: String(q.modelAnswerEn || "").slice(0, 500),
          }))
        : [],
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

async function handleTranslateDeckMl(body) {
  const slides = Array.isArray(body?.slides) ? body.slides : [];
  if (slides.length === 0) {
    throw new RequestValidationError("Slides are required for Malayalam translation.");
  }
  const modelPref = sanitizeModelPreference(body?.modelPreference);
  const ai = getAiClient();

  const payload = {
    deckTitleEn: String(body?.deckTitleEn || "").slice(0, 160),
    subtitleEn: String(body?.subtitleEn || "").slice(0, 240),
    slides: slides.slice(0, 12).map((s) => ({
      titleEn: String(s.titleEn || "").slice(0, 140),
      bulletsEn: Array.isArray(s.bulletsEn)
        ? s.bulletsEn.slice(0, 4).map((b) => String(b).slice(0, 160))
        : [],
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

async function handleGenerateAssessments(body) {
  const title = typeof body?.title === "string" ? body.title : "";
  const cefrLevel = typeof body?.cefrLevel === "string" ? body.cefrLevel : "B1";
  const sections = Array.isArray(body?.sections) ? body.sections : [];
  const safeGoal = sanitizeGoal(body?.goal);
  const variationSeed = typeof body?.variationSeed === "string" ? body.variationSeed : "";
  const modelPref = sanitizeModelPreference(body?.modelPreference);

  if (!title || sections.length === 0) {
    throw new RequestValidationError(
      "Study material sections are required to generate quizzes and exam question papers."
    );
  }

  const ai = getAiClient();

  const condensedContext = sections
    .slice(0, 10)
    .map((sec, idx) => {
      const vocab = Array.isArray(sec.keyVocabulary)
        ? sec.keyVocabulary.map((v) => `${v.termDe} (${v.termEn})`).join(", ")
        : "";
      return [
        `Section ${idx + 1}:`,
        `DE: ${String(sec.germanText || "").slice(0, 1200)}`,
        `EN: ${String(sec.englishTranslation || "").slice(0, 1200)}`,
        sec.germanExplanation
          ? `Explanation DE: ${String(sec.germanExplanation).slice(0, 500)}`
          : "",
        vocab ? `Vocabulary: ${vocab}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const prompt = [
    "Create both a bilingual multiple-choice Quiz (quizList) and a structured Bilingual Exam Question Paper (examPaper) based strictly on the study material below.",
    `Title: ${title.slice(0, 200)}`,
    `Detected CEFR Level: ${cefrLevel.slice(0, 10)}`,
    safeGoal ? `Student Exam / Study Focus: ${safeGoal}` : "",
    variationSeed
      ? `Generate a fresh, distinct set of questions different from prior attempts (request variation: ${variationSeed.slice(0, 40)}).`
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

async function handleGenerateDeck(body) {
  const title = typeof body?.title === "string" ? body.title : "";
  const cefrLevel = typeof body?.cefrLevel === "string" ? body.cefrLevel : "B1";
  const summaryDe = typeof body?.summaryDe === "string" ? body.summaryDe : "";
  const summaryEn = typeof body?.summaryEn === "string" ? body.summaryEn : "";
  const sections = Array.isArray(body?.sections) ? body.sections : [];
  const safeGoal = sanitizeGoal(body?.goal);
  const modelPref = sanitizeModelPreference(body?.modelPreference);

  if (!title || sections.length === 0) {
    throw new RequestValidationError(
      "Study material sections are required to author a bilingual presentation deck."
    );
  }

  const ai = getAiClient();

  const condensedSections = sections
    .slice(0, 10)
    .map((sec, idx) => {
      const vocab = Array.isArray(sec.keyVocabulary)
        ? sec.keyVocabulary.map((v) => `${v.termDe} = ${v.termEn}`).join("; ")
        : "";
      return [
        `Section ${idx + 1}:`,
        `DE: ${String(sec.germanText || "").slice(0, 800)}`,
        `EN: ${String(sec.englishTranslation || "").slice(0, 800)}`,
        sec.germanExplanation
          ? `Note DE: ${String(sec.germanExplanation).slice(0, 400)}`
          : "",
        vocab ? `Vocab: ${vocab}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const prompt = [
    "Design a clean bilingual German-English presentation slide deck based strictly on the educational content below.",
    `Title: ${title.slice(0, 200)}`,
    `CEFR Level: ${cefrLevel.slice(0, 10)}`,
    summaryDe ? `Summary DE: ${summaryDe.slice(0, 400)}` : "",
    summaryEn ? `Summary EN: ${summaryEn.slice(0, 400)}` : "",
    safeGoal ? `Exam / Study Focus: ${safeGoal}` : "",
    typeof body?.qaCount === "number" ? `Includes ${body.qaCount} comprehension Q&A items.` : "",
    typeof body?.quizCount === "number"
      ? `Includes ${body.quizCount} multiple-choice quiz questions.`
      : "",
    typeof body?.examTitleDe === "string" && body.examTitleDe
      ? `Includes Exam Paper: ${body.examTitleDe.slice(0, 160)} (${
          typeof body?.examTotalMarks === "number" ? body.examTotalMarks : 30
        } marks).`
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

export function GET() {
  return jsonResponse({ error: "Method not allowed. Send a POST request." }, 405);
}

export async function POST(request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await request.json();
      if (body?.action === "generate_assessments") {
        return jsonResponse(await handleGenerateAssessments(body), 200);
      }
      if (body?.action === "generate_deck") {
        return jsonResponse(await handleGenerateDeck(body), 200);
      }
      if (body?.action === "translate_study_ml") {
        return jsonResponse(await handleTranslateStudyMl(body), 200);
      }
      if (body?.action === "translate_assessments_ml") {
        return jsonResponse(await handleTranslateAssessmentsMl(body), 200);
      }
      if (body?.action === "translate_deck_ml") {
        return jsonResponse(await handleTranslateDeckMl(body), 200);
      }
      throw new RequestValidationError("Unsupported JSON action.");
    }

    const formData = await request.formData();

    const rawEntries = [...formData.getAll("files"), formData.get("file")].filter(
      (entry) => Boolean(entry && typeof entry !== "string" && typeof entry.arrayBuffer === "function")
    );

    const urlValue = formData.get("url");
    const textValue = formData.get("text");
    const goalValue = formData.get("goal");
    const modelPrefValue = formData.get("modelPreference");
    const rawUrl = typeof urlValue === "string" ? urlValue.trim() : "";
    const rawText = typeof textValue === "string" ? textValue.trim() : "";
    const safeGoal = sanitizeGoal(typeof goalValue === "string" ? goalValue : "");
    const modelPref = sanitizeModelPreference(
      typeof modelPrefValue === "string" ? modelPrefValue : "auto"
    );
    const goalAddendum = safeGoal ? `\n\nStudent Study / Exam Focus: ${safeGoal}` : "";

    if (rawEntries.length === 0 && !rawUrl && !rawText) {
      throw new RequestValidationError(
        "Please provide one or more images or PDF documents, a web URL, or German text to analyze."
      );
    }

    const ai = getAiClient();

    if (rawEntries.length > 0) {
      if (rawEntries.length > MAX_FILES) {
        throw new RequestValidationError(`You can upload up to ${MAX_FILES} documents at a time.`);
      }

      let totalBytes = 0;
      for (const entry of rawEntries) {
        if (!ALLOWED_MIME_TYPES.has(entry.type)) {
          throw new RequestValidationError(
            `Unsupported file type for "${entry.name}". Please upload JPEG, PNG, WebP, GIF, or PDF files.`
          );
        }
        if (entry.size > MAX_FILE_BYTES) {
          throw new RequestValidationError(
            `"${entry.name}" exceeds the 15 MB per-file upload limit.`
          );
        }
        totalBytes += entry.size;
      }

      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new RequestValidationError(
          "Combined file size exceeds 35 MB. Remove a file or analyze them as separate study sheets."
        );
      }

      const inputBlocks = [
        {
          type: "text",
          text:
            (rawEntries.length > 1
              ? `${BASE_STUDY_PROMPT}\n\nYou are receiving ${rawEntries.length} German educational documents/pages in sequence. Read all ${rawEntries.length} documents in order and synthesize them into one cohesive bilingual study sheet.`
              : BASE_STUDY_PROMPT) + goalAddendum,
        },
      ];

      for (let i = 0; i < rawEntries.length; i++) {
        const entry = rawEntries[i];
        if (rawEntries.length > 1) {
          const safeName = (entry.name || `document-${i + 1}`)
            .replace(/[\r\n]/g, " ")
            .slice(0, 120);
          inputBlocks.push({
            type: "text",
            text: `Document ${i + 1} of ${rawEntries.length} (${safeName}):`,
          });
        }
        const buffer = Buffer.from(await entry.arrayBuffer());
        inputBlocks.push({
          type: entry.type === "application/pdf" ? "document" : "image",
          mime_type: entry.type,
          data: buffer.toString("base64"),
        });
      }

      const result = await runWithFreeModelPool(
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

      return jsonResponse(result, 200);
    }

    if (rawUrl) {
      const safeUrl = validatePublicUrl(rawUrl);

      const result = await runWithFreeModelPool(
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
          } catch (urlStepErr) {
            const status =
              urlStepErr && typeof urlStepErr === "object" ? urlStepErr.status : undefined;
            if (status !== 400) {
              throw urlStepErr;
            }

            const extractGenConfig = getInteractionGenerationConfig(model);
            const extracted = await ai.interactions.create({
              model,
              input: `Read the German educational article at ${safeUrl} and extract the full German title and main educational text accurately.`,
              tools: [{ type: "url_context" }],
              ...(extractGenConfig ? { generation_config: extractGenConfig } : {}),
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

      return jsonResponse(result, 200);
    }

    if (rawText.length > MAX_TEXT_CHARS) {
      throw new RequestValidationError(
        `Text passage is too long (${rawText.length.toLocaleString()} characters). Please keep passages under ${MAX_TEXT_CHARS.toLocaleString()} characters.`
      );
    }

    const result = await runWithFreeModelPool(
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

    return jsonResponse(result, 200);
  } catch (error) {
    const formatted = formatApiError(error);
    return jsonResponse({ error: formatted.message }, formatted.status);
  }
}
