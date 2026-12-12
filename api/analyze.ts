import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  RequestValidationError,
  analyzeEducationalInput,
  formatApiError,
  type NormalizedUploadedFile,
} from "../server/analyzeCore.ts";

export async function POST(request: Request): Promise<Response> {
  try {
    const formData = await request.formData();

    const rawEntries = [...formData.getAll("files"), formData.get("file")].filter(
      (entry): entry is File =>
        Boolean(entry && typeof entry !== "string" && typeof entry.arrayBuffer === "function")
    );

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

    const files: NormalizedUploadedFile[] = [];
    for (const entry of rawEntries) {
      const buffer = Buffer.from(await entry.arrayBuffer());
      files.push({
        name: entry.name || "document",
        mimeType: entry.type || "application/octet-stream",
        size: entry.size,
        base64Data: buffer.toString("base64"),
      });
    }

    const urlValue = formData.get("url");
    const textValue = formData.get("text");

    const data = await analyzeEducationalInput({
      files,
      url: typeof urlValue === "string" ? urlValue : undefined,
      text: typeof textValue === "string" ? textValue : undefined,
    });

    return Response.json(data, { status: 200 });
  } catch (error: unknown) {
    const formatted = formatApiError(error);
    return Response.json({ error: formatted.message }, { status: formatted.status });
  }
}
