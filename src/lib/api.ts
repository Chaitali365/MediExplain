export async function safeFetchJson<T>(
  input: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(input, init);
  const rawText = await res.text();
  const contentType = res.headers.get('content-type') || '';

  let data: unknown = null;
  if (rawText) {
    if (contentType.includes('application/json')) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    } else {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }
  }

  if (!res.ok) {
    const serverError =
      data &&
      typeof data === 'object' &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null;

    if (serverError) {
      throw new Error(serverError);
    }

    if (res.status === 413) {
      throw new Error(
        'The uploaded image or PDF is too large for the server. Please upload a smaller image or compress it.'
      );
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        'The server took too long to process this report. Please try a clearer or smaller image, or paste the report text.'
      );
    }
    throw new Error(
      `Request failed (HTTP ${res.status}). Please try again.`
    );
  }

  if (data === null) {
    throw new Error(
      'Received an unexpected response from the server. Please refresh the page and try again.'
    );
  }

  return data as T;
}

/**
 * Resizes and compresses large JPEG/PNG/WebP medical report photos client-side
 * (preserving sharp readable text at max 1600px) so uploads are fast and never
 * trip proxy body-size or timeout limits. PDFs are passed through untouched.
 */
export async function optimizeReportFile(file: File): Promise<File> {
  if (file.type === 'application/pdf') return file;
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= 350 * 1024) return file;

  return new Promise<File>((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      // White background prevents transparent PNGs from turning black in JPEG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const cleanName = file.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg';
          resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
