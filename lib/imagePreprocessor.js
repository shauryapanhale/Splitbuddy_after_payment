// lib/imagePreprocessor.js

export const PROCESSOR_HTML = `
<!DOCTYPE html>
<html><head><meta charset="utf-8"></head><body>
<canvas id="c"></canvas>
<script>

// Fast separable box blur using sliding window - O(n) per pass
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    let sum = 0, cnt = 0;
    for (let k = 0; k <= Math.min(r, w - 1); k++) { sum += src[y * w + k]; cnt++; }
    tmp[y * w] = sum / cnt;
    for (let x = 0; x < w - 1; x++) {
      if (x + r + 1 < w) { sum += src[y * w + x + r + 1]; cnt++; }
      if (x - r     >= 0) { sum -= src[y * w + x - r    ]; cnt--; }
      tmp[y * w + x + 1] = sum / cnt;
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    let sum = 0, cnt = 0;
    for (let k = 0; k <= Math.min(r, h - 1); k++) { sum += tmp[k * w + x]; cnt++; }
    dst[x] = sum / cnt;
    for (let y = 0; y < h - 1; y++) {
      if (y + r + 1 < h) { sum += tmp[(y + r + 1) * w + x]; cnt++; }
      if (y - r     >= 0) { sum -= tmp[(y - r    ) * w + x]; cnt--; }
      dst[(y + 1) * w + x] = sum / cnt;
    }
  }
  return dst;
}

function processImage(base64) {
  const img = new Image();

  img.onerror = function () {
    window.ReactNativeWebView.postMessage(JSON.stringify({ error: 'Image load failed' }));
  };

  img.onload = function () {
    try {
      const canvas = document.getElementById('c');
      const ctx    = canvas.getContext('2d');

      canvas.width  = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const w     = canvas.width;
      const h     = canvas.height;
      const total = w * h;
      const id    = ctx.getImageData(0, 0, w, h);
      const d     = id.data;

      // ── STEP 1: Grayscale ─────────────────────────────────────────────────
      // Removes color noise, reduces data — makes text universally readable
      const gray = new Uint8ClampedArray(total);
      for (let i = 0, j = 0; i < d.length; i += 4, j++) {
        gray[j] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
      }

      // ── STEP 2: Shadow & Uneven Lighting Removal ──────────────────────────
      // Estimate local background illumination using a large blur (radius 60)
      // Then divide each pixel by its local background — shadows disappear
      const bg       = boxBlur(gray, w, h, 60);
      const noShadow = new Uint8ClampedArray(total);
      for (let i = 0; i < total; i++) {
        noShadow[i] = Math.min(255, Math.round((gray[i] / Math.max(bg[i], 1)) * 220));
      }

      // ── STEP 3: Contrast Stretching ───────────────────────────────────────
      // Stretch the pixel range to full 0-255 so faint text becomes bold
      let lo = 255, hi = 0;
      for (let i = 0; i < total; i++) {
        if (noShadow[i] < lo) lo = noShadow[i];
        if (noShadow[i] > hi) hi = noShadow[i];
      }
      const range      = hi - lo || 1;
      const stretched  = new Uint8ClampedArray(total);
      for (let i = 0; i < total; i++) {
        stretched[i] = Math.round(((noShadow[i] - lo) / range) * 255);
      }

      // ── STEP 4: Unsharp Mask (Deblur / Sharpen) ───────────────────────────
      // Subtract a blurred copy from the original → edges pop out
      // AMOUNT controls sharpening strength (1.8 = strong, 1.2 = gentle)
      const blurSmall = boxBlur(stretched, w, h, 2);
      const AMOUNT    = 1.8;
      const sharpened = new Uint8ClampedArray(total);
      for (let i = 0; i < total; i++) {
        sharpened[i] = Math.max(0, Math.min(255,
          Math.round(stretched[i] + AMOUNT * (stretched[i] - blurSmall[i]))
        ));
      }

      // ── STEP 5: Noise Reduction ───────────────────────────────────────────
      // Light median-like smoothing using radius-1 box blur to remove speckles
      const denoised = boxBlur(sharpened, w, h, 1);
      const final    = new Uint8ClampedArray(total);
      for (let i = 0; i < total; i++) {
        // Blend: 70% sharpened + 30% denoised keeps edges sharp but removes salt noise
        final[i] = Math.round(0.7 * sharpened[i] + 0.3 * denoised[i]);
      }

      // ── Write back to canvas as grayscale ─────────────────────────────────
      for (let i = 0, j = 0; i < d.length; i += 4, j++) {
        d[i] = d[i + 1] = d[i + 2] = final[j];
        d[i + 3] = 255;
      }
      ctx.putImageData(id, 0, 0);

      // Return processed base64 (strip the data:image/jpeg;base64, prefix)
      const result = canvas.toDataURL('image/jpeg', 0.95);
      window.ReactNativeWebView.postMessage(result.split(',')[1]);

    } catch (err) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ error: err.message }));
    }
  };

  img.src = 'data:image/jpeg;base64,' + base64;
}

// Listen for messages from React Native (document = Android, window = iOS)
document.addEventListener('message', function (e) { processImage(e.data); });
window.addEventListener('message',   function (e) { processImage(e.data); });

</script>
</body></html>
`;
