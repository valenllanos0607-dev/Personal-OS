/**
 * Preprocesses a receipt screenshot (Mercado Pago, Naranja X, banks)
 * on an offscreen canvas:
 * - Downscales oversized screenshots for faster OCR
 * - Detects dark-mode backgrounds and inverts them to dark-text-on-white
 * - Applies crisp grayscale + contrast stretch
 */
async function preprocessReceiptImage(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
      el.src = objectUrl;
    });

    const maxWidth = 1400;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Estimate average luminance to detect dark-mode screenshots
    let lumaSum = 0;
    const pixelCount = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      lumaSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const isDarkMode = lumaSum / Math.max(1, pixelCount) < 128;

    // Convert to high-contrast grayscale (inverting dark mode)
    const contrast = 1.45;
    for (let i = 0; i < data.length; i += 4) {
      let luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (isDarkMode) luma = 255 - luma;
      luma = (luma - 128) * contrast + 128;
      const clamped = Math.max(0, Math.min(255, Math.round(luma)));
      data[i] = clamped;
      data[i + 1] = clamped;
      data[i + 2] = clamped;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractTextFromReceiptImage(file, onProgress) {
  onProgress?.(5, 'Preparando captura...');
  const processedInput = await preprocessReceiptImage(file);

  onProgress?.(15, 'Cargando motor OCR (es)...');
  const { createWorker } = await import('tesseract.js');

  const worker = await createWorker('spa', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const pct = Math.round(25 + m.progress * 70);
        onProgress?.(pct, `Leyendo comprobante (${pct}%)...`);
      }
    },
  });

  try {
    const result = await worker.recognize(processedInput);
    onProgress?.(100, 'Lectura completada');
    return String(result?.data?.text || '').trim();
  } finally {
    await worker.terminate();
  }
}
