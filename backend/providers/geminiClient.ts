import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY || '';

export const hasGeminiKey = (): boolean =>
  Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);

export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    timeout: 120_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 120_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const mediaBetaAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const DIRECTOR_MODEL_CHAIN = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

const modelCooldownUntil = new Map<string, { until: number; reason: string }>();

export function getModelCooldown(modelId: string): { cooling: boolean; reason?: string } {
  const entry = modelCooldownUntil.get(modelId);
  if (!entry) return { cooling: false };
  if (Date.now() > entry.until) {
    modelCooldownUntil.delete(modelId);
    return { cooling: false };
  }
  return { cooling: true, reason: entry.reason };
}

export function markModelCooldown(modelId: string, reason: string, ms = 10 * 60_000) {
  modelCooldownUntil.set(modelId, { until: Date.now() + ms, reason });
}

export function parseGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
  isPaidRequired: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (!hasGeminiKey() || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'API key Gemini chưa được cấu hình hoặc không hợp lệ. Vui lòng kiểm tra trong Settings > Secrets.',
      isPaidRequired: false,
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('billing') || lower.includes('paid')) {
    return {
      status: 403,
      code: 'PAID_KEY_REQUIRED',
      message: 'Mô hình AI hình ảnh/video này yêu cầu API key trả phí (Paid tier) trong Settings > Secrets.',
      isPaidRequired: true,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      message: 'Đã chạm giới hạn lượt gọi hoặc mô hình yêu cầu gói trả phí. Hệ thống tự động giữ phương án dự phòng an toàn.',
      isPaidRequired: true,
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      code: 'MODEL_BUSY',
      message: 'Máy chủ AI đang quá tải tạm thời. Vui lòng thử lại sau vài giây.',
      isPaidRequired: false,
    };
  }
  return {
    status: 500,
    code: 'AI_REQUEST_FAILED',
    message: raw || 'Không thể xử lý yêu cầu AI. Vui lòng thử lại.',
    isPaidRequired: false,
  };
}

export async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (raw.includes('503') || raw.includes('high demand') || raw.includes('unavailable')) {
      await new Promise((r) => setTimeout(r, 1200));
      return await fn();
    }
    throw err;
  }
}

export interface DirectorInteractionInput {
  input: string | Array<Record<string, unknown>>;
  system_instruction?: string;
  store?: boolean;
  response_format?: {
    type: string;
    mime_type?: string;
    schema?: unknown;
  };
}

export interface DirectorInteractionResult {
  output_text?: string;
}

export async function createDirectorInteraction(
  params: DirectorInteractionInput,
): Promise<{ interaction: DirectorInteractionResult; modelUsed: string }> {
  let lastError: unknown;

  for (const modelId of DIRECTOR_MODEL_CHAIN) {
    const cd = getModelCooldown(modelId);
    if (cd.cooling) continue;

    try {
      const interaction = (await withTransientRetry(() =>
        ai.interactions.create({
          ...params,
          model: modelId,
        } as unknown as Parameters<typeof ai.interactions.create>[0]),
      )) as DirectorInteractionResult;
      return { interaction, modelUsed: modelId };
    } catch (err) {
      lastError = err;
      const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const isFallbackTrigger =
        raw.includes('429') ||
        raw.includes('rate limit') ||
        raw.includes('quota') ||
        raw.includes('resource_exhausted') ||
        raw.includes('503') ||
        raw.includes('high demand') ||
        raw.includes('unavailable') ||
        raw.includes('404') ||
        raw.includes('not_found');

      if (isFallbackTrigger) {
        const cooldownMs = raw.includes('429') || raw.includes('rate limit') ? 30 * 60_000 : 2 * 60_000;
        markModelCooldown(modelId, raw.slice(0, 120), cooldownMs);
        continue;
      }
      throw err;
    }
  }

  // If all models were cooling down, try the primary fallback directly once
  const interaction = (await ai.interactions.create({
    ...params,
    model: DIRECTOR_MODEL_CHAIN[DIRECTOR_MODEL_CHAIN.length - 1],
  } as unknown as Parameters<typeof ai.interactions.create>[0])) as DirectorInteractionResult;
  if (lastError && !interaction) throw lastError;
  return { interaction, modelUsed: DIRECTOR_MODEL_CHAIN[DIRECTOR_MODEL_CHAIN.length - 1] };
}
