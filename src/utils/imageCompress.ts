const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_QUALITY = 0.82;
const COMPACT_MAX_DIMENSION = 1280;
const COMPACT_QUALITY = 0.7;
const COMPRESS_THRESHOLD_BYTES = 250 * 1024; // Compress images > 250 KB
const TARGET_COMBINED_BYTES = 3.2 * 1024 * 1024; // Stay comfortably under Vercel's 4.5 MB limit

async function compressSingleImage(
  file: File,
  maxDimension: number,
  quality: number,
  force = false
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return file;
  }

  if (!force && file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: "image/jpeg",
              lastModified: file.lastModified,
            })
          );
        },
        "image/jpeg",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export async function compressImageIfNeeded(file: File): Promise<File> {
  return compressSingleImage(file, DEFAULT_MAX_DIMENSION, DEFAULT_QUALITY, false);
}

export async function prepareFilesForUpload(files: File[]): Promise<File[]> {
  let prepared = await Promise.all(
    files.map((file) => compressSingleImage(file, DEFAULT_MAX_DIMENSION, DEFAULT_QUALITY, false))
  );

  const totalBytes = prepared.reduce((sum, f) => sum + f.size, 0);
  if (prepared.length > 1 && totalBytes > TARGET_COMBINED_BYTES) {
    prepared = await Promise.all(
      prepared.map((file) =>
        compressSingleImage(file, COMPACT_MAX_DIMENSION, COMPACT_QUALITY, true)
      )
    );
  }

  return prepared;
}
