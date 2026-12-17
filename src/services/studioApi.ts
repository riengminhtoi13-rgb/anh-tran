import type {
  LessonAnalysis,
  Mp4VerificationReport,
  QualityReport,
  QuizData,
  SceneItem,
  SystemCapabilities,
  VideoJobStatusResponse,
  VideoProject,
} from '../types/studio';

export async function fetchCapabilities(refresh = false): Promise<SystemCapabilities> {
  const res = await fetch(`/api/system/capabilities${refresh ? '?refresh=1' : ''}`);
  if (!res.ok) throw new Error('Không thể kiểm tra trạng thái các mô hình AI.');
  return res.json();
}

export async function extractLessonFile(
  file: File,
): Promise<{ extractedText: string; sourceType: string; modelUsed?: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/lesson/extract', { method: 'POST', body: formData });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể đọc tệp tải lên.');
  return data;
}

export async function analyzeLessonApi(project: VideoProject): Promise<LessonAnalysis> {
  const res = await fetch('/api/lesson/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: project.title,
      subject: project.subject,
      grade: project.grade,
      textbook: project.textbook,
      learningObjectives: project.learningObjectives,
      content: project.rawContent,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Phân tích bài học thất bại.');
  return data.analysis;
}

export async function generateStoryboardApi(params: {
  project: VideoProject;
  mainCharacterName: string;
  mainCharacterAppearance: string;
  mainCharacterOutfit: string;
  sideCharacterName?: string;
  sideCharacterAppearance?: string;
  sideCharacterOutfit?: string;
}): Promise<SceneItem[]> {
  const res = await fetch('/api/director/storyboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lesson: {
        title: params.project.title,
        subject: params.project.subject,
        grade: params.project.grade,
        textbook: params.project.textbook,
        learningObjectives: params.project.learningObjectives,
        content: params.project.rawContent,
      },
      analysis: params.project.analysis,
      settings: {
        ...params.project.settings,
        mainCharacterName: params.mainCharacterName,
        mainCharacterAppearance: params.mainCharacterAppearance,
        mainCharacterOutfit: params.mainCharacterOutfit,
        sideCharacterName: params.sideCharacterName,
        sideCharacterAppearance: params.sideCharacterAppearance,
        sideCharacterOutfit: params.sideCharacterOutfit,
      },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'AI Director không thể tạo kịch bản.');
  return data.scenes || [];
}

export async function rewriteSingleSceneApi(params: {
  project: VideoProject;
  scene: SceneItem;
  sceneIndex: number;
  instruction?: string;
  mainCharacterName?: string;
  sideCharacterName?: string;
}): Promise<{ scene: SceneItem; modelUsed?: string }> {
  const res = await fetch('/api/director/rewrite-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lesson: {
        title: params.project.title,
        subject: params.project.subject,
        grade: params.project.grade,
        textbook: params.project.textbook,
        learningObjectives: params.project.learningObjectives,
        content: params.project.rawContent,
      },
      scene: params.scene,
      sceneIndex: params.sceneIndex,
      instruction: params.instruction,
      language: params.project.settings.language,
      mainCharacterName: params.mainCharacterName,
      sideCharacterName: params.sideCharacterName,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể viết lại cảnh.');
  return data;
}

export async function generateSceneImageApi(payload: {
  mode?: 'scene' | 'character_sheet';
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:3';
  characterReference?: string;
  characters?: Array<{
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
  }>;
  environment?: string;
  lighting?: string;
  cameraAngle?: string;
  composition?: string;
  visualStyle?: string;
  negativePrompt?: string;
  variationNote?: string;
  seed?: number;
}): Promise<{
  available: boolean;
  imageUrl?: string;
  modelUsed?: string;
  seed?: number;
  promptUsed?: string;
  lockedCharacterIds?: string[];
  reason?: string;
  isPaidRequired?: boolean;
  message?: string;
}> {
  const res = await fetch('/api/image/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function uploadImageFileApi(file: File): Promise<{ imageUrl: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/image/upload', { method: 'POST', body: formData });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải hình ảnh lên.');
  return data;
}

