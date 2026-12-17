import crypto from 'crypto';
import {
  activeVideoProvider,
  type SceneVideoRequest,
  type SceneVideoResult,
} from '../providers/videoProviderAdapter.ts';
import {
  renderProjectMp4,
  type EditorRenderRequest,
  type Mp4VerificationReport,
} from '../video/ffmpegEditor.ts';

export type VideoJobKind = 'scene_clip' | 'final_render';
export type VideoJobStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'RETRYING'
  | 'COMPLETED'
  | 'FALLBACK_ANIMATED'
  | 'FAILED';

export interface FinalRenderResult {
  videoUrl: string;
  durationSec: number;
  renderMode: 'veo_ai' | 'hybrid' | 'animated_video';
  resolution: string;
  verification?: Mp4VerificationReport;
}

export interface VideoJobPublic {
  id: string;
  kind: VideoJobKind;
  sceneId?: string;
  status: VideoJobStatus;
  attempt: number;
  maxAttempts: number;
  stageLabel: string;
  message: string;
  fallbackReason?: string;
  usedReferenceImage?: boolean;
  model?: string;
  result?: SceneVideoResult | FinalRenderResult;
  createdAt: number;
  updatedAt: number;
}

interface InternalVideoJob extends VideoJobPublic {
  scenePayload?: SceneVideoRequest;
  renderPayload?: EditorRenderRequest;
}

const jobs = new Map<string, InternalVideoJob>();
const MAX_STORED_JOBS = 80;

function pruneOldJobs() {
  if (jobs.size <= MAX_STORED_JOBS) return;
  const sorted = Array.from(jobs.values()).sort((a, b) => a.createdAt - b.createdAt);
  const toDelete = sorted.length - MAX_STORED_JOBS;
  for (let i = 0; i < toDelete; i++) {
    jobs.delete(sorted[i].id);
  }
}

function toPublicJob(job: InternalVideoJob): VideoJobPublic {
  const { scenePayload: _sp, renderPayload: _rp, ...pub } = job;
  return pub;
}

function runSceneJob(job: InternalVideoJob) {
  if (!job.scenePayload) return;
  const req = job.scenePayload;

  setImmediate(async () => {
    job.status = 'PROCESSING';
    job.attempt = 1;
    job.stageLabel = req.referenceImageUrl || req.sourceImageBase64
      ? 'Đang tạo video AI từ ảnh tham chiếu...'
      : 'Đang khởi tạo video AI theo cảnh...';
    job.message = 'Đang gửi yêu cầu đến mô hình Video AI Google...';
    job.updatedAt = Date.now();

    try {
      const result = await activeVideoProvider.generateSceneClip({
        ...req,
        onRetryAttempt: (nextAttempt, reason) => {
          job.status = 'RETRYING';
          job.attempt = nextAttempt;
          job.stageLabel = `Thử lại lần ${nextAttempt}/${job.maxAttempts}...`;
          job.message = `Tạm gián đoạn (${reason}). Hệ thống đang tự động thử lại...`;
          job.updatedAt = Date.now();
        },
      });

      job.model = result.model;
      job.usedReferenceImage = result.usedReferenceImage;
      job.attempt = Math.max(1, result.attempts || 1);
      job.result = result;
      job.fallbackReason = result.fallbackReason;
      job.message = result.message;

      if (result.status === 'COMPLETED') {
        job.status = 'COMPLETED';
        job.stageLabel = 'Hoàn tất video AI';
      } else if (result.status === 'FALLBACK_ANIMATED') {
        job.status = 'FALLBACK_ANIMATED';
        job.stageLabel = 'Đã chuyển sang Animated Video';
      } else {
        job.status = 'FAILED';
        job.stageLabel = 'Không thể tạo video AI';
      }
      job.updatedAt = Date.now();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi tạo video.';
      job.status = 'FAILED';
      job.stageLabel = 'Lỗi xử lý video';
      job.message = msg;
      job.updatedAt = Date.now();
    }
  });
}

