import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  ai,
  audioAi,
  getModelCooldown,
  hasGeminiKey,
  mediaBetaAi,
  parseGeminiError,
} from './geminiClient.ts';

const execFileAsync = promisify(execFile);

export interface ModelProbeResult {
  id: string;
  role: 'director' | 'tts' | 'image' | 'video';
  available: boolean;
  apiMethod: string;
  tier: 'free_or_standard' | 'paid_required';
  note: string;
}

export interface SystemCapabilities {
  checkedAt: number;
  geminiKeyPresent: boolean;
  ffmpegAvailable: boolean;
  discoveredModelCount: number;
  deprecatedModelsExcluded: boolean;
  models: ModelProbeResult[];
  recommendedVideoMode: 'veo_ai' | 'animated_video';
}

const DEPRECATED_PATTERNS = [
  'gemini-1.0',
  'gemini-1.5',
  'gemini-2.0',
  'gemini-pro',
  'text-bison',
  'chat-bison',
];

function isDeprecatedModel(name: string): boolean {
  const lower = name.toLowerCase();
  return DEPRECATED_PATTERNS.some((p) => lower.includes(p));
}

let cachedCapabilities: SystemCapabilities | null = null;
let lastCheckedMs = 0;

async function checkFfmpeg(): Promise<boolean> {
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

async function discoverActiveCatalog(): Promise<Set<string>> {
  const active = new Set<string>();
  if (!hasGeminiKey()) return active;
  try {
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    for await (const m of pager) {
      const shortName = (m.name || '').replace(/^models\//, '');
      if (shortName && !isDeprecatedModel(shortName)) {
        active.add(shortName);
      }
    }
  } catch {
    // Fallback to direct models.get probes if list fails
  }
  return active;
}

async function probeModel(
  client: typeof ai,
  catalog: Set<string>,
  modelId: string,
  role: ModelProbeResult['role'],
  apiMethod: string,
  tier: ModelProbeResult['tier'],
): Promise<ModelProbeResult> {
  if (isDeprecatedModel(modelId)) {
    return {
      id: modelId,
      role,
      available: false,
      apiMethod,
      tier,
      note: 'Model đã ngừng hỗ trợ và bị loại bỏ.',
    };
  }

  if (!hasGeminiKey()) {
    return {
      id: modelId,
      role,
      available: false,
      apiMethod,
      tier,
      note: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets.',
    };
  }

  const cd = getModelCooldown(modelId);
  if (cd.cooling) {
    return {
      id: modelId,
      role,
      available: false,
      apiMethod,
      tier,
      note: 'Đã chạm giới hạn lượt gọi tạm thời; hệ thống tự động chuyển sang mô hình dự phòng.',
    };
  }

  // Prefer live catalog check first, fall back to direct models.get
  if (catalog.size > 0 && !catalog.has(modelId)) {
    return {
      id: modelId,
      role,
      available: false,
      apiMethod,
      tier,
      note: 'Model chưa khả dụng trên danh mục tài khoản hiện tại.',
    };
  }

  try {
    await client.models.get({ model: modelId });
    return {
      id: modelId,
      role,
      available: true,
      apiMethod,
      tier,
      note:
        tier === 'paid_required'
          ? 'Có trong danh mục Google AI (thực thi yêu cầu Paid key; tự động chuyển Animated Video nếu hết hạn mức).'
          : 'Đang hoạt động trực tiếp trên tài khoản Google AI.',
    };
  } catch (err) {
    const parsed = parseGeminiError(err);
    return {
      id: modelId,
      role,
      available: false,
      apiMethod,
      tier,
      note: parsed.message,
    };
  }
}

export async function inspectSystemCapabilities(forceRefresh = false): Promise<SystemCapabilities> {
  const now = Date.now();
  if (!forceRefresh && cachedCapabilities && now - lastCheckedMs < 60_000) {
    return cachedCapabilities;
  }

  const [ffmpegAvailable, catalog] = await Promise.all([checkFfmpeg(), discoverActiveCatalog()]);

  const [
    directorPrimaryProbe,
    directorFallbackProbe,
    ttsProbe,
    ttsMultiProbe,
    imageProbe,
    videoProbe,
  ] = await Promise.all([
    probeModel(ai, catalog, 'gemini-4-hydrogen', 'director', 'ai.interactions.create', 'free_or_standard'),
    probeModel(
      ai,
      catalog,
      'gemini-3.5-flash-lite',
      'director',
      'ai.interactions.create (fallback)',
      'free_or_standard',
    ),
    probeModel(
      audioAi,
      catalog,
      'gemini-3.8-flash-lite-tts',
      'tts',
      'audioAi.interactions.create (v1beta)',
      'free_or_standard',
    ),
    probeModel(
      audioAi,
      catalog,
      'gemini-3.8-flash-tts',
      'tts',
      'audioAi.interactions.create (v1beta)',
      'free_or_standard',
    ),
    probeModel(
      ai,
      catalog,
      'gemini-3.1-flash-lite-image',
      'image',
      'ai.interactions.create (image)',
      'paid_required',
    ),
    probeModel(
      mediaBetaAi,
      catalog,
      'gemini-omni-1.2-flash',
      'video',
      'mediaBetaAi.interactions.create (v1beta)',
      'paid_required',
    ),
  ]);

  const result: SystemCapabilities = {
    checkedAt: now,
    geminiKeyPresent: hasGeminiKey(),
    ffmpegAvailable,
    discoveredModelCount: catalog.size,
    deprecatedModelsExcluded: true,
    models: [
      directorPrimaryProbe,
      directorFallbackProbe,
      ttsProbe,
      ttsMultiProbe,
      imageProbe,
      videoProbe,
    ],
    recommendedVideoMode: videoProbe.available ? 'veo_ai' : 'animated_video',
  };

  cachedCapabilities = result;
  lastCheckedMs = now;
  return result;
}
