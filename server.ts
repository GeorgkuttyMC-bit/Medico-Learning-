import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type, type Schema } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
const MAX_FILES = 6;
const MAX_TOTAL_BYTES = 35 * 1024 * 1024; // 35 MB combined per request
const MAX_TEXT_CHARS = 20000;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: MAX_FILES,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Unsupported file type. Please upload a JPEG, PNG, WebP, GIF image, or a PDF document."
        )
      );
    }
  },
});

const studyMaterialSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: "Concise German title of the educational material (with brief English subtitle if helpful).",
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
          germanExplanation: {
            type: Type.STRING,
            description: "Clear, student-friendly explanation of the key concept or grammar in simple German.",
          },
          englishExplanation: {
            type: Type.STRING,
            description: "English meaning of the German explanation.",
          },
          keyVocabulary: {
            type: Type.ARRAY,
            description: "2 to 4 notable German words or expressions from this section with English meanings and brief grammar notes (e.g. article/plural or verb tense).",
            items: {
              type: Type.OBJECT,
              properties: {
                termDe: { type: Type.STRING },
                termEn: { type: Type.STRING },
                note: { type: Type.STRING },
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
      type: Type.ARRAY,
      description: "3 to 6 comprehension questions and model answers in both German and English.",
      items: {
        type: Type.OBJECT,
        properties: {
          questionDe: { type: Type.STRING },
          questionEn: { type: Type.STRING },
          answerDe: { type: Type.STRING },
          answerEn: { type: Type.STRING },
        },
        required: ["questionDe", "questionEn", "answerDe", "answerEn"],
      },
    },
    quizList: {
      type: Type.ARRAY,
      description:
        "4 to 6 multiple-choice quiz questions directly based on the source content, vocabulary, and grammar.",
      items: {
        type: Type.OBJECT,
        properties: {
          questionDe: { type: Type.STRING },
          questionEn: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            description: "Exactly 4 answer choices in German with English meanings.",
            items: {
              type: Type.OBJECT,
              properties: {
                textDe: { type: Type.STRING },
                textEn: { type: Type.STRING },
              },
              required: ["textDe", "textEn"],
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
  },
  required: ["title", "cefrLevel", "summaryDe", "summaryEn", "sections", "qaList", "quizList"],
};

const SYSTEM_INSTRUCTION = `You are a German-English educational linguist and study coach.
Given German educational material (one or more worksheet photos, PDF documents, web articles, or passages):
1. Accurately extract and preserve the German content, organizing it into logical, digestible study sections (2 to 6 sections for a single document, or up to 10 sections when synthesizing multiple pages or documents in order).
2. Detect the CEFR proficiency level (A1, A2, B1, B2, C1, or C2) accurately.
3. For every section, provide:
   - germanText: faithful German passage/excerpt
   - germanExplanation: clear, pedagogical explanation in simpler German covering meaning, context, or notable grammar
   - englishTranslation: natural English translation of germanText
   - englishExplanation: clear English equivalent of germanExplanation
   - keyVocabulary: 2 to 4 important terms with article/gender or grammar note
4. Create 3 to 6 comprehension Q&A pairs in both German and English so students can self-test understanding across the full material.
5. Create 4 to 6 multiple-choice quiz questions (quizList) directly grounded in the content, vocabulary, and grammar of the material. Each quiz question must have exactly 4 distinct options (with textDe and textEn), a valid zero-based correctIndex (0–3), and a brief bilingual explanation (explanationDe, explanationEn). Vary the position of correctIndex across questions.
If the source contains mixed languages or English instructions around German content, focus the German blocks on the German educational material and ensure both German and English fields are thoroughly completed.`;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets."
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

  // IPv4 loopback, private, link-local, or CGNAT ranges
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

  // IPv6 private / link-local ranges
  if (
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  ) {
    return true;
  }

  return false;
}

function validatePublicUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error("Please enter a valid web URL (up to 2,048 characters).");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL format. Include https:// at the beginning of the link.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// web links are supported.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not supported.");
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("Local or private network URLs cannot be analyzed.");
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

function formatApiError(error: unknown): { status: number; message: string } {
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
        "Unable to authenticate with Gemini. Please verify your API key in Settings > Secrets.",
    };
  }

  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "API rate limit or quota reached. Please wait a moment and try again, or check your API key billing tier in Settings > Secrets.",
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

async function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post(
    "/api/analyze",
    (req: Request, res: Response, next: NextFunction) => {
      upload.fields([
        { name: "files", maxCount: MAX_FILES },
        { name: "file", maxCount: 1 },
      ])(req, res, (err: unknown) => {
        if (err) {
          let message = "Invalid file upload.";
          if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
              message = "One of the files exceeds the 15 MB per-file limit.";
            } else if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
              message = `You can upload up to ${MAX_FILES} documents at a time.`;
            } else {
              message = err.message;
            }
          } else if (err instanceof Error) {
            message = err.message;
          }
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      try {
        const ai = getAiClient();
        const fileMap = req.files as Record<string, Express.Multer.File[]> | undefined;
        const uploadedFiles: Express.Multer.File[] = [
          ...(fileMap?.files ?? []),
          ...(fileMap?.file ?? []),
        ];
        const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
        const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";

        if (uploadedFiles.length === 0 && !rawUrl && !rawText) {
          res.status(400).json({
            error:
              "Please provide one or more images or PDF documents, a web URL, or German text to analyze.",
          });
          return;
        }

        const basePrompt =
          "Analyze this German educational content. Break it into logical sections, explain each concept clearly in German, and provide the English translation and English explanation directly beneath each German block. Also extract key vocabulary, generate comprehension Q&A in both German and English, and create a multiple-choice bilingual quiz testing the content.";

        if (uploadedFiles.length > 0) {
          if (uploadedFiles.length > MAX_FILES) {
            res.status(400).json({
              error: `You can analyze up to ${MAX_FILES} documents at once.`,
            });
            return;
          }

          const totalBytes = uploadedFiles.reduce((sum, f) => sum + f.size, 0);
          if (totalBytes > MAX_TOTAL_BYTES) {
            res.status(400).json({
              error:
                "Combined file size exceeds 35 MB. Remove a file or analyze them as separate study sheets.",
            });
            return;
          }

          const parts: Array<
            { text: string } | { inlineData: { data: string; mimeType: string } }
          > = [
            {
              text:
                uploadedFiles.length > 1
                  ? `${basePrompt}\n\nYou are receiving ${uploadedFiles.length} German educational documents/pages in sequence. Read all ${uploadedFiles.length} documents in order and synthesize them into one cohesive bilingual study sheet covering all documents.`
                  : basePrompt,
            },
          ];

          uploadedFiles.forEach((file, idx) => {
            if (uploadedFiles.length > 1) {
              const safeName = file.originalname.replace(/[\r\n]/g, " ").slice(0, 120);
              parts.push({ text: `Document ${idx + 1} of ${uploadedFiles.length} (${safeName}):` });
            }
            parts.push({
              inlineData: {
                data: file.buffer.toString("base64"),
                mimeType: file.mimetype,
              },
            });
          });

          const response = await withRetry(() =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: { parts },
              config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                responseSchema: studyMaterialSchema,
              },
            })
          );

          const data = parseJsonResponse(response.text);
          res.json(data);
          return;
        }

        if (rawUrl) {
          let safeUrl: string;
          try {
            safeUrl = validatePublicUrl(rawUrl);
          } catch (validationErr) {
            res.status(400).json({
              error:
                validationErr instanceof Error
                  ? validationErr.message
                  : "Invalid URL provided.",
            });
            return;
          }

          try {
            const response = await withRetry(() =>
              ai.models.generateContent({
                model: MODEL_NAME,
                contents: `${basePrompt}\n\nAnalyze the German educational content at this URL: ${safeUrl}`,
                config: {
                  systemInstruction: SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  responseSchema: studyMaterialSchema,
                  tools: [{ urlContext: {} }],
                },
              })
            );

            const data = parseJsonResponse(response.text);
            res.json(data);
            return;
          } catch (urlStepErr: unknown) {
            // Fallback: if urlContext + structured JSON schema cannot run in a single call,
            // extract with urlContext first, then structure into the strict schema.
            const status = (urlStepErr as { status?: number })?.status;
            if (status !== 400) {
              throw urlStepErr;
            }

            const extracted = await withRetry(() =>
              ai.models.generateContent({
                model: MODEL_NAME,
                contents: `Read the German educational article or study page at ${safeUrl} and extract the full German title and main German educational text accurately without summarizing away key details.`,
                config: {
                  tools: [{ urlContext: {} }],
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
                model: MODEL_NAME,
                contents: `${basePrompt}\n\nSource URL: ${safeUrl}\n\nExtracted Content:\n${extractedText}`,
                config: {
                  systemInstruction: SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  responseSchema: studyMaterialSchema,
                },
              })
            );

            const data = parseJsonResponse(structured.text);
            res.json(data);
            return;
          }
        }

        // Direct German text passage mode
        if (rawText.length > MAX_TEXT_CHARS) {
          res.status(400).json({
            error: `Text passage is too long (${rawText.length.toLocaleString()} characters). Please keep passages under ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
          });
          return;
        }

        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: `${basePrompt}\n\nGerman Passage:\n${rawText}`,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: studyMaterialSchema,
            },
          })
        );

        const data = parseJsonResponse(response.text);
        res.json(data);
      } catch (error: unknown) {
        const formatted = formatApiError(error);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Lesewerk server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
