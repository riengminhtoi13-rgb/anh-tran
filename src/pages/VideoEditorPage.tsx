import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  VISUAL_STYLE_META,
  type AICharacter,
  type MathVisualType,
  type QualityIssue,
  type SceneItem,
  type VideoProject,
  type VisualStyleCode,
  type WorkspacePage,
} from '../types/studio';
import {
  generateQuizApi,
  generateSceneImageApi,
  generateSceneTtsApi,
  runQualityCheckApi,
  startFinalRenderJobApi,
  startSceneVideoJobApi,
  verifyRenderedMp4Api,
  waitForVideoJob,
} from '../services/studioApi';
import { renderIntroOrOutroFrame, renderSceneFrameDataUrl } from '../video/sceneRenderer';
import { VideoPreviewPlayer } from '../components/VideoPreviewPlayer';
import { PostVideoQuiz } from '../components/PostVideoQuiz';
import { MathFormula } from '../components/MathFormula';

interface VideoEditorPageProps {
  project: VideoProject;
  characters: AICharacter[];
  onChangeProject: (p: VideoProject) => void;
  onSaveProject: (p?: VideoProject) => Promise<void>;
  savingProject: boolean;
  onNavigate: (page: WorkspacePage) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function VideoEditorPage({
  project,
  characters,
  onChangeProject,
  onSaveProject,
  savingProject,
  onNavigate,
}: VideoEditorPageProps) {
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [scenePreviewUrl, setScenePreviewUrl] = useState('');
  const [qcLoading, setQcLoading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderStepNote, setRenderStepNote] = useState('');
  const [fixingTtsIdx, setFixingTtsIdx] = useState<number | null>(null);
  const [regenImgIdx, setRegenImgIdx] = useState<number | null>(null);
  const [regenVidIdx, setRegenVidIdx] = useState<number | null>(null);
  const [regenWholeIdx, setRegenWholeIdx] = useState<number | null>(null);
  const [verifyingMp4, setVerifyingMp4] = useState(false);
  const [dirtySinceExport, setDirtySinceExport] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const mainCharacter =
    characters.find((c) => c.id === project.settings.mainCharacterId) || characters[0];
  const sideCharacter = characters.find((c) => c.id === project.settings.sideCharacterId);

  const safeIdx = Math.min(selectedSceneIdx, Math.max(0, project.scenes.length - 1));
  const selectedScene = project.scenes[safeIdx];

  const totalSceneDuration = project.scenes.reduce(
    (acc, s) => acc + (Number(s.durationSec) || 6),
    0,
  );
  const totalWithCards =
    totalSceneDuration +
    (project.editorConfig.includeIntro ? 3 : 0) +
    (project.editorConfig.includeOutro ? 3 : 0);

  // Live composite preview for selected scene
  useEffect(() => {
    let active = true;
    if (!selectedScene) {
      setScenePreviewUrl('');
      return;
    }
    const sceneChars = (selectedScene.characterIds || [])
      .map((cid) => characters.find((c) => c.id === cid))
      .filter((c): c is AICharacter => Boolean(c));

    renderSceneFrameDataUrl({
      scene: selectedScene,
      aspectRatio: project.settings.aspectRatio,
      resolution: '720p',
      mainCharacter: sceneChars[0] || mainCharacter,
      sideCharacter: sceneChars[1] || sideCharacter,
      lessonTitle: project.title,
    }).then((url) => {
      if (active) setScenePreviewUrl(url);
    });

    return () => {
      active = false;
    };
  }, [selectedScene, project.settings.aspectRatio, project.title, characters, mainCharacter, sideCharacter]);

  const updateEditorConfig = (patch: Partial<VideoProject['editorConfig']>) => {
    if (project.videoUrl) setDirtySinceExport(true);
    onChangeProject({
      ...project,
      editorConfig: { ...project.editorConfig, ...patch },
    });
  };

  const updateScene = (idx: number, patch: Partial<SceneItem>) => {
    if (project.videoUrl) setDirtySinceExport(true);
    const next = project.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChangeProject({ ...project, scenes: next });
  };

  const resolveSpeakerCharacter = (sc: SceneItem) => {
    return (
      (sc.voiceSpeakerId && characters.find((c) => c.id === sc.voiceSpeakerId)) ||
      characters.find((c) =>
        (sc.voiceSpeaker || '').toLowerCase().includes(c.name.toLowerCase()),
      ) ||
      mainCharacter
    );
  };

  const handleQuickGenTts = async (idx: number): Promise<SceneItem | null> => {
    const sc = project.scenes[idx];
    if (!sc) return null;
    setFixingTtsIdx(idx);
    setErrorMsg('');
    try {
      const speakerChar = resolveSpeakerCharacter(sc);
      const res = await generateSceneTtsApi({
        text: sc.dialogue,
        textEn: sc.dialogueEn,
        languageMode: project.settings.language,
        bilingualOrder: project.settings.bilingualOrder,
        voicePreset: speakerChar?.voicePreset || 'Kore',
        voiceStyleLabel: project.settings.voiceStyle,
        emotion: sc.emotion || 'warm',
        speakingRate: sc.speakingRate || 1,
      });
      const patch: Partial<SceneItem> = {
        audioUrl: res.audioUrl,
        audioDurationSec: res.durationSec,
        ttsModel: res.modelUsed || 'gemini-3.8-flash-lite-tts',
        durationSec: Math.max(sc.durationSec, Math.ceil(res.durationSec + 0.6)),
      };
      updateScene(idx, patch);
      setInfoMsg(
        `Đã tạo lại giọng đọc Cảnh ${idx + 1} (${res.durationSec}s) và tự động khớp thời lượng cảnh.`,
      );
      return { ...sc, ...patch };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo giọng đọc.');
      return null;
    } finally {
      setFixingTtsIdx(null);
    }
  };

  const handleRegenerateSceneImage = async (idx: number): Promise<SceneItem | null> => {
    const sc = project.scenes[idx];
    if (!sc) return null;
    setRegenImgIdx(idx);
    setErrorMsg('');
    try {
      const sceneChars = (sc.characterIds || [])
        .map((cid) => characters.find((c) => c.id === cid))
        .filter((c): c is AICharacter => Boolean(c));
      const locked = sceneChars.length > 0 ? sceneChars : [mainCharacter, sideCharacter].filter((c): c is AICharacter => Boolean(c));
      const seed = Math.floor(100000 + Math.random() * 899999);

      const res = await generateSceneImageApi({
        mode: 'scene',
        prompt: sc.imagePrompt || sc.visualDescription,
        aspectRatio: project.settings.aspectRatio,
        characters: locked.map((c) => ({
          id: c.id,
          name: c.name,
          roleType: c.roleType,
          appearance: c.appearance,
          faceDetails: c.faceDetails,
          hairStyle: c.hairStyle,
          outfit: c.outfit,
          signatureColor: c.signatureColor,
          expressionStyle: c.expressionStyle,
          consistencyPrompt: c.consistencyPrompt,
          styleTag: c.styleTag,
          avatarUrl: c.avatarUrl,
          referenceSheetUrl: c.referenceSheetUrl,
        })),
        environment: sc.environment,
        lighting: sc.lighting,
        cameraAngle: sc.cameraAngle,
        composition: sc.composition,
        visualStyle: VISUAL_STYLE_META[sc.visualStyle]?.label,
        negativePrompt: sc.negativePrompt,
        variationNote: 'Fresh studio framing keeping exact character identity',
        seed,
      });

      if (res.available && res.imageUrl) {
        const patch: Partial<SceneItem> = {
          imageUrl: res.imageUrl,
          imageSource: 'ai_generated',
          imageModel: res.modelUsed,
          imageSeed: res.seed || seed,
          imagePromptUsed: res.promptUsed,
        };
        updateScene(idx, patch);
        setInfoMsg(`Đã tạo lại ảnh AI mới cho Cảnh ${idx + 1} (${res.modelUsed}).`);
        return { ...sc, ...patch };
      }
      setInfoMsg(
        res.message ||
          `Cảnh ${idx + 1} đang sử dụng khung hình đồ họa Toán SVG & nền Studio (API tạo ảnh yêu cầu Paid key).`,
      );
      return sc;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo lại ảnh cảnh.');
      return null;
    } finally {
      setRegenImgIdx(null);
    }
  };

  const handleRegenerateSceneVideo = async (
    idx: number,
    sceneOverride?: SceneItem,
  ): Promise<SceneItem | null> => {
    const sc = sceneOverride || project.scenes[idx];
    if (!sc) return null;
    setRegenVidIdx(idx);
    setErrorMsg('');
    try {
      const refImg = sc.imageUrl || mainCharacter?.referenceSheetUrl || mainCharacter?.avatarUrl;
      const job = await startSceneVideoJobApi({
        sceneId: sc.id,
        motionPrompt: sc.motionPrompt || sc.visualDescription,
        cameraMovement: sc.cameraMovement || 'Smooth slow dolly in',
        aspectRatio: project.settings.aspectRatio,
        durationSec: sc.durationSec,
        referenceImageUrl: refImg,
        maxRetries: 2,
      });
      const done = await waitForVideoJob(job);
      const patch: Partial<SceneItem> = {
        veoVideoUrl: done.result?.videoUrl,
        videoModel: done.result?.model || done.model,
        videoJobId: done.id,
        videoFallbackReason: done.fallbackReason,
        videoMessage: done.result?.message || done.message,
        videoStatus:
          done.status === 'COMPLETED'
            ? 'COMPLETED'
            : done.status === 'FAILED'
              ? 'FAILED'
              : 'FALLBACK_ANIMATED',
      };
      updateScene(idx, patch);
      setInfoMsg(done.result?.message || done.message);
      return { ...sc, ...patch };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo lại Video AI cho cảnh.');
      return null;
    } finally {
      setRegenVidIdx(null);
    }
  };

  const handleRegenerateWholeScene = async (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc) return;
    setRegenWholeIdx(idx);
    setErrorMsg('');
    try {
      const afterImg = (await handleRegenerateSceneImage(idx)) || sc;
      const afterTts = (await handleQuickGenTts(idx)) || afterImg;
      await handleRegenerateSceneVideo(idx, { ...afterImg, ...afterTts });
      setInfoMsg(
        `Đã tạo lại riêng Cảnh ${idx + 1} (hình ảnh, giọng đọc đồng bộ và video). Nhấn "Xuất lại MP4 cập nhật" để đóng gói video mới.`,
      );
    } finally {
      setRegenWholeIdx(null);
    }
  };

