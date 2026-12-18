import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_BYTES,
  MAX_FILES,
  analyzeEducationalInput,
  formatApiError,
  generateBilingualAssessments,
  generateBilingualPresentationDeck,
  translateAssessmentsToMalayalam,
  translateDeckToMalayalam,
  translateStudyMaterialToMalayalam,
  type NormalizedUploadedFile,
} from "./server/analyzeCore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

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
      // Skip multer when the client calls the JSON assessment-generation step
      if (req.is("application/json")) {
        next();
        return;
      }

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
        if (req.is("application/json") && req.body?.action === "generate_assessments") {
          const data = await generateBilingualAssessments({
            title: typeof req.body.title === "string" ? req.body.title : "",
            cefrLevel: typeof req.body.cefrLevel === "string" ? req.body.cefrLevel : "B1",
            sections: Array.isArray(req.body.sections) ? req.body.sections : [],
            goal: typeof req.body.goal === "string" ? req.body.goal : undefined,
            variationSeed:
              typeof req.body.variationSeed === "string" ? req.body.variationSeed : undefined,
            modelPreference:
              typeof req.body.modelPreference === "string"
                ? req.body.modelPreference
                : undefined,
          });
          res.json(data);
          return;
        }

        if (req.is("application/json") && req.body?.action === "generate_deck") {
          const data = await generateBilingualPresentationDeck({
            title: typeof req.body.title === "string" ? req.body.title : "",
            cefrLevel: typeof req.body.cefrLevel === "string" ? req.body.cefrLevel : "B1",
            summaryDe: typeof req.body.summaryDe === "string" ? req.body.summaryDe : undefined,
            summaryEn: typeof req.body.summaryEn === "string" ? req.body.summaryEn : undefined,
            summaryMl: typeof req.body.summaryMl === "string" ? req.body.summaryMl : undefined,
            sections: Array.isArray(req.body.sections) ? req.body.sections : [],
            qaCount: typeof req.body.qaCount === "number" ? req.body.qaCount : undefined,
            quizCount: typeof req.body.quizCount === "number" ? req.body.quizCount : undefined,
            examTitleDe:
              typeof req.body.examTitleDe === "string" ? req.body.examTitleDe : undefined,
            examTotalMarks:
              typeof req.body.examTotalMarks === "number" ? req.body.examTotalMarks : undefined,
            goal: typeof req.body.goal === "string" ? req.body.goal : undefined,
            modelPreference:
              typeof req.body.modelPreference === "string"
                ? req.body.modelPreference
                : undefined,
          });
          res.json(data);
          return;
        }

        if (req.is("application/json") && req.body?.action === "translate_study_ml") {
          const data = await translateStudyMaterialToMalayalam({
            summaryEn: typeof req.body.summaryEn === "string" ? req.body.summaryEn : undefined,
            sections: Array.isArray(req.body.sections) ? req.body.sections : [],
            qaList: Array.isArray(req.body.qaList) ? req.body.qaList : [],
            modelPreference:
              typeof req.body.modelPreference === "string"
                ? req.body.modelPreference
                : undefined,
          });
          res.json(data);
          return;
        }

        if (req.is("application/json") && req.body?.action === "translate_assessments_ml") {
          const data = await translateAssessmentsToMalayalam({
            target: req.body.target === "exam" ? "exam" : "quiz",
            quizList: Array.isArray(req.body.quizList) ? req.body.quizList : undefined,
            examPaper:
              req.body.examPaper && typeof req.body.examPaper === "object"
                ? req.body.examPaper
                : undefined,
            modelPreference:
              typeof req.body.modelPreference === "string"
                ? req.body.modelPreference
                : undefined,
          });
          res.json(data);
          return;
        }

        if (req.is("application/json") && req.body?.action === "translate_deck_ml") {
          const data = await translateDeckToMalayalam({
            deckTitleEn:
              typeof req.body.deckTitleEn === "string" ? req.body.deckTitleEn : undefined,
            subtitleEn:
              typeof req.body.subtitleEn === "string" ? req.body.subtitleEn : undefined,
            slides: Array.isArray(req.body.slides) ? req.body.slides : [],
            modelPreference:
              typeof req.body.modelPreference === "string"
                ? req.body.modelPreference
                : undefined,
          });
          res.json(data);
          return;
        }

        const fileMap = req.files as Record<string, Express.Multer.File[]> | undefined;
        const uploadedFiles: Express.Multer.File[] = [
          ...(fileMap?.files ?? []),
          ...(fileMap?.file ?? []),
        ];

        const normalizedFiles: NormalizedUploadedFile[] = uploadedFiles.map((file) => ({
          name: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          base64Data: file.buffer.toString("base64"),
        }));

        const url = typeof req.body?.url === "string" ? req.body.url : undefined;
        const text = typeof req.body?.text === "string" ? req.body.text : undefined;
        const goal = typeof req.body?.goal === "string" ? req.body.goal : undefined;
        const modelPreference =
          typeof req.body?.modelPreference === "string" ? req.body.modelPreference : undefined;

        const data = await analyzeEducationalInput({
          files: normalizedFiles,
          url,
          text,
          goal,
          modelPreference,
        });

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

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Lesewerk server running on http://0.0.0.0:${PORT}`);
    });
  }
}

createApp();
