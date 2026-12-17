import express from 'express';
import fs from 'fs';
import multer from 'multer';
import { hasGeminiKey, parseGeminiError } from '../providers/geminiClient.ts';
import { inspectSystemCapabilities } from '../providers/modelCapabilities.ts';
import { activeVideoProvider } from '../providers/videoProviderAdapter.ts';
import { extractUploadedDocument } from '../services/documentService.ts';
import {
  analyzeLessonWithDirector,
  directStoryboardScenes,
  generatePostVideoQuiz,
  rewriteSingleSceneWithDirector,
} from '../services/directorService.ts';
import {
  generateSceneOrCharacterImage,
  saveUploadedImageAsset,
} from '../services/imageService.ts';
import { generateSpeechAudio } from '../services/ttsService.ts';
import { runQualityControlCheck } from '../services/qualityControlService.ts';
import { renderProjectMp4, verifyRenderedMp4 } from '../video/ffmpegEditor.ts';
import { renderLatexToSvgServer } from '../services/mathSvgService.ts';
import {
  getVideoJob,
  retryVideoJob,
  startFinalRenderJob,
  startSceneVideoJob,
} from '../services/videoJobService.ts';
import { MEDIA_DIR, sanitizeFilename } from '../storage/mediaStore.ts';

export const apiRouter = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, geminiConfigured: hasGeminiKey(), mediaDirReady: fs.existsSync(MEDIA_DIR) });
});

// Runtime model & engine capability discovery
apiRouter.get('/system/capabilities', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1';
    const caps = await inspectSystemCapabilities(refresh);
    res.json(caps);
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

// Render LaTeX formula into crisp standalone MathJax SVG
apiRouter.post('/math/svg', (req, res) => {
  const { latex, color, displayMode, targetHeightPx, maxWidthPx } = req.body || {};
  const result = renderLatexToSvgServer(String(latex || ''), {
    color: color ? String(color) : undefined,
    displayMode: typeof displayMode === 'boolean' ? displayMode : true,
    targetHeightPx: typeof targetHeightPx === 'number' ? targetHeightPx : undefined,
    maxWidthPx: typeof maxWidthPx === 'number' ? maxWidthPx : undefined,
  });
  res.json(result);
});

// Serve generated media files securely with byte-range playback & clean download support
apiRouter.get('/media/:filename', (req, res) => {
  const safePath = sanitizeFilename(req.params.filename);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Không tìm thấy tệp phương tiện.' });
    return;
  }
  const lower = req.params.filename.toLowerCase();
  if (lower.endsWith('.mp4')) res.type('video/mp4');
  else if (lower.endsWith('.wav')) res.type('audio/wav');
  else if (lower.endsWith('.png')) res.type('image/png');
  else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) res.type('image/jpeg');
  else if (lower.endsWith('.webp')) res.type('image/webp');

  if (req.query.download === '1') {
    const cleanDownloadName = req.params.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.download(safePath, cleanDownloadName);
    return;
  }
  res.sendFile(safePath);
});

// Extract PDF, DOCX, PPTX, TXT, or Image
apiRouter.post('/lesson/extract', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({
        error:
          uploadErr instanceof Error && uploadErr.message.includes('File too large')
            ? 'Tệp tải lên vượt quá giới hạn 20MB.'
            : uploadErr instanceof Error
              ? uploadErr.message
              : 'Lỗi tải tệp lên máy chủ.',
      });
      return;
    }
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Vui lòng chọn một tệp tài liệu để tải lên.' });
        return;
      }
      const result = await extractUploadedDocument(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
      );
      res.json(result);
    } catch (err) {
      const parsed = parseGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
    }
  });
});

