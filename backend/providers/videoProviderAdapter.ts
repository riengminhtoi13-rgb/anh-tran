import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getModelCooldown, markModelCooldown, mediaBetaAi, parseGeminiError } from './geminiClient.ts';
import { MEDIA_DIR, sanitizeFilename } from '../storage/mediaStore.ts';

export interface SceneVideoRequest {
  sceneId: string;
  sourceImageBase64?: string;
  sourceImageMimeType?: string;
  referenceImageUrl?: string;
  motionPrompt: string;
  cameraMovement: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  maxRetries?: number;
  onRetryAttempt?: (attempt: number, reason: string) => void;
}

export interface SceneVideoResult {
  sceneId: string;
  provider: string;
  model: string;
  status: 'COMPLETED' | 'FALLBACK_ANIMATED' | 'FAILED';
  videoUrl?: string;
  usedReferenceImage?: boolean;
  attempts: number;
  fallbackReason?: string;
  message: string;
}

export interface VideoProviderAdapter {
  readonly id: string;
  readonly modelName: string;
  generateSceneClip(req: SceneVideoRequest): Promise<SceneVideoResult>;
}

const ASSETS_IMAGES_DIR = path.resolve(process.cwd(), 'src/assets/images');

function resolveReferenceImageFromUrl(url?: string): { data: string; mime_type: string } | null {
  if (!url) return null;
  let filePath: string | null = null;

  if (url.startsWith('/api/media/')) {
    const fileName = decodeURIComponent(url.replace('/api/media/', '').split('?')[0]);
    filePath = sanitizeFilename(fileName);
  } else if (url.startsWith('/src/assets/images/')) {
    const base = path.basename(url.split('?')[0]);
    if (!/^[a-zA-Z0-9._-]+$/.test(base)) return null;
    const candidate = path.resolve(ASSETS_IMAGES_DIR, base);
    if (candidate.startsWith(ASSETS_IMAGES_DIR + path.sep)) {
      filePath = candidate;
    }
  }

  if (!filePath || !fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime_type =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/png';
  return { data: buf.toString('base64'), mime_type };
}

export class OmniFlashVideoAdapter implements VideoProviderAdapter {
  readonly id = 'google_omni_flash';
  readonly modelName = 'gemini-omni-1.2-flash';

  async generateSceneClip(req: SceneVideoRequest): Promise<SceneVideoResult> {
    const maxRetries = Math.max(0, Math.min(3, req.maxRetries ?? 2));
    const cd = getModelCooldown(this.modelName);
    if (cd.cooling) {
      return {
        sceneId: req.sceneId,
        provider: this.id,
        model: this.modelName,
        status: 'FALLBACK_ANIMATED',
        usedReferenceImage: Boolean(req.sourceImageBase64 || req.referenceImageUrl),
        attempts: 0,
        fallbackReason: 'QUOTA_COOLDOWN',
        message:
          'Model tạo video AI đang tạm nghỉ do hết hạn mức/cần Paid API key. Hệ thống đã chuyển sang Animated Video (Ken Burns + Đồ họa Toán SVG + âm thanh) để đảm bảo xuất video mượt mà.',
      };
    }

    const clampedDur = Math.max(3, Math.min(15, Math.round(req.durationSec)));
    const fullPrompt = `${req.motionPrompt}. Camera movement: ${req.cameraMovement}. Smooth educational animation, consistent character identity, leave math board clean without garbled text.`;

    let refImg: { data: string; mime_type: string } | null = null;
    if (req.sourceImageBase64 && req.sourceImageMimeType) {
      refImg = { data: req.sourceImageBase64, mime_type: req.sourceImageMimeType };
    } else if (req.referenceImageUrl) {
      refImg = resolveReferenceImageFromUrl(req.referenceImageUrl);
    }

    const input = refImg
      ? [
          {
            type: 'image' as const,
            mime_type: refImg.mime_type,
            data: refImg.data,
          },
          { type: 'text' as const, text: fullPrompt },
        ]
      : fullPrompt;

    let lastError: unknown;
    let attempts = 0;

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      attempts = attempt;
      try {
        const interaction = await mediaBetaAi.interactions.create(
          {
            model: this.modelName,
            input,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: req.aspectRatio,
              duration: `${clampedDur}s`,
              resolution: '720p',
            },
          },
          { timeout: 300_000 },
        );

        const videoPart = interaction.output_video;
        let videoBuffer: Buffer;
        if (videoPart?.data) {
          videoBuffer = Buffer.from(videoPart.data, 'base64');
        } else if (videoPart?.uri) {
          const parsedUri = new URL(videoPart.uri);
          if (
            parsedUri.protocol !== 'https:' ||
            parsedUri.hostname !== 'generativelanguage.googleapis.com'
          ) {
            throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
          }
          const upstream = await fetch(parsedUri, {
            headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
          });
          if (!upstream.ok) {
            throw new Error(`Video download failed: HTTP ${upstream.status}`);
          }
          videoBuffer = Buffer.from(await upstream.arrayBuffer());
        } else {
          throw new Error(`Không có video trả về (status: ${interaction.status ?? 'unknown'})`);
        }

        const fileName = `veo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`;
        fs.writeFileSync(path.resolve(MEDIA_DIR, fileName), videoBuffer);

        return {
          sceneId: req.sceneId,
          provider: this.id,
          model: this.modelName,
          status: 'COMPLETED',
          videoUrl: `/api/media/${fileName}`,
          usedReferenceImage: Boolean(refImg),
          attempts,
          message: `Đã tạo video AI (${this.modelName}${refImg ? ' · từ ảnh tham chiếu' : ''}) thành công sau ${attempts} lần thử.`,
        };
      } catch (err) {
        lastError = err;
        const parsed = parseGeminiError(err);
        const rawLower = (err instanceof Error ? err.message : String(err)).toLowerCase();

        // Don't burn retries on missing key or paid-tier/quota block
        if (parsed.isPaidRequired || parsed.code === 'API_KEY_INVALID') {
          if (parsed.code === 'QUOTA_EXHAUSTED' || parsed.code === 'PAID_KEY_REQUIRED') {
            markModelCooldown(this.modelName, parsed.code, 10 * 60_000);
          }
          break;
        }

        const isTransient =
          rawLower.includes('503') ||
          rawLower.includes('high demand') ||
          rawLower.includes('unavailable') ||
          rawLower.includes('timeout') ||
          rawLower.includes('econnreset');

        if (isTransient && attempt <= maxRetries) {
          req.onRetryAttempt?.(attempt + 1, parsed.message);
          await new Promise((r) => setTimeout(r, 1200 * attempt));
          continue;
        }
        break;
      }
    }

    const parsed = parseGeminiError(lastError);
    return {
      sceneId: req.sceneId,
      provider: this.id,
      model: this.modelName,
      status: 'FALLBACK_ANIMATED',
      usedReferenceImage: Boolean(refImg),
      attempts,
      fallbackReason: parsed.code,
      message: `${parsed.message} Hệ thống đã chuyển sang chế độ Animated Video (Ken Burns + Đồ họa Toán SVG/KaTeX + đồng bộ âm thanh).`,
    };
  }
}

export const activeVideoProvider: VideoProviderAdapter = new OmniFlashVideoAdapter();
