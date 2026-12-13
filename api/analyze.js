import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export const maxDuration = 60;

// All available free-tier Gemini models in priority order
const FREE_MODELS = {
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

const studyMaterialSchema = {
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
              "2 to 4 notable German words or expressions from this section with English and Malayalam meanings and brief grammar notes.",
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
          questionMl: { type: Type.STRING },
          answerDe: { type: Type.STRING },
          answerEn: { type: Type.STRING },
          answerMl: { type: Type.STRING },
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

const assessmentSchema = {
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
              "Exactly 4 concise answer choices in German with English and Malayalam meanings.",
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

const presentationDeckSchema = {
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
          takeawayDe: { type: Type.STRING },
          takeawayEn: { type: Type.STRING },
          takeawayMl: { type: Type.STRING },
          speakerNotes: { type: Type.STRING },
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
    },
  });
}

function sanitizeGoal(goal) {
  if (!goal || typeof goal !== "string") return "";
  return goal.replace(/[\r\n]+/g, " ").trim().slice(0, MAX_GOAL_CHARS);
}

function sanitizeModelPreference(pref) {
  if (pref === FREE_MODELS.FLASH_LITE || pref === FREE_MODELS.HYDROGEN || pref === "auto") {
    return pref;
  }
  return "auto";
}

function getOrderedFreeModels(preference) {
  if (preference === FREE_MODELS.HYDROGEN) {
    return [FREE_MODELS.HYDROGEN, FREE_MODELS.FLASH_LITE];
  }
  return [FREE_MODELS.FLASH_LITE, FREE_MODELS.HYDROGEN];
}

function getModelThinkingConfig(model) {
  if (model === FREE_MODELS.HYDROGEN) {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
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

async function runWithFreeModelPool(preference, executor, perModelTimeoutMs = 42000) {
  const models = getOrderedFreeModels(preference);
  const attemptedModels = [];
  let lastError;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    attemptedModels.push(model);
    try {
      const result = await runWithTimeout(
        executor(model),
        i === 0 && models.length > 1 ? Math.min(perModelTimeoutMs, 34000) : perModelTimeoutMs,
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
    throw new Error("The analyzer returned an empty response. Please try again.");
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(cleaned);
}

async function withRetry(fn, maxRetries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = error && typeof error === "object" ? error.status : undefined;
      const isTransient = status === 503 || status === 500 || status === 502;
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  throw lastError;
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
    .slice(0, 12)
    .map((sec, idx) => {
      const vocab = Array.isArray(sec.keyVocabulary)
        ? sec.keyVocabulary.map((v) => `${v.termDe} (${v.termEn})`).join(", ")
        : "";
      return [
        `Section ${idx + 1}:`,
        `DE: ${String(sec.germanText || "").slice(0, 1500)}`,
        `EN: ${String(sec.englishTranslation || "").slice(0, 1500)}`,
        sec.germanExplanation
          ? `Explanation DE: ${String(sec.germanExplanation).slice(0, 800)}`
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
        `DE: ${String(sec.germanText || "").slice(0, 900)}`,
        `EN: ${String(sec.englishTranslation || "").slice(0, 900)}`,
        sec.germanExplanation
          ? `Note DE: ${String(sec.germanExplanation).slice(0, 500)}`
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

export function GET() {
  return jsonResponse({ error: "Method not allowed. Send a POST request." }, 405);
}

export async function POST(request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await request.json();
      if (body?.action === "generate_assessments") {
        const result = await handleGenerateAssessments(body);
        return jsonResponse(result, 200);
      }
      if (body?.action === "generate_deck") {
        const result = await handleGenerateDeck(body);
        return jsonResponse(result, 200);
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

      const parts = [
        {
          text:
            (rawEntries.length > 1
              ? `${BASE_STUDY_PROMPT}\n\nYou are receiving ${rawEntries.length} German educational documents/pages in sequence. Read all ${rawEntries.length} documents in order and synthesize them into one cohesive bilingual study sheet covering all documents.`
              : BASE_STUDY_PROMPT) + goalAddendum,
        },
      ];

      for (let i = 0; i < rawEntries.length; i++) {
        const entry = rawEntries[i];
        if (rawEntries.length > 1) {
          const safeName = (entry.name || `document-${i + 1}`)
            .replace(/[\r\n]/g, " ")
            .slice(0, 120);
          parts.push({ text: `Document ${i + 1} of ${rawEntries.length} (${safeName}):` });
        }
        const buffer = Buffer.from(await entry.arrayBuffer());
        parts.push({
          inlineData: {
            data: buffer.toString("base64"),
            mimeType: entry.type,
          },
        });
      }

      const result = await runWithFreeModelPool(modelPref, async (model) => {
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

      return jsonResponse(result, 200);
    }

    if (rawUrl) {
      const safeUrl = validatePublicUrl(rawUrl);

      const result = await runWithFreeModelPool(modelPref, async (model) => {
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
        } catch (urlStepErr) {
          const status = urlStepErr && typeof urlStepErr === "object" ? urlStepErr.status : undefined;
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

      return jsonResponse(result, 200);
    }

    if (rawText.length > MAX_TEXT_CHARS) {
      throw new RequestValidationError(
        `Text passage is too long (${rawText.length.toLocaleString()} characters). Please keep passages under ${MAX_TEXT_CHARS.toLocaleString()} characters.`
      );
    }

    const result = await runWithFreeModelPool(modelPref, async (model) => {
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

    return jsonResponse(result, 200);
  } catch (error) {
    const formatted = formatApiError(error);
    return jsonResponse({ error: formatted.message }, formatted.status);
  }
}
