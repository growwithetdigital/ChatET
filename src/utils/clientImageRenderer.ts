export interface ClientRenderedImageResult {
  url: string;
  model: string;
  width: number;
  height: number;
}

const roundTo16 = (val: number, min = 512, max = 1344): number => {
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped / 16) * 16;
};

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid image blob'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });

async function tryGradioSpace(
  endpoint: string,
  payloadData: any[],
  modelLabel: string,
  width: number,
  height: number,
  timeoutMs = 22000
): Promise<ClientRenderedImageResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const submitRes = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payloadData }),
    });
    if (!submitRes.ok) return null;
    const submitJson = await submitRes.json().catch(() => null);
    const eventId = submitJson?.event_id;
    if (!eventId) return null;

    const sseRes = await fetch(`${endpoint}/${eventId}`, {
      signal: controller.signal,
    });
    if (!sseRes.ok) return null;
    const sseText = await sseRes.text();
    const urlMatch = sseText.match(/https:\/\/[^"\s]+\.(?:webp|png|jpg|jpeg)/i);
    if (!urlMatch) return null;

    const imgRes = await fetch(urlMatch[0], { signal: controller.signal });
    if (!imgRes.ok) return null;
    const ct = imgRes.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) return null;
    const blob = await imgRes.blob();
    if (blob.size < 2500) return null;
    const dataUrl = await blobToDataUrl(blob);
    return { url: dataUrl, model: modelLabel, width, height };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function trySubnpClient(
  prompt: string,
  width: number,
  height: number,
  timeoutMs = 16000
): Promise<ClientRenderedImageResult | null> {
  for (const model of ['flux', 'turbo']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('https://subnp.com/api/free/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, model }),
      });
      if (!res.ok) continue;
      const text = await res.text();
      const events = text
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => {
          try {
            return JSON.parse(line.slice(5).trim());
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      const completed = events.find((e) => e.imageUrl && (e.status === 'complete' || e.success));
      if (!completed?.imageUrl) continue;

      const imgRes = await fetch(completed.imageUrl, { signal: controller.signal });
      if (!imgRes.ok) continue;
      const blob = await imgRes.blob();
      if (blob.size < 2500) continue;
      const dataUrl = await blobToDataUrl(blob);
      return { url: dataUrl, model: `subnp-${model}`, width, height };
    } catch {
      // try next subnp model
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function tryPollinationsClient(
  prompt: string,
  width: number,
  height: number,
  seed: number,
  model = 'zimage',
  timeoutMs = 16000
): Promise<ClientRenderedImageResult | null> {
  const w = Math.min(1280, Math.max(512, width));
  const h = Math.min(1280, Math.max(512, height));
  const candidateModels = Array.from(new Set([model, 'zimage', 'flux', 'sana']));

  for (const m of candidateModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const directUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        prompt
      )}?width=${w}&height=${h}&model=${encodeURIComponent(m)}&seed=${seed}&nologo=true`;
      const res = await fetch(directUrl, {
        signal: controller.signal,
        headers: { Accept: 'image/*' },
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.startsWith('image/')) continue;
      const blob = await res.blob();
      if (blob.size < 2500) continue;
      const dataUrl = await blobToDataUrl(blob);
      return { url: dataUrl, model: m, width: w, height: h };
    } catch {
      // try next model
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Browser-origin multi-provider image renderer.
 * Runs directly from the user's browser IP so shared server datacenter rate limits
 * (Cloud Run / Vercel) never block image generation.
 */
export async function renderImageViaBrowserDiffusion(params: {
  prompt: string;
  width: number;
  height: number;
  seed?: number;
  model?: string;
}): Promise<ClientRenderedImageResult | null> {
  const cleanPrompt = params.prompt.trim().slice(0, 900);
  const seed = typeof params.seed === 'number' ? params.seed : Math.floor(Math.random() * 900000);
  const hfW = roundTo16(params.width, 512, 1344);
  const hfH = roundTo16(params.height, 512, 1344);

  const aspectRatio =
    hfW > hfH * 1.3 ? '16:9' : hfH > hfW * 1.3 ? '9:16' : hfW > hfH * 1.1 ? '4:3' : '1:1';

  // 1. Hugging Face FLUX.1-schnell (browser IP quota)
  const fluxRes = await tryGradioSpace(
    'https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer',
    [cleanPrompt, seed % 2147483647, false, hfW, hfH, 4],
    'flux-1-schnell',
    hfW,
    hfH
  );
  if (fluxRes) return fluxRes;

  // 2. Hugging Face SD 3.5 Large Turbo
  const sd35Res = await tryGradioSpace(
    'https://stabilityai-stable-diffusion-3-5-large-turbo.hf.space/gradio_api/call/infer',
    [cleanPrompt, '', seed % 2147483647, false, hfW, hfH, 0, 4],
    'sd3.5-large-turbo',
    hfW,
    hfH
  );
  if (sd35Res) return sd35Res;

  // 3. Hugging Face Qwen-Image
  const qwenRes = await tryGradioSpace(
    'https://qwen-qwen-image.hf.space/gradio_api/call/infer',
    [cleanPrompt, seed % 2147483647, false, aspectRatio, 4, 20, true],
    'qwen-image',
    hfW,
    hfH,
    24000
  );
  if (qwenRes) return qwenRes;

  // 4. Pollinations from user's own IP
  const pollRes = await tryPollinationsClient(
    cleanPrompt,
    params.width,
    params.height,
    seed,
    params.model || 'zimage'
  );
  if (pollRes) return pollRes;

  // 5. SubNP multi-engine
  const subnpRes = await trySubnpClient(cleanPrompt, params.width, params.height);
  if (subnpRes) return subnpRes;

  return null;
}

/**
 * Fetches an image from a server URL (like /api/image/proxy?...); if the server route returns
 * non-200 / non-image (e.g. datacenter rate limit), seamlessly falls back to browser diffusion.
 */
export async function resolveImageWithFallback(params: {
  serverUrl: string;
  prompt: string;
  width: number;
  height: number;
  seed?: number;
  model?: string;
}): Promise<ClientRenderedImageResult | null> {
  try {
    const res = await fetch(params.serverUrl);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.startsWith('image/')) {
      const blob = await res.blob();
      if (blob.size >= 2500) {
        const dataUrl = await blobToDataUrl(blob);
        return {
          url: dataUrl,
          model: params.model || 'flux',
          width: params.width,
          height: params.height,
        };
      }
    }
  } catch {
    // fall through to browser diffusion
  }

  return renderImageViaBrowserDiffusion({
    prompt: params.prompt,
    width: params.width,
    height: params.height,
    seed: params.seed,
    model: params.model,
  });
}