// AI Director: Analyze lesson & objectives
apiRouter.post('/lesson/analyze', async (req, res) => {
  try {
    const { title, subject, grade, textbook, learningObjectives, content } = req.body || {};
    if (!title || !content) {
      res.status(400).json({ error: 'Vui lòng nhập tên bài học và nội dung tài liệu.' });
      return;
    }
    const { analysis, modelUsed } = await analyzeLessonWithDirector({
      title: String(title),
      subject: String(subject || 'Toán'),
      grade: String(grade || '7'),
      textbook: String(textbook || 'Kết nối tri thức với cuộc sống'),
      learningObjectives: learningObjectives ? String(learningObjectives) : undefined,
      content: String(content),
    });
    res.json({ analysis, modelUsed });
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// AI Director: Generate 8-12 mixed-style storyboard scenes
apiRouter.post('/director/storyboard', async (req, res) => {
  try {
    const { lesson, analysis, settings } = req.body || {};
    if (!lesson || !analysis || !settings) {
      res.status(400).json({ error: 'Thiếu dữ liệu bài học hoặc thiết lập sản xuất.' });
      return;
    }
    const { scenes, modelUsed } = await directStoryboardScenes(lesson, analysis, settings);
    res.json({ scenes, modelUsed });
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// AI Director: Rewrite a single scene based on teacher instruction
apiRouter.post('/director/rewrite-scene', async (req, res) => {
  try {
    const {
      lesson,
      scene,
      sceneIndex,
      instruction,
      language,
      mainCharacterName,
      sideCharacterName,
    } = req.body || {};
    if (!lesson || !scene) {
      res.status(400).json({ error: 'Thiếu dữ liệu bài học hoặc cảnh cần viết lại.' });
      return;
    }
    const result = await rewriteSingleSceneWithDirector({
      lesson,
      scene,
      sceneIndex: Number(sceneIndex) || 0,
      instruction: instruction ? String(instruction) : undefined,
      language,
      mainCharacterName,
      sideCharacterName,
    });
    res.json(result);
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// Image Generation Engine Endpoint (Scene & Character Reference Sheet)
apiRouter.post('/image/generate', async (req, res) => {
  try {
    const {
      mode,
      prompt,
      aspectRatio,
      characterReference,
      characters,
      environment,
      lighting,
      cameraAngle,
      composition,
      visualStyle,
      negativePrompt,
      variationNote,
      seed,
    } = req.body || {};
    if (!prompt) {
      res.status(400).json({ error: 'Thiếu mô tả hình ảnh.' });
      return;
    }
    const result = await generateSceneOrCharacterImage({
      mode: mode === 'character_sheet' ? 'character_sheet' : 'scene',
      prompt: String(prompt),
      aspectRatio: aspectRatio || '16:9',
      characterReference: characterReference ? String(characterReference) : undefined,
      characters: Array.isArray(characters) ? characters : undefined,
      environment: environment ? String(environment) : undefined,
      lighting: lighting ? String(lighting) : undefined,
      cameraAngle: cameraAngle ? String(cameraAngle) : undefined,
      composition: composition ? String(composition) : undefined,
      visualStyle: visualStyle ? String(visualStyle) : undefined,
      negativePrompt: negativePrompt ? String(negativePrompt) : undefined,
      variationNote: variationNote ? String(variationNote) : undefined,
      seed: typeof seed === 'number' ? seed : undefined,
    });
    res.json(result);
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// Upload custom Character Reference or Scene Background image
apiRouter.post('/image/upload', (req, res) => {
  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({
        error: uploadErr instanceof Error ? uploadErr.message : 'Lỗi tải ảnh lên máy chủ.',
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Vui lòng chọn tệp hình ảnh.' });
      return;
    }
    if (!req.file.mimetype.startsWith('image/')) {
      res.status(400).json({ error: 'Chỉ hỗ trợ tải lên hình ảnh (PNG, JPG, WEBP).' });
      return;
    }
    const { imageUrl } = saveUploadedImageAsset(req.file.buffer, req.file.mimetype);
    res.json({ imageUrl });
  });
});

// Voice & Audio Studio Endpoint
apiRouter.post('/tts/generate', async (req, res) => {
  try {
    const {
      text,
      textEn,
      languageMode,
      bilingualOrder,
      voicePreset,
      voiceStyleLabel,
      emotion,
      speakingRate,
      multiSpeaker,
    } = req.body || {};
    if (!text && !textEn && (!multiSpeaker || multiSpeaker.length === 0)) {
      res.status(400).json({ error: 'Vui lòng nhập lời thoại để tạo giọng đọc.' });
      return;
    }
    const result = await generateSpeechAudio({
      text: String(text || ''),
      textEn: textEn ? String(textEn) : undefined,
      languageMode: languageMode || 'vi',
      bilingualOrder: bilingualOrder || 'en_first',
      voicePreset,
      voiceStyleLabel,
      emotion,
      speakingRate,
      multiSpeaker,
    });
    res.json(result);
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// Video Provider Adapter: Per-scene AI video generation with graceful Animated Video fallback
apiRouter.post('/video/generate-scene', async (req, res) => {
  try {
    const {
      sceneId,
      motionPrompt,
      cameraMovement,
      aspectRatio,
      durationSec,
      sourceImageBase64,
      sourceImageMimeType,
      referenceImageUrl,
      maxRetries,
    } = req.body || {};
    if (!motionPrompt) {
      res.status(400).json({ error: 'Thiếu motion prompt tạo chuyển động.' });
      return;
    }
    const result = await activeVideoProvider.generateSceneClip({
      sceneId: String(sceneId || 'scene_1'),
      motionPrompt: String(motionPrompt),
      cameraMovement: String(cameraMovement || 'Smooth slow dolly in'),
      aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
      durationSec: Number(durationSec) || 6,
      sourceImageBase64,
      sourceImageMimeType,
      referenceImageUrl: referenceImageUrl ? String(referenceImageUrl) : undefined,
      maxRetries: typeof maxRetries === 'number' ? maxRetries : undefined,
    });
    res.json(result);
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// Async Video Job Queue: Start per-scene video generation from reference image
apiRouter.post('/video/jobs/scene', (req, res) => {
  const {
    sceneId,
    motionPrompt,
    cameraMovement,
    aspectRatio,
    durationSec,
    sourceImageBase64,
    sourceImageMimeType,
    referenceImageUrl,
    maxRetries,
  } = req.body || {};
  if (!motionPrompt) {
    res.status(400).json({ error: 'Thiếu motion prompt tạo chuyển động.' });
    return;
  }
  const job = startSceneVideoJob({
    sceneId: String(sceneId || 'scene_1'),
    motionPrompt: String(motionPrompt),
    cameraMovement: String(cameraMovement || 'Smooth slow dolly in'),
    aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
    durationSec: Number(durationSec) || 6,
    sourceImageBase64,
    sourceImageMimeType,
    referenceImageUrl: referenceImageUrl ? String(referenceImageUrl) : undefined,
    maxRetries: typeof maxRetries === 'number' ? maxRetries : 2,
  });
  res.status(202).json(job);
});

// Async Video Job Queue: Start full FFmpeg MP4 render
apiRouter.post('/video/jobs/render', (req, res) => {
  const payload = req.body;
  if (!payload || !Array.isArray(payload.scenes) || payload.scenes.length === 0) {
    res.status(400).json({ error: 'Chưa có cảnh nào để kết xuất video.' });
    return;
  }
  const job = startFinalRenderJob(payload);
  res.status(202).json(job);
});

// Poll async video job status
apiRouter.get('/video/jobs/:jobId', (req, res) => {
  const job = getVideoJob(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Không tìm thấy tác vụ video này.' });
    return;
  }
  res.json(job);
});

// Retry a completed/fallback/failed async video job
apiRouter.post('/video/jobs/:jobId/retry', (req, res) => {
  const job = retryVideoJob(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Không tìm thấy tác vụ video để thử lại.' });
    return;
  }
  res.json(job);
});

// Quality Control Engine Endpoint
apiRouter.post('/qc/check', async (req, res) => {
  try {
    const { title, rawContent, aspectRatio, targetDurationSec, languageMode, scenes } = req.body || {};
    const report = await runQualityControlCheck({
      title: String(title || ''),
      rawContent: String(rawContent || ''),
      aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
      targetDurationSec: Number(targetDurationSec) || 60,
      languageMode: languageMode || 'vi',
      scenes: Array.isArray(scenes) ? scenes : [],
    });
    res.json({ report });
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});

// Automatic Video Editor: FFmpeg MP4 Export
apiRouter.post('/video/render', async (req, res) => {
  try {
    const result = await renderProjectMp4(req.body);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi khi dựng video MP4.';
    res.status(500).json({ error: message });
  }
});

// Verify rendered MP4 codec (H.264/AAC), aspect ratio, A/V sync, duration & playability
apiRouter.post('/video/verify', async (req, res) => {
  try {
    const { videoUrl, expectedAspectRatio, expectedDurationSec } = req.body || {};
    if (!videoUrl) {
      res.status(400).json({ error: 'Thiếu đường dẫn tệp video cần kiểm tra.' });
      return;
    }
    const report = await verifyRenderedMp4({
      videoUrl: String(videoUrl),
      expectedAspectRatio:
        expectedAspectRatio === '9:16'
          ? '9:16'
          : expectedAspectRatio === '16:9'
            ? '16:9'
            : undefined,
      expectedDurationSec:
        typeof expectedDurationSec === 'number' ? expectedDurationSec : undefined,
    });
    res.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi khi kiểm tra tệp MP4.';
    res.status(500).json({ error: message });
  }
});

// Post-Video Quiz Endpoint
apiRouter.post('/quiz/generate', async (req, res) => {
  try {
    const { lesson, analysis } = req.body || {};
    if (!lesson || !analysis) {
      res.status(400).json({ error: 'Thiếu dữ liệu bài học để tạo câu hỏi kiểm tra.' });
      return;
    }
    const quiz = await generatePostVideoQuiz(lesson, analysis);
    res.json({ quiz });
  } catch (err) {
    const parsed = parseGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
  }
});