  const handleVerifyMp4Now = async () => {
    if (!project.videoUrl) return;
    setVerifyingMp4(true);
    setErrorMsg('');
    try {
      const report = await verifyRenderedMp4Api({
        videoUrl: project.videoUrl,
        expectedAspectRatio: project.settings.aspectRatio,
        expectedDurationSec: Math.round(totalWithCards * 10) / 10,
      });
      onChangeProject({ ...project, mp4Verification: report });
      setInfoMsg(report.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể kiểm tra tệp MP4.');
    } finally {
      setVerifyingMp4(false);
    }
  };

  const handleRunQualityControl = async (): Promise<boolean> => {
    if (project.scenes.length === 0) return false;
    setQcLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const report = await runQualityCheckApi(project);
      const updated: VideoProject = {
        ...project,
        status: 'QUALITY_CHECK',
        qualityReport: report,
        editHistory: [
          ...(project.editHistory || []),
          { at: Date.now(), action: `Kiểm định QC: ${report.criticalCount} lỗi nghiêm trọng` },
        ].slice(-30),
      };
      onChangeProject(updated);
      if (!report.passed) {
        setErrorMsg(
          `Chưa thể xuất MP4: phát hiện ${report.criticalCount} lỗi nghiêm trọng cần xử lý trước.`,
        );
        return false;
      }
      setInfoMsg(report.summary);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kiểm định chất lượng.');
      return false;
    } finally {
      setQcLoading(false);
    }
  };

