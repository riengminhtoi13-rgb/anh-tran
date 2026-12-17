import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { ai, parseGeminiError, withTransientRetry } from '../providers/geminiClient.ts';
import { MEDIA_DIR, sanitizeFilename } from '../storage/mediaStore.ts';

export interface CharacterConsistencyInput {
  id: string;
  name: string;
  roleType?: string;
  appearance: string;
  faceDetails?: string;
  hairStyle?: string;
  outfit: string;
  signatureColor?: string;
  expressionStyle?: string;
  consistencyPrompt?: string;
  styleTag?: string;
  avatarUrl?: string;
  referenceSheetUrl?: string;
}

export interface GenerateImageRequest {
  mode?: 'scene' | 'character_sheet';
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:3';
  characterReference?: string;
  characters?: CharacterConsistencyInput[];
  environment?: string;
  lighting?: string;
  cameraAngle?: string;
  composition?: string;
  visualStyle?: string;
  negativePrompt?: string;
  variationNote?: string;
  seed?: number;
}

export interface GenerateImageResponse {
  available: boolean;
  imageUrl?: string;
  modelUsed?: string;
  seed?: number;
  promptUsed?: string;
  lockedCharacterIds?: string[];
  reason?: string;
  isPaidRequired?: boolean;
  message?: string;
}

const ASSETS_IMAGES_DIR = path.resolve(process.cwd(), 'src/assets/images');

function resolveLocalImageAsBase64(url?: string): { data: string; mime_type: string } | null {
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

  return {
    data: buf.toString('base64'),
    mime_type,
  };
}

/**
 * Remove inline LaTeX / mathematical equations from visual prompts so the
 * image diffusion/generation model focuses purely on visual composition,
 * leaving chalkboard/board areas clean for KaTeX & SVG math overlays.
 */