export async function generateSceneTtsApi(payload: {
  text: string;
  textEn?: string;
  languageMode: 'vi' | 'en' | 'bilingual';
  bilingualOrder?: 'en_first' | 'vi_first';
  voicePreset?: string;
  voiceStyleLabel?: string;
  emotion?: string;
  speakingRate?: number;
  multiSpeaker?: Array<{ speaker: string; text: string; voice: string; style?: string }>;
}): Promise<{
  audioUrl: string;
  durationSec: number;
  spokenText: string;
  modelUsed?: string;
  usedMultiSpeaker?: boolean;
}> {
  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Lỗi tạo giọng đọc AI.');
  return data;
}

export async function generateSceneVideoClipApi(payload: {
  sceneId: string;
  motionPrompt: string;
  cameraMovement: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  referenceImageUrl?: string;
  maxRetries?: number;
}): Promise<{
  status: 'COMPLETED' | 'FALLBACK_ANIMATED' | 'FAILED';
  videoUrl?: string;
  model: string;
  attempts?: number;
  usedReferenceImage?: boolean;
  fallbackReason?: string;
  message: string;
}> {
  const res = await fetch('/api/video/generate-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function startSceneVideoJobApi(payload: {
  sceneId: string;
  motionPrompt: string;
  cameraMovement: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  referenceImageUrl?: string;
  maxRetries?: number;
}): Promise<VideoJobStatusResponse> {
  const res = await fetch('/api/video/jobs/scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể khởi tạo tác vụ tạo video.');
  return data;
}

export async function startFinalRenderJobApi(
  payload: Record<string, unknown>,
): Promise<VideoJobStatusResponse> {
  const res = await fetch('/api/video/jobs/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể khởi tạo tiến trình xuất MP4.');
  return data;
}

export async function pollVideoJobApi(jobId: string): Promise<VideoJobStatusResponse> {
  const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể kiểm tra tiến độ tác vụ video.');
  return data;
}

export async function retryVideoJobApi(jobId: string): Promise<VideoJobStatusResponse> {
  const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể thử lại tác vụ video.');
  return data;
}

export async function waitForVideoJob(
  initialJob: VideoJobStatusResponse,
  onProgress?: (job: VideoJobStatusResponse) => void,
  intervalMs = 800,
): Promise<VideoJobStatusResponse> {
  let current = initialJob;
  onProgress?.(current);
  while (
    current.status === 'QUEUED' ||
    current.status === 'PROCESSING' ||
    current.status === 'RETRYING'
  ) {
    await new Promise((r) => setTimeout(r, intervalMs));
    current = await pollVideoJobApi(current.id);
    onProgress?.(current);
  }
  return current;
}

export async function runQualityCheckApi(project: VideoProject): Promise<QualityReport> {
  const res = await fetch('/api/qc/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: project.title,
      rawContent: project.rawContent,
      aspectRatio: project.settings.aspectRatio,
      targetDurationSec: project.settings.durationSec,
      languageMode: project.settings.language,
      scenes: project.scenes,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Kiểm tra chất lượng thất bại.');
  return data.report;
}

export async function renderFinalMp4Api(payload: Record<string, unknown>): Promise<{
  videoUrl: string;
  durationSec: number;
  renderMode: 'veo_ai' | 'hybrid' | 'animated_video';
  resolution: string;
  verification?: Mp4VerificationReport;
}> {
  const res = await fetch('/api/video/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Lỗi khi kết xuất video MP4.');
  return data;
}

export async function verifyRenderedMp4Api(payload: {
  videoUrl: string;
  expectedAspectRatio?: '16:9' | '9:16';
  expectedDurationSec?: number;
}): Promise<Mp4VerificationReport> {
  const res = await fetch('/api/video/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể kiểm tra tệp MP4.');
  return data;
}

export async function generateQuizApi(project: VideoProject): Promise<QuizData> {
  const res = await fetch('/api/quiz/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lesson: {
        title: project.title,
        subject: project.subject,
        grade: project.grade,
        textbook: project.textbook,
        learningObjectives: project.learningObjectives,
        content: project.rawContent,
      },
      analysis: project.analysis,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tạo bộ câu hỏi.');
  return data.quiz;
}