  const handleExportMp4 = async () => {
    if (project.scenes.length === 0) return;
    setErrorMsg('');
    setInfoMsg('');

    const qcOk = await handleRunQualityControl();
    if (!qcOk) return;

    setRendering(true);
    try {
      const renderedScenes = [];
      for (let i = 0; i < project.scenes.length; i++) {
        const s = project.scenes[i];
        setRenderStepNote(
          `Đang dựng khung hình ${project.editorConfig.resolution} · Cảnh ${i + 1}/${project.scenes.length}...`,
        );
        const sceneChars = (s.characterIds || [])
          .map((cid) => characters.find((c) => c.id === cid))
          .filter((c): c is AICharacter => Boolean(c));
        const frameDataUrl = await renderSceneFrameDataUrl({
          scene: s,
          aspectRatio: project.settings.aspectRatio,
          resolution: project.editorConfig.resolution,
          mainCharacter: sceneChars[0] || mainCharacter,
          sideCharacter: sceneChars[1] || sideCharacter,
          lessonTitle: project.title,
        });
        renderedScenes.push({
          id: s.id,
          stage: s.stage,
          durationSec: s.durationSec,
          frameDataUrl,
          audioUrl: s.audioUrl,
          veoVideoUrl: s.veoVideoUrl,
          subtitleVi: s.dialogue,
          subtitleEn: s.dialogueEn,
          motionEffect: s.motionEffect || 'zoom_in',
        });
      }

      const introFrameDataUrl = project.editorConfig.includeIntro
        ? await renderIntroOrOutroFrame({
            kind: 'intro',
            title: project.title,
            subtitle: `${project.subject} lớp ${project.grade} · ${project.textbook}`,
            aspectRatio: project.settings.aspectRatio,
            resolution: project.editorConfig.resolution,
          })
        : undefined;

      const outroFrameDataUrl = project.editorConfig.includeOutro
        ? await renderIntroOrOutroFrame({
            kind: 'outro',
            title: 'Tổng kết kiến thức trọng tâm',
            subtitle: 'AI Math Video Studio Pro',
            aspectRatio: project.settings.aspectRatio,
            resolution: project.editorConfig.resolution,
          })
        : undefined;

      setRenderStepNote('Đang xếp hàng FFmpeg hòa âm, ghép phụ đề SRT và mã hóa MP4 H.264/AAC...');
      const renderJob = await startFinalRenderJobApi({
        scenes: renderedScenes,
        aspectRatio: project.settings.aspectRatio,
        resolution: project.editorConfig.resolution,
        includeSubtitles: project.settings.includeSubtitles,
        includeMusic: project.settings.includeMusic,
        musicTheme: project.editorConfig.musicTheme,
        bgmVolume: project.editorConfig.bgmVolume,
        voiceVolume: project.editorConfig.voiceVolume,
        languageMode: project.settings.language,
        bilingualOrder: project.settings.bilingualOrder,
        introFrameDataUrl,
        outroFrameDataUrl,
        watermarkText: project.editorConfig.watermarkText,
      });

      const finishedJob = await waitForVideoJob(renderJob, (live) => {
        setRenderStepNote(live.stageLabel);
      });

      if (finishedJob.status === 'FAILED' || !finishedJob.result?.videoUrl) {
        throw new Error(finishedJob.message || 'Lỗi kết xuất video MP4.');
      }

      const out = {
        videoUrl: finishedJob.result.videoUrl,
        durationSec: finishedJob.result.durationSec || totalWithCards,
        renderMode: finishedJob.result.renderMode || ('animated_video' as const),
        resolution: finishedJob.result.resolution || project.editorConfig.resolution,
        verification: finishedJob.result.verification,
      };

      const doneProj: VideoProject = {
        ...project,
        status: 'COMPLETED',
        videoUrl: out.videoUrl,
        renderMode: out.renderMode,
        videoDurationSec: out.durationSec,
        mp4Verification: out.verification,
        editHistory: [
          ...(project.editHistory || []),
          { at: Date.now(), action: `Xuất MP4 ${out.resolution} (${out.renderMode})` },
        ].slice(-30),
      };
      setDirtySinceExport(false);
      onChangeProject(doneProj);
      await onSaveProject(doneProj);

      setInfoMsg(
        out.verification?.summary ||
          `Xuất thành công video MP4 ${out.resolution} (${out.durationSec}s)!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết xuất video MP4.');
    } finally {
      setRendering(false);
      setRenderStepNote('');
    }
  };

  const handleJumpToIssue = (issue: QualityIssue) => {
    if (typeof issue.sceneIndex === 'number') {
      setSelectedSceneIdx(issue.sceneIndex);
    }
    if (issue.pillar === 'audio') onNavigate('voice');
    else if (issue.pillar === 'visual') onNavigate('scene');
    else if (issue.pillar === 'knowledge') onNavigate('script');
  };

  if (project.scenes.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <Film className="w-8 h-8 text-blue-600 mx-auto" />
        <h2 className="text-base font-semibold text-slate-900">Video Editor chưa có cảnh dựng</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Hãy vào Create New Video để phân tích bài học và tạo kịch bản phân cảnh trước khi chỉnh sửa trên Timeline 6 track.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
        >
          Vào Create New Video
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Studio Editor Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Automatic Video Editor · Timeline 6 Track & Xuất MP4 H.264/AAC
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Tổng thời lượng dự kiến: <strong>{Math.round(totalWithCards)}s</strong> ·{' '}
            {project.scenes.length} cảnh · Độ phân giải {project.editorConfig.resolution} (
            {project.settings.aspectRatio})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSaveProject()}
            disabled={savingProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savingProject ? 'Đang lưu...' : 'Lưu Timeline'}
          </button>
          <button
            type="button"
            onClick={handleRunQualityControl}
            disabled={qcLoading || rendering}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {qcLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            Chạy kiểm định QC
          </button>
          <button
            type="button"
            onClick={handleExportMp4}
            disabled={qcLoading || rendering}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {rendering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Film className="w-3.5 h-3.5" />
            )}
            {rendering
              ? 'Đang xuất MP4...'
              : dirtySinceExport
                ? 'Xuất lại MP4 cập nhật'
                : 'Kiểm định & Xuất MP4'}
          </button>
        </div>
      </div>

      {dirtySinceExport && !rendering && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            Bạn vừa chỉnh sửa hoặc tạo lại cảnh sau lần xuất MP4 gần nhất. Nhấn để cập nhật tệp MP4 mới.
          </span>
          <button
            type="button"
            onClick={handleExportMp4}
            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 whitespace-nowrap shrink-0"
          >
            Xuất lại MP4 ngay
          </button>
        </div>
      )}

      {renderStepNote && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-sm text-blue-900">
          <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
          <span>{renderStepNote}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-900">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Post-production Settings Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sliders className="w-4 h-4 text-blue-600" />
          <span>Cấu hình hậu kỳ tự động (Tỷ lệ, Độ phân giải, Intro/Outro, Phụ đề, Nhạc nền)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Tỷ lệ khung hình</label>
            <select
              value={project.settings.aspectRatio}
              onChange={(e) => {
                if (project.videoUrl) setDirtySinceExport(true);
                onChangeProject({
                  ...project,
                  settings: {
                    ...project.settings,
                    aspectRatio: e.target.value as '16:9' | '9:16',
                  },
                });
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="16:9">16:9 Ngang (YouTube / Máy chiếu)</option>
              <option value="9:16">9:16 Dọc (Shorts / Reels)</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Độ phân giải xuất</label>
            <select
              value={project.editorConfig.resolution}
              onChange={(e) =>
                updateEditorConfig({ resolution: e.target.value as '720p' | '1080p' })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="1080p">1080p Full HD</option>
              <option value="720p">720p HD</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Nhãn góc màn hình (Watermark)
            </label>
            <input
              type="text"
              value={project.editorConfig.watermarkText}
              onChange={(e) => updateEditorConfig({ watermarkText: e.target.value })}
              placeholder="Ví dụ: Toán 7 · THCS"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="flex justify-between font-medium text-slate-700 mb-1">
              <span>Âm lượng giọng đọc</span>
              <span className="font-mono-math tabular-nums">
                {Math.round(project.editorConfig.voiceVolume * 100)}%
              </span>
            </label>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={project.editorConfig.voiceVolume}
              onChange={(e) => updateEditorConfig({ voiceVolume: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <label className="flex justify-between font-medium text-slate-700 mb-1">
              <span>Âm lượng nhạc nền</span>
              <span className="font-mono-math tabular-nums">
                {Math.round(project.editorConfig.bgmVolume * 100)}%
              </span>
            </label>
            <input
              type="range"
              min={0.02}
              max={0.22}
              step={0.02}
              value={project.editorConfig.bgmVolume}
              onChange={(e) => updateEditorConfig({ bgmVolume: Number(e.target.value) })}
              className="w-full accent-violet-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-slate-100 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={project.editorConfig.includeIntro}
              onChange={(e) => updateEditorConfig({ includeIntro: e.target.checked })}
              className="accent-blue-600"
            />
            Chèn Intro mở đầu (3s)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={project.editorConfig.includeOutro}
              onChange={(e) => updateEditorConfig({ includeOutro: e.target.checked })}
              className="accent-blue-600"
            />
            Chèn Outro tổng kết (3s)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={project.settings.includeSubtitles}
              onChange={(e) => {
                if (project.videoUrl) setDirtySinceExport(true);
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, includeSubtitles: e.target.checked },
                });
              }}
              className="accent-blue-600"
            />
            Ghi phụ đề SRT vào video
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={project.settings.includeMusic}
              onChange={(e) => {
                if (project.videoUrl) setDirtySinceExport(true);
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, includeMusic: e.target.checked },
                });
              }}
              className="accent-blue-600"
            />
            Nhạc nền có Fade In / Fade Out
          </label>
        </div>
      </section>

      {/* 6-Track Timeline + Per-Scene Editor & Regeneration */}
      <section className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800">
          <span className="font-semibold text-white">
            Timeline 6 Track (Nhấp vào từng cảnh để chỉnh sửa & tạo lại riêng)
          </span>
          <span className="font-mono-math tabular-nums">Tổng: {Math.round(totalWithCards)}s</span>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[780px] space-y-2 text-[11px]">
            {/* Track 1: Video Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-blue-300">1. Video Track</div>
              <div className="col-span-10 flex gap-1.5">
                {project.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneIdx(i)}
                    style={{ flex: Math.max(1, sc.durationSec) }}
                    className={`px-2 py-2 rounded border text-left truncate transition-colors ${
                      i === safeIdx
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    C{i + 1} · {sc.veoVideoUrl ? 'Video AI' : sc.motionEffect || 'zoom_in'}
                  </button>
                ))}
              </div>
            </div>

            {/* Track 2: Image Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-indigo-300">2. Image Track</div>
              <div className="col-span-10 flex gap-1.5">
                {project.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneIdx(i)}
                    style={{ flex: Math.max(1, sc.durationSec) }}
                    className="px-2 py-1.5 rounded bg-indigo-950/60 border border-indigo-800/70 text-indigo-200 text-left truncate"
                  >
                    {VISUAL_STYLE_META[sc.visualStyle]?.short || 'Visual'}
                  </button>
                ))}
              </div>
            </div>

            {/* Track 3: Voice Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-emerald-300">3. Voice Track</div>
              <div className="col-span-10 flex gap-1.5">
                {project.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneIdx(i)}
                    style={{ flex: Math.max(1, sc.durationSec) }}
                    className={`px-2 py-1.5 rounded border truncate text-left font-mono-math tabular-nums ${
                      sc.audioUrl
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                        : 'bg-rose-950/60 border-rose-700 text-rose-200'
                    }`}
                  >
                    {sc.audioUrl ? `${sc.audioDurationSec || sc.durationSec}s` : 'Thiếu WAV'}
                  </button>
                ))}
              </div>
            </div>

            {/* Track 4: Music Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-violet-300">4. Music Track</div>
              <div className="col-span-10">
                <div className="px-3 py-1.5 rounded bg-violet-950/60 border border-violet-800 text-violet-200 flex justify-between">
                  <span>
                    {project.settings.includeMusic
                      ? `Nhạc nền: ${project.editorConfig.musicTheme} (Fade in 1.5s → Fade out 2.0s)`
                      : 'Đã tắt nhạc nền'}
                  </span>
                  <span className="font-mono-math tabular-nums">
                    Vol {Math.round(project.editorConfig.bgmVolume * 100)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Track 5: Subtitle Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-amber-300">5. Subtitle Track</div>
              <div className="col-span-10 flex gap-1.5">
                {project.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneIdx(i)}
                    style={{ flex: Math.max(1, sc.durationSec) }}
                    className="px-2 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300 text-left truncate"
                  >
                    {project.settings.includeSubtitles ? sc.dialogue : 'Ẩn phụ đề'}
                  </button>
                ))}
              </div>
            </div>

            {/* Track 6: Math Graphics Track */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 font-medium text-sky-300">6. Math Graphics</div>
              <div className="col-span-10 flex gap-1.5">
                {project.scenes.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedSceneIdx(i)}
                    style={{ flex: Math.max(1, sc.durationSec) }}
                    className="px-2 py-1.5 rounded bg-sky-950/60 border border-sky-800/70 text-sky-200 text-left truncate font-mono-math"
                  >
                    {sc.mathFormula || sc.mathVisualType}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Full Per-Scene Inspector & Regeneration Studio */}
        {selectedScene && (
          <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
            {/* Live Scene Frame Preview */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  Xem trước khung hình Cảnh {safeIdx + 1} · {selectedScene.stage}
                </span>
                <span className="font-mono-math text-[11px] text-slate-400">
                  {project.settings.aspectRatio} · {selectedScene.durationSec}s
                </span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center min-h-[180px]">
                {selectedScene.veoVideoUrl ? (
                  <video
                    src={selectedScene.veoVideoUrl}
                    controls
                    className={
                      project.settings.aspectRatio === '9:16'
                        ? 'max-h-[260px] aspect-[9/16]'
                        : 'w-full aspect-video'
                    }
                  />
                ) : scenePreviewUrl ? (
                  <img
                    src={scenePreviewUrl}
                    alt={selectedScene.title}
                    className={
                      project.settings.aspectRatio === '9:16'
                        ? 'max-h-[260px] w-auto object-contain'
                        : 'w-full h-auto object-contain'
                    }
                  />
                ) : (
                  <span className="text-slate-500">Đang dựng khung hình xem trước...</span>
                )}
              </div>
              {selectedScene.audioUrl && (
                <div className="space-y-1">
                  <audio controls src={selectedScene.audioUrl} className="w-full h-8" />
                  <div className="text-[11px] text-emerald-300 font-mono-math tabular-nums">
                    WAV: {selectedScene.audioDurationSec || selectedScene.durationSec}s · Cảnh:{' '}
                    {selectedScene.durationSec}s
                  </div>
                </div>
              )}
            </div>

            {/* Direct Scene Fields & Single-Scene Regeneration */}
            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Thời lượng (s)</label>
                  <input
                    type="number"
                    min={3}
                    max={45}
                    value={selectedScene.durationSec}
                    onChange={(e) =>
                      updateScene(safeIdx, { durationSec: Math.max(3, Number(e.target.value) || 6) })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono-math tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Chuyển động</label>
                  <select
                    value={selectedScene.motionEffect || 'zoom_in'}
                    onChange={(e) =>
                      updateScene(safeIdx, {
                        motionEffect: e.target.value as SceneItem['motionEffect'],
                      })
                    }
                    className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="zoom_in">Zoom In</option>
                    <option value="zoom_out">Zoom Out</option>
                    <option value="pan_right">Pan Right</option>
                    <option value="pan_left">Pan Left</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Phong cách</label>
                  <select
                    value={selectedScene.visualStyle}
                    onChange={(e) =>
                      updateScene(safeIdx, { visualStyle: e.target.value as VisualStyleCode })
                    }
                    className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    {Object.entries(VISUAL_STYLE_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.short}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Mô hình Toán</label>
                  <select
                    value={selectedScene.mathVisualType}
                    onChange={(e) =>
                      updateScene(safeIdx, { mathVisualType: e.target.value as MathVisualType })
                    }
                    className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="square_root">Căn bậc hai</option>
                    <option value="function_graph">Đồ thị hàm số</option>
                    <option value="circle_geometry">Đường tròn</option>
                    <option value="trig_right_triangle">Lượng giác</option>
                    <option value="cube_root">Lập phương</option>
                    <option value="space_3d">Hình học 3D</option>
                    <option value="formula_steps">Các bước giải</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Chữ hiển thị trên bảng</label>
                  <input
                    type="text"
                    value={selectedScene.onScreenText}
                    onChange={(e) => updateScene(safeIdx, { onScreenText: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Công thức LaTeX (SVG/KaTeX)</label>
                  <input
                    type="text"
                    value={selectedScene.mathFormula}
                    onChange={(e) => updateScene(safeIdx, { mathFormula: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono-math"
                  />
                </div>
              </div>

              {selectedScene.mathFormula && (
                <div className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 overflow-x-auto">
                  <span className="text-[11px] text-slate-400 shrink-0">Công thức thực tế:</span>
                  <MathFormula latex={selectedScene.mathFormula} engine="svg" svgColor="#93c5fd" svgHeightPx={24} />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Lời thoại Tiếng Việt (Phụ đề & TTS)</label>
                  <textarea
                    rows={2}
                    value={selectedScene.dialogue}
                    onChange={(e) => updateScene(safeIdx, { dialogue: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Lời thoại Tiếng Anh</label>
                  <textarea
                    rows={2}
                    value={selectedScene.dialogueEn}
                    onChange={(e) => updateScene(safeIdx, { dialogueEn: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickGenTts(safeIdx)}
                  disabled={fixingTtsIdx === safeIdx || regenWholeIdx === safeIdx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium whitespace-nowrap shrink-0"
                >
                  {fixingTtsIdx === safeIdx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  Tạo lại giọng WAV
                </button>
                <button
                  type="button"
                  onClick={() => handleRegenerateSceneImage(safeIdx)}
                  disabled={regenImgIdx === safeIdx || regenWholeIdx === safeIdx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium whitespace-nowrap shrink-0"
                >
                  {regenImgIdx === safeIdx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  Tạo lại ảnh cảnh
                </button>
                <button
                  type="button"
                  onClick={() => handleRegenerateSceneVideo(safeIdx)}
                  disabled={regenVidIdx === safeIdx || regenWholeIdx === safeIdx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium whitespace-nowrap shrink-0"
                >
                  {regenVidIdx === safeIdx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Video className="w-3.5 h-3.5" />
                  )}
                  Tạo lại Video AI
                </button>
                <button
                  type="button"
                  onClick={() => handleRegenerateWholeScene(safeIdx)}
                  disabled={regenWholeIdx === safeIdx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-medium whitespace-nowrap shrink-0"
                >
                  {regenWholeIdx === safeIdx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Tạo lại trọn bộ cảnh {safeIdx + 1}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('scene')}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap shrink-0"
                >
                  Mở Scene Studio
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4-Pillar Quality Control Report */}
      {project.qualityReport && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {project.qualityReport.passed ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              )}
              <h2 className="text-sm font-semibold text-slate-900">
                Báo cáo Quality Control (Kiến thức · Hình ảnh · Âm thanh · Video)
              </h2>
            </div>
            <div className="text-xs font-mono-math tabular-nums text-slate-600">
              Nghiêm trọng: {project.qualityReport.criticalCount} · Cảnh báo:{' '}
              {project.qualityReport.warningCount}
            </div>
          </div>

          <p className="text-xs text-slate-700">{project.qualityReport.summary}</p>

          {project.qualityReport.issues.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {project.qualityReport.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div
                      className={`font-semibold ${
                        issue.severity === 'critical' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      [{issue.pillar.toUpperCase()} · {issue.severity === 'critical' ? 'NGHIÊM TRỌNG' : 'CẢNH BÁO'}] {issue.message}
                    </div>
                    <div className="text-slate-600">Gợi ý: {issue.suggestion}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {issue.pillar === 'audio' && typeof issue.sceneIndex === 'number' && (
                      <button
                        type="button"
                        onClick={() => handleQuickGenTts(issue.sceneIndex!)}
                        disabled={fixingTtsIdx === issue.sceneIndex}
                        className="px-2.5 py-1.5 bg-blue-50 text-blue-700 rounded hover:bg-blue-100 font-medium"
                      >
                        Tạo giọng cảnh {issue.sceneIndex + 1}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleJumpToIssue(issue)}
                      className="px-2.5 py-1.5 border border-slate-200 text-slate-700 rounded hover:bg-slate-50"
                    >
                      Mở công cụ sửa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MP4 Output Verification Report (FFprobe) */}
      {project.videoUrl && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Kiểm tra kỹ thuật MP4 đầu ra (Codec · Đồng bộ A/V · Khung hình · Phát & Tải)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleVerifyMp4Now}
              disabled={verifyingMp4}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifyingMp4 ? 'animate-spin' : ''}`} />
              {verifyingMp4 ? 'Đang kiểm tra...' : 'Kiểm tra lại file MP4'}
            </button>
          </div>

          {project.mp4Verification ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Chuẩn nén</div>
                  <div className="font-mono-math font-semibold text-slate-900 mt-0.5">
                    {project.mp4Verification.videoCodec.toUpperCase()} /{' '}
                    {project.mp4Verification.audioCodec.toUpperCase()}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      project.mp4Verification.isH264Aac ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {project.mp4Verification.isH264Aac ? 'Đạt chuẩn H.264/AAC' : 'Chưa đạt'}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Tỷ lệ & Khung hình</div>
                  <div className="font-mono-math font-semibold text-slate-900 mt-0.5">
                    {project.mp4Verification.width}×{project.mp4Verification.height} (
                    {project.mp4Verification.aspectRatioActual})
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      project.mp4Verification.aspectRatioMatch ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {project.mp4Verification.fps} fps ·{' '}
                    {project.mp4Verification.aspectRatioMatch ? 'Khớp tỷ lệ' : 'Lệch tỷ lệ'}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Đồng bộ Âm thanh/Hình</div>
                  <div className="font-mono-math font-semibold text-slate-900 mt-0.5">
                    Lệch {project.mp4Verification.avDriftSec}s
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      project.mp4Verification.avSynced ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    V {project.mp4Verification.videoDurationSec}s / A{' '}
                    {project.mp4Verification.audioDurationSec}s
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Thời lượng MP4</div>
                  <div className="font-mono-math font-semibold text-slate-900 mt-0.5">
                    {project.mp4Verification.durationSec}s
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      project.mp4Verification.durationMatch ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {project.mp4Verification.durationMatch ? 'Khớp kịch bản' : 'Chênh thời lượng'}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Phát & Tải tệp</div>
                  <div className="font-mono-math font-semibold text-slate-900 mt-0.5">
                    {formatFileSize(project.mp4Verification.fileSizeBytes)}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      project.mp4Verification.playable && project.mp4Verification.downloadable
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {project.mp4Verification.playable ? 'Sẵn sàng phát & tải' : 'Kiểm tra lại'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-600">{project.mp4Verification.summary}</div>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              Nhấn &ldquo;Kiểm tra lại file MP4&rdquo; để chạy ffprobe xác minh codec, tỷ lệ và đồng bộ A/V.
            </div>
          )}
        </section>
      )}

      {/* Render Mode Disclosure + Preview Player */}
      {project.videoUrl && (
        <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Chế độ kết xuất thực tế:{' '}
            <strong className="text-blue-300">
              {project.renderMode === 'veo_ai'
                ? 'Veo / Omni AI Video'
                : project.renderMode === 'hybrid'
                  ? 'Hybrid (Veo AI + Animated Video)'
                  : 'Animated Video (Chuyển động Ken Burns + Đồ họa Toán học + Giọng đọc TTS + Phụ đề FFmpeg)'}
            </strong>
          </span>
          <span className="font-mono-math tabular-nums text-slate-300">
            Thời lượng MP4: {project.videoDurationSec || Math.round(totalWithCards)}s
          </span>
        </div>
      )}

      <VideoPreviewPlayer
        videoUrl={project.videoUrl}
        aspectRatio={project.settings.aspectRatio}
        scenes={project.scenes}
        languageMode={project.settings.language}
        introDurationSec={project.editorConfig.includeIntro ? 3 : 0}
        subtitlesBurnedIn={project.settings.includeSubtitles}
        onSeekToScene={(idx) => setSelectedSceneIdx(idx)}
        onRegenerateVideo={handleExportMp4}
        onSaveToLibrary={() => onSaveProject()}
        rendering={rendering}
        saving={savingProject}
      />

      {project.videoUrl && (
        <PostVideoQuiz
          quiz={project.quiz}
          loading={quizLoading}
          onGenerateQuiz={async () => {
            if (!project.analysis) return;
            setQuizLoading(true);
            try {
              const quiz = await generateQuizApi(project);
              const updated = { ...project, quiz };
              onChangeProject(updated);
              await onSaveProject(updated);
            } finally {
              setQuizLoading(false);
            }
          }}
        />
      )}
    </div>
  );
}