export function stripMathFromImagePrompt(rawPrompt: string): string {
  return (rawPrompt || '')
    .replace(/\$\$[\s\S]*?\$\$/g, 'clean geometric display board with no written formulas')
    .replace(/\$[^$]*\$/g, 'clean blank math board')
    .replace(/\\(?:sqrt|frac|dfrac|sin|cos|tan|cot|alpha|beta|gamma|Delta|pi|sum|int|cdot|times|le|ge|neq)\b[^,.]*/gi, 'visual geometric illustration')
    .replace(/\b[a-zA-Z]\s*=\s*[-+0-9a-zA-Z^/*().\s√]{1,24}/g, 'clean visual presentation space')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCharacterBlock(c: CharacterConsistencyInput): string {
  if (c.consistencyPrompt?.trim()) {
    return `[ID:${c.id} - ${c.name}] ${c.consistencyPrompt.trim()}`;
  }
  return [
    `[ID:${c.id} - ${c.name}]`,
    c.roleType ? `Role: ${c.roleType}` : '',
    `Appearance: ${c.appearance}`,
    c.faceDetails ? `Face: ${c.faceDetails}` : '',
    c.hairStyle ? `Hair: ${c.hairStyle}` : '',
    `Outfit: ${c.outfit}`,
    c.signatureColor ? `Signature palette: ${c.signatureColor}` : '',
    c.expressionStyle ? `Expression: ${c.expressionStyle}` : '',
    c.styleTag ? `Art style: ${c.styleTag}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export async function generateSceneOrCharacterImage(
  params: GenerateImageRequest,
): Promise<GenerateImageResponse> {
  const mode = params.mode || 'scene';
  const seed = params.seed ?? Math.floor(100000 + Math.random() * 899999);
  const chars = (params.characters || []).slice(0, 2);
  const lockedCharacterIds = chars.map((c) => c.id);

  const sanitizedPrompt = stripMathFromImagePrompt(params.prompt);
  const charTextSpecs = chars.map(formatCharacterBlock).join('; ');

  const textPromptParts =
    mode === 'character_sheet'
      ? [
          `Create a clean Character Reference Sheet turnaround illustration.`,
          sanitizedPrompt,
          charTextSpecs ? `Locked Character Spec: ${charTextSpecs}` : '',
          params.characterReference ? `Character details: ${params.characterReference}` : '',
          `Layout: Show 1 centered front bust portrait alongside 3/4 view and 2 subtle facial expressions (warm smile, explaining thoughtfully) against a clean soft neutral studio background.`,
          `Keep identical facial features, hairstyle, glasses/accessories, outfit colors, and proportions across every pose.`,
          `CRITICAL STRICT RULE: Draw ZERO text, zero character names, zero labels, zero letters, zero numbers, zero math formulas, and zero watermarks anywhere in the image.`,
        ]
      : [
          sanitizedPrompt,
          params.visualStyle ? `Visual Style: ${params.visualStyle}` : '',
          params.environment ? `Environment: ${params.environment}` : '',
          params.lighting ? `Lighting: ${params.lighting}` : '',
          params.cameraAngle ? `Camera Angle: ${params.cameraAngle}` : '',
          params.composition ? `Composition: ${params.composition}` : '',
          charTextSpecs
            ? `STRICT CHARACTER CONSISTENCY LOCK (match reference image(s) identically in face, hair, outfit, and colors): ${charTextSpecs}`
            : params.characterReference
              ? `Consistent Character Reference: ${params.characterReference}`
              : '',
          params.variationNote ? `Regeneration Camera/Framing Variation: ${params.variationNote}` : '',
          `CRITICAL STRICT RULE: Pure visual scene illustration only. Do NOT draw any text, letters, words, numbers, equations, math symbols, LaTeX, or chalk formulas inside the image. Leave any chalkboard, whiteboard, or screen clean and blank for separate SVG/KaTeX overlay.`,
          `Avoid: ${params.negativePrompt || 'text, letters, numbers, equations, math formulas, garbled symbols, distorted faces, extra limbs, watermark'}.`,
        ];

  const promptUsed = textPromptParts.filter(Boolean).join('. ');

  // Build multimodal input blocks with reference sheet / avatar images when available on disk
  const inputBlocks: Array<Record<string, unknown>> = [];
  for (const ch of chars) {
    const refMedia =
      resolveLocalImageAsBase64(ch.referenceSheetUrl) ||
      resolveLocalImageAsBase64(ch.avatarUrl);
    if (refMedia) {
      inputBlocks.push({
        type: 'image',
        mime_type: refMedia.mime_type,
        data: refMedia.data,
      });
    }
  }
  inputBlocks.push({
    type: 'text',
    text: promptUsed,
  });

  const modelCandidates = ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3'] as const;
  let lastError: unknown;

  for (const modelId of modelCandidates) {
    try {
      const interaction = (await withTransientRetry(() =>
        ai.interactions.create({
          model: modelId,
          input: inputBlocks.length > 1 ? inputBlocks : promptUsed,
          response_format: {
            type: 'image',
            aspect_ratio: params.aspectRatio,
          },
          generation_config: {
            seed,
          },
          store: false,
        } as unknown as Parameters<typeof ai.interactions.create>[0]),
      )) as { output_image?: { data?: string; mime_type?: string } };

      const img = interaction.output_image;
      if (!img?.data) {
        return {
          available: false,
          reason: 'NO_IMAGE_OUTPUT',
          promptUsed,
          seed,
          lockedCharacterIds,
          message: 'Mô hình tạo ảnh không trả về dữ liệu hình ảnh.',
        };
      }

      const mime = img.mime_type || 'image/png';
      const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
      const prefix = mode === 'character_sheet' ? 'char_sheet' : 'scene_img';
      const fileName = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.resolve(MEDIA_DIR, fileName), Buffer.from(img.data, 'base64'));

      return {
        available: true,
        imageUrl: `/api/media/${fileName}`,
        modelUsed: modelId,
        seed,
        promptUsed,
        lockedCharacterIds,
      };
    } catch (err) {
      lastError = err;
      const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
      // Only fall back to secondary image model on 404 or transient 503; surface 403/429 paid-tier limits clearly
      if (raw.includes('404') || raw.includes('not_found') || raw.includes('503')) {
        continue;
      }
      break;
    }
  }

  const parsed = parseGeminiError(lastError);
  return {
    available: false,
    reason: parsed.code,
    isPaidRequired: parsed.isPaidRequired,
    promptUsed,
    seed,
    lockedCharacterIds,
    message: parsed.message,
  };
}

export function saveUploadedImageAsset(buffer: Buffer, mimeType: string): { imageUrl: string } {
  const lower = (mimeType || '').toLowerCase();
  const ext = lower.includes('jpeg') || lower.includes('jpg') ? 'jpg' : lower.includes('webp') ? 'webp' : 'png';
  const fileName = `upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.resolve(MEDIA_DIR, fileName), buffer);
  return { imageUrl: `/api/media/${fileName}` };
}