function runFinalRenderJob(job: InternalVideoJob) {
  if (!job.renderPayload) return;
  const req = job.renderPayload;

  setImmediate(async () => {
    job.status = 'PROCESSING';
    job.attempt = 1;
    job.stageLabel = `Đang chuẩn bị kết xuất ${req.scenes.length} cảnh...`;
    job.message = 'Hệ thống FFmpeg đang ghép khung hình, âm thanh đồng bộ và phụ đề...';
    job.updatedAt = Date.now();

    try {
      const result = await renderProjectMp4(req, (label) => {
        job.stageLabel = label;
        job.updatedAt = Date.now();
      });

      job.status = 'COMPLETED';
      job.result = result;
      job.stageLabel =
        result.renderMode === 'animated_video'
          ? 'Hoàn tất Animated Video MP4'
          : 'Hoàn tất xuất video MP4';
      job.message =
        result.renderMode === 'animated_video'
          ? `Đã xuất Animated Video MP4 (${result.resolution}, ${result.durationSec}s) kèm hiệu ứng chuyển động & âm thanh đồng bộ.`
          : `Đã xuất video MP4 (${result.resolution}, ${result.durationSec}s) thành công.`;
      job.updatedAt = Date.now();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi dựng video MP4 bằng FFmpeg.';
      job.status = 'FAILED';
      job.stageLabel = 'Lỗi kết xuất MP4';
      job.message = msg;
      job.updatedAt = Date.now();
    }
  });
}

export function startSceneVideoJob(req: SceneVideoRequest): VideoJobPublic {
  pruneOldJobs();
  const maxRetries = Math.max(0, Math.min(3, req.maxRetries ?? 2));
  const id = `vjob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const now = Date.now();

  const job: InternalVideoJob = {
    id,
    kind: 'scene_clip',
    sceneId: req.sceneId,
    status: 'QUEUED',
    attempt: 0,
    maxAttempts: maxRetries + 1,
    stageLabel: 'Đã xếp hàng tạo video',
    message: 'Đang chờ bộ xử lý video bất đồng bộ...',
    model: activeVideoProvider.modelName,
    usedReferenceImage: Boolean(req.sourceImageBase64 || req.referenceImageUrl),
    createdAt: now,
    updatedAt: now,
    scenePayload: { ...req, maxRetries },
  };

  jobs.set(id, job);
  runSceneJob(job);
  return toPublicJob(job);
}

export function startFinalRenderJob(req: EditorRenderRequest): VideoJobPublic {
  pruneOldJobs();
  const id = `rjob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const now = Date.now();

  const job: InternalVideoJob = {
    id,
    kind: 'final_render',
    status: 'QUEUED',
    attempt: 0,
    maxAttempts: 1,
    stageLabel: 'Đã xếp hàng dựng MP4',
    message: 'Đang khởi tạo tiến trình kết xuất FFmpeg...',
    model: 'ffmpeg-h264',
    createdAt: now,
    updatedAt: now,
    renderPayload: req,
  };

  jobs.set(id, job);
  runFinalRenderJob(job);
  return toPublicJob(job);
}

export function getVideoJob(jobId: string): VideoJobPublic | null {
  const job = jobs.get(jobId);
  return job ? toPublicJob(job) : null;
}

export function retryVideoJob(jobId: string): VideoJobPublic | null {
  const job = jobs.get(jobId);
  if (!job) return null;
  if (job.status === 'QUEUED' || job.status === 'PROCESSING' || job.status === 'RETRYING') {
    return toPublicJob(job);
  }

  job.status = 'QUEUED';
  job.attempt = 0;
  job.result = undefined;
  job.fallbackReason = undefined;
  job.stageLabel = 'Đang xếp hàng thử lại...';
  job.message = 'Đã nhận yêu cầu thử lại tác vụ video.';
  job.updatedAt = Date.now();

  if (job.kind === 'scene_clip') {
    runSceneJob(job);
  } else {
    runFinalRenderJob(job);
  }

  return toPublicJob(job);
}
