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

        const data = await analyzeEducationalInput({
          files: normalizedFiles,
          url,
          text,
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
