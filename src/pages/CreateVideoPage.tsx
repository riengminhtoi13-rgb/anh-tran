import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Film,
  Loader2,
  Mic,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import {
  DEFAULT_CLASSROOM_BACKDROP,
  LESSON_PRESETS,
  SUBJECTS,
  TEXTBOOKS,
  VIDEO_STYLES,
  VISUAL_STYLE_META,
  VOICE_STYLES,
  type AICharacter,
  type GradeLevel,
  type LanguageMode,
  type ProductionMode,
  type SceneItem,
  type VideoProject,
  type WorkspacePage,
} from '../types/studio';
import {
  analyzeLessonApi,
  extractLessonFile,
  generateQuizApi,
  generateSceneImageApi,
  generateSceneTtsApi,
  generateStoryboardApi,
  retryVideoJobApi,
  runQualityCheckApi,
  startFinalRenderJobApi,
  startSceneVideoJobApi,
  waitForVideoJob,
} from '../services/studioApi';
import { MathFormula } from '../components/MathFormula';
import { VideoPreviewPlayer } from '../components/VideoPreviewPlayer';
import { PostVideoQuiz } from '../components/PostVideoQuiz';
import { renderIntroOrOutroFrame, renderSceneFrameDataUrl } from '../video/sceneRenderer';

interface CreateVideoPageProps {
  project: VideoProject;
  characters: AICharacter[];
  onChangeProject: (p: VideoProject) => void;
  onSaveProject: (p?: VideoProject) => Promise<void>;
  savingProject: boolean;
  onNavigate: (page: WorkspacePage) => void;
  onEditScene?: (sceneIndex: number) => void;
}

export function CreateVideoPage({
  project,
  characters,
  onChangeProject,
  onSaveProject,
  savingProject,
  onNavigate,
  onEditScene,
}: CreateVideoPageProps) {
  const [extracting, setExtracting] = useState(false);
  const [uploadedInfo, setUploadedInfo] = useState<{ name: string; sourceType: string } | null>(
    null,
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [directing, setDirecting] = useState(false);
  const [generatingAssets, setGeneratingAssets] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [paidConfirmed, setPaidConfirmed] = useState(false);
  const [qcLoading, setQcLoading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const mainCharacter =
    characters.find((c) => c.id === project.settings.mainCharacterId) || characters[0];
  const sideCharacter = characters.find((c) => c.id === project.settings.sideCharacterId);

  const estimatedScenes =
    project.scenes.length > 0
      ? project.scenes.length
      : project.settings.durationSec >= 150
        ? 12
        : project.settings.durationSec >= 110
          ? 10
          : project.settings.durationSec >= 80
            ? 9
            : 8;

  const estimatedPaidImages =
    project.productionMode === 'ECONOMY'
      ? 0
      : project.productionMode === 'BALANCED'
        ? Math.ceil(estimatedScenes / 2)
        : estimatedScenes;

  const estimatedPaidClips = project.productionMode === 'PREMIUM' ? estimatedScenes : 0;

  const pushHistory = (p: VideoProject, action: string): VideoProject => ({
    ...p,
    editHistory: [...(p.editHistory || []), { at: Date.now(), action }].slice(-30),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const data = await extractLessonFile(file);
      const nextTitle =
        project.title.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setUploadedInfo({ name: file.name, sourceType: data.sourceType });
      onChangeProject({
        ...project,
        title: nextTitle,
        rawContent: project.rawContent
          ? `${project.rawContent}\n\n${data.extractedText}`
          : data.extractedText,
      });
      setInfoMsg(
        `Đã trích xuất nội dung từ "${file.name}" (${data.sourceType.toUpperCase()}, ${data.extractedText.length} ký tự).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc tệp.');
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const handleAnalyze = async () => {
    if (!project.title.trim() || !project.rawContent.trim()) {
      setErrorMsg('Vui lòng nhập tên bài học và nội dung tài liệu ở Khu vực A.');
      return;
    }
    setAnalyzing(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const analysis = await analyzeLessonApi(project);
      const updated = pushHistory(
        { ...project, analysis, status: project.scenes.length ? project.status : 'DRAFT' },
        'Phân tích tài liệu với AI Director',
      );
      onChangeProject(updated);
      setInfoMsg('AI Director đã phân tích xong kiến thức trọng tâm, công thức và định hướng kể chuyện.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi phân tích bài học.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDirectStoryboard = async () => {
    if (!project.analysis) {
      setErrorMsg('Vui lòng phân tích nội dung bài học ở Khu vực A trước.');
      return;
    }
    setDirecting(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const scenes = await generateStoryboardApi({
        project,
        mainCharacterName: mainCharacter?.name || 'Thầy Minh',
        mainCharacterAppearance: `${mainCharacter?.appearance || ''} ${mainCharacter?.faceDetails || ''}`,
        mainCharacterOutfit: mainCharacter?.outfit || '',
        sideCharacterName: sideCharacter?.name,
        sideCharacterAppearance: sideCharacter
          ? `${sideCharacter.appearance} ${sideCharacter.faceDetails || ''}`
          : undefined,
        sideCharacterOutfit: sideCharacter?.outfit,
      });

      const normalized: SceneItem[] = scenes.map((s, idx) => ({
        ...s,
        id: s.id || `scene_${idx + 1}`,
        imageUrl: s.imageUrl || DEFAULT_CLASSROOM_BACKDROP,
        videoStatus: 'IDLE',
        motionEffect: (['zoom_in', 'pan_right', 'zoom_out', 'pan_left'] as const)[idx % 4],
      }));

      const updated = pushHistory(
        { ...project, scenes: normalized, status: 'STORYBOARD_READY' },
        `AI Director tạo ${normalized.length} phân cảnh đa phong cách`,
      );
      onChangeProject(updated);
      await onSaveProject(updated);
      setInfoMsg(`AI Director đã hoàn thiện ${normalized.length} cảnh với phối hợp phong cách thông minh.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo kịch bản.');
    } finally {
      setDirecting(false);
    }
  };

  const handleRunProductionPipeline = async () => {
    if (project.scenes.length === 0) {
      setErrorMsg('Chưa có cảnh nào. Hãy chạy AI Director tạo storyboard ở Khu vực C trước.');
      return;
    }
    if (project.productionMode !== 'ECONOMY' && !paidConfirmed) {
      setErrorMsg(
        'Vui lòng tích xác nhận chi phí sử dụng API hình ảnh/video trả phí trước khi chạy chế độ BALANCED hoặc PREMIUM.',
      );
      return;
    }

    setGeneratingAssets(true);
    setErrorMsg('');
    setInfoMsg('');
    let working = [...project.scenes];
    onChangeProject({ ...project, status: 'GENERATING' });

    try {
      let animatedFallbackCount = 0;

      for (let i = 0; i < working.length; i++) {
        const sc = working[i];
        // 1. Optional AI Image in BALANCED / PREMIUM
        if (project.productionMode !== 'ECONOMY' && (project.productionMode === 'PREMIUM' || i % 2 === 0)) {
          setProgressNote(`Cảnh ${i + 1}/${working.length}: Đang kiểm tra & tạo hình ảnh AI...`);
          const lockedChars = [mainCharacter, sideCharacter].filter(
            (c): c is NonNullable<typeof c> => Boolean(c),
          );
          const imgRes = await generateSceneImageApi({
            mode: 'scene',
            prompt: sc.imagePrompt,
            aspectRatio: project.settings.aspectRatio,
            characters: lockedChars.map((c) => ({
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
          });
          if (imgRes.available && imgRes.imageUrl) {
            working[i] = {
              ...working[i],
              imageUrl: imgRes.imageUrl,
              imageSource: 'ai_generated',
              imageModel: imgRes.modelUsed,
              imageSeed: imgRes.seed,
              imagePromptUsed: imgRes.promptUsed,
              characterIds: imgRes.lockedCharacterIds,
            };
          }
        }

        // 2. Real TTS Voiceover with per-scene character speaker & auto duration sync
        if (!working[i].audioUrl) {
          setProgressNote(`Cảnh ${i + 1}/${working.length}: Đang tạo giọng đọc & đồng bộ thời lượng...`);
          const speakerChar =
            (sc.voiceSpeakerId && characters.find((c) => c.id === sc.voiceSpeakerId)) ||
            characters.find((c) =>
              (sc.voiceSpeaker || '').toLowerCase().includes(c.name.toLowerCase()),
            ) ||
            mainCharacter;

          const tts = await generateSceneTtsApi({
            text: sc.dialogue,
            textEn: sc.dialogueEn,
            languageMode: project.settings.language,
            bilingualOrder: project.settings.bilingualOrder,
            voicePreset: speakerChar?.voicePreset || 'Kore',
            voiceStyleLabel: project.settings.voiceStyle,
            emotion: sc.emotion,
            speakingRate: sc.speakingRate || 1,
          });
          working[i] = {
            ...working[i],
            audioUrl: tts.audioUrl,
            audioDurationSec: tts.durationSec,
            ttsModel: tts.modelUsed || 'gemini-3.8-flash-lite-tts',
            durationSec: Math.max(sc.durationSec, Math.ceil(tts.durationSec + 0.6)),
          };
        }

        // 3. Async Video Generation Engine from reference image with retry & Animated Video fallback
        if (project.productionMode === 'PREMIUM') {
          setProgressNote(`Cảnh ${i + 1}/${working.length}: Đang xếp hàng Video AI từ ảnh tham chiếu...`);
          const refImg =
            working[i].imageUrl ||
            mainCharacter?.referenceSheetUrl ||
            mainCharacter?.avatarUrl;

          const initialJob = await startSceneVideoJobApi({
            sceneId: sc.id,
            motionPrompt: sc.motionPrompt || sc.visualDescription,
            cameraMovement: sc.cameraMovement || 'Smooth dolly in',
            aspectRatio: project.settings.aspectRatio,
            durationSec: working[i].durationSec,
            referenceImageUrl: refImg,
            maxRetries: 2,
          });

          const finalJob = await waitForVideoJob(initialJob, (live) => {
            setProgressNote(
              `Cảnh ${i + 1}/${working.length}: ${live.stageLabel} (Lần ${Math.max(1, live.attempt)}/${live.maxAttempts})`,
            );
          });

          const vidRes = finalJob.result;
          const isFallback = finalJob.status !== 'COMPLETED';
          if (isFallback) animatedFallbackCount++;

          working[i] = {
            ...working[i],
            veoVideoUrl: vidRes?.videoUrl,
            videoModel: vidRes?.model || finalJob.model || 'gemini-omni-1.2-flash',
            videoJobId: finalJob.id,
            videoFallbackReason: finalJob.fallbackReason || vidRes?.fallbackReason,
            videoMessage: vidRes?.message || finalJob.message,
            videoStatus:
              finalJob.status === 'COMPLETED'
                ? 'COMPLETED'
                : finalJob.status === 'FAILED'
                  ? 'FAILED'
                  : 'FALLBACK_ANIMATED',
          };
        } else {
          animatedFallbackCount++;
          working[i] = {
            ...working[i],
            videoModel: 'Animated Video (Ken Burns + Math SVG)',
            videoStatus: 'FALLBACK_ANIMATED',
            videoMessage:
              'Đang sử dụng Animated Video (chuyển động camera Ken Burns + Đồ họa Toán SVG + âm thanh TTS).',
          };
        }

        onChangeProject({ ...project, status: 'GENERATING', scenes: [...working] });
      }

      const readyProj = pushHistory(
        { ...project, status: 'EDITING', scenes: working },
        'Hoàn tất tạo giọng đọc & tài nguyên từng cảnh',
      );
      onChangeProject(readyProj);
      await onSaveProject(readyProj);
      setInfoMsg(
        animatedFallbackCount > 0 && project.productionMode === 'PREMIUM'
          ? `Đã tạo xong tài nguyên ${working.length} cảnh. ${animatedFallbackCount} cảnh không khả dụng Video AI (cần Paid key/hết hạn mức) đã tự động chuyển sang Animated Video mượt mà.`
          : 'Đã tạo xong toàn bộ tài nguyên giọng đọc và hình ảnh/chuyển động cho các cảnh!',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi trong quá trình tạo tài nguyên.');
    } finally {
      setGeneratingAssets(false);
      setProgressNote('');
    }
  };

  const handleRetrySceneVideo = async (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc) return;
    setErrorMsg('');
    setProgressNote(`Đang thử lại tạo Video AI cho Cảnh ${idx + 1}...`);
    try {
      const refImg =
        sc.imageUrl || mainCharacter?.referenceSheetUrl || mainCharacter?.avatarUrl;
      const job = sc.videoJobId
        ? await retryVideoJobApi(sc.videoJobId)
        : await startSceneVideoJobApi({
            sceneId: sc.id,
            motionPrompt: sc.motionPrompt || sc.visualDescription,
            cameraMovement: sc.cameraMovement || 'Smooth slow dolly in',
            aspectRatio: project.settings.aspectRatio,
            durationSec: sc.durationSec,
            referenceImageUrl: refImg,
            maxRetries: 2,
          });
      const finalJob = await waitForVideoJob(job, (live) => {
        setProgressNote(`Cảnh ${idx + 1}: ${live.stageLabel}`);
      });
      const next = project.scenes.map((item, i) =>
        i === idx
          ? {
              ...item,
              veoVideoUrl: finalJob.result?.videoUrl,
              videoModel: finalJob.result?.model || finalJob.model,
              videoJobId: finalJob.id,
              videoFallbackReason: finalJob.fallbackReason,
              videoMessage: finalJob.result?.message || finalJob.message,
              videoStatus:
                finalJob.status === 'COMPLETED'
                  ? ('COMPLETED' as const)
                  : finalJob.status === 'FAILED'
                    ? ('FAILED' as const)
                    : ('FALLBACK_ANIMATED' as const),
            }
          : item,
      );
      onChangeProject({ ...project, scenes: next });
      setInfoMsg(finalJob.result?.message || finalJob.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thử lại tác vụ video.');
    } finally {
      setProgressNote('');
    }
  };

  const handleQualityAndExport = async () => {
    if (project.scenes.length === 0) return;
    setQcLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const report = await runQualityCheckApi(project);
      const withQc = { ...project, qualityReport: report, status: 'QUALITY_CHECK' as const };
      onChangeProject(withQc);

      if (!report.passed) {
        setErrorMsg(
          `Kiểm định chất lượng phát hiện ${report.criticalCount} lỗi nghiêm trọng. Vui lòng xem chi tiết hoặc vào Video Editor để sửa trước khi xuất.`,
        );
        return;
      }

      setQcLoading(false);
      setRendering(true);
      setProgressNote('Đang kết xuất khung hình & ghép MP4 H.264/AAC...');

      const renderedScenes = [];
      for (let i = 0; i < project.scenes.length; i++) {
        const s = project.scenes[i];
        setProgressNote(`Đang dựng khung hình ${project.editorConfig.resolution} cảnh ${i + 1}/${project.scenes.length}...`);
        const frameDataUrl = await renderSceneFrameDataUrl({
          scene: s,
          aspectRatio: project.settings.aspectRatio,
          resolution: project.editorConfig.resolution,
          mainCharacter,
          sideCharacter,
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
            title: 'Ghi nhớ kiến thức trọng tâm',
            subtitle: 'AI Math Video Studio Pro',
            aspectRatio: project.settings.aspectRatio,
            resolution: project.editorConfig.resolution,
          })
        : undefined;

      setProgressNote('Đang xếp hàng FFmpeg kết xuất MP4 H.264/AAC...');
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
        setProgressNote(live.stageLabel);
      });

      if (finishedJob.status === 'FAILED' || !finishedJob.result?.videoUrl) {
        throw new Error(finishedJob.message || 'Lỗi khi kết xuất video MP4.');
      }

      const out = {
        videoUrl: finishedJob.result.videoUrl,
        durationSec: finishedJob.result.durationSec || 0,
        renderMode: finishedJob.result.renderMode || ('animated_video' as const),
        resolution: finishedJob.result.resolution || project.editorConfig.resolution,
        verification: finishedJob.result.verification,
      };

      const doneProj = pushHistory(
        {
          ...withQc,
          status: 'COMPLETED',
          videoUrl: out.videoUrl,
          renderMode: out.renderMode,
          videoDurationSec: out.durationSec,
          mp4Verification: out.verification,
        },
        `Xuất MP4 ${out.resolution} (${out.renderMode})`,
      );
      onChangeProject(doneProj);
      await onSaveProject(doneProj);
      setInfoMsg(
        out.renderMode === 'animated_video'
          ? `Đã xuất MP4 ${out.resolution} thành công (Chế độ Animated Video: hình ảnh động, đồ họa Toán học, giọng đọc TTS và phụ đề).`
          : `Đã xuất MP4 ${out.resolution} thành công!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kiểm định hoặc xuất MP4.');
    } finally {
      setQcLoading(false);
      setRendering(false);
      setProgressNote('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Create New Video · Quy trình 6 khu vực</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Trạng thái dự án: <strong className="text-blue-700">{project.status}</strong> · Chế độ:{' '}
            <strong>{project.productionMode}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSaveProject()}
          disabled={savingProject}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
        >
          <Save className="w-3.5 h-3.5" />
          {savingProject ? 'Đang lưu...' : 'Lưu dự án'}
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>{errorMsg}</div>
        </div>
      )}
      {infoMsg && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>{infoMsg}</div>
        </div>
      )}

      {/* A. INPUT LESSON */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">A. INPUT LESSON · Nhập bài học & Tài liệu</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value=""
              onChange={(e) => {
                const f = LESSON_PRESETS.find((p) => p.id === e.target.value);
                if (f) {
                  onChangeProject({
                    ...project,
                    title: f.title,
                    subject: f.subject,
                    grade: f.grade,
                    textbook: f.textbook,
                    learningObjectives: f.learningObjectives,
                    rawContent: f.content,
                  });
                }
              }}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
            >
              <option value="">Nạp bài mẫu SGK...</option>
              {LESSON_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.subject} {p.grade} - {p.title}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg cursor-pointer hover:bg-blue-100">
              {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{extracting ? 'Đang trích xuất...' : 'Tải PDF, DOCX, PPTX, Ảnh'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tên bài học</label>
            <input
              type="text"
              value={project.title}
              onChange={(e) => onChangeProject({ ...project, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Môn học & Lớp</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={project.subject}
                onChange={(e) => onChangeProject({ ...project, subject: e.target.value })}
                className="px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={project.grade}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    grade: e.target.value as GradeLevel,
                    settings: { ...project.settings, targetGrade: e.target.value as GradeLevel },
                  })
                }
                className="px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="6">Lớp 6</option>
                <option value="7">Lớp 7</option>
                <option value="8">Lớp 8</option>
                <option value="9">Lớp 9</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bộ sách</label>
            <select
              value={project.textbook}
              onChange={(e) => onChangeProject({ ...project, textbook: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {TEXTBOOKS.map((tb) => (
                <option key={tb} value={tb}>{tb}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Mục tiêu kiến thức cần đạt</label>
          <input
            type="text"
            value={project.learningObjectives || ''}
            onChange={(e) => onChangeProject({ ...project, learningObjectives: e.target.value })}
            placeholder="Ví dụ: Học sinh hiểu định nghĩa căn bậc hai số học và vận dụng tính cạnh hình vuông..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-slate-700">
              Nội dung tài liệu / giáo án
              {uploadedInfo && (
                <span className="ml-2 text-blue-700">
                  · Đã nạp từ {uploadedInfo.name} ({uploadedInfo.sourceType.toUpperCase()})
                </span>
              )}
            </label>
            {project.rawContent && (
              <button
                type="button"
                onClick={() => {
                  onChangeProject({ ...project, rawContent: '' });
                  setUploadedInfo(null);
                }}
                className="text-[11px] text-slate-500 hover:text-rose-600"
              >
                Xóa nội dung
              </button>
            )}
          </div>
          <textarea
            rows={5}
            value={project.rawContent}
            onChange={(e) => onChangeProject({ ...project, rawContent: e.target.value })}
            placeholder="Dán nội dung từ SGK/giáo án hoặc tải lên tệp PDF, DOCX, PPTX, TXT, Hình ảnh..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {analyzing ? 'Gemini đang phân tích...' : 'Phân tích nội dung bài học'}
          </button>

          {project.analysis && (
            <div className="text-xs text-emerald-700 font-medium tabular-nums">
              Đã phân tích · {project.analysis.coreConcepts?.length || 0} khái niệm ·{' '}
              {project.analysis.formulas?.length || 0} công thức ·{' '}
              {project.analysis.examples?.length || 0} ví dụ
            </div>
          )}
        </div>

        {project.analysis && (
          <div className="space-y-4 pt-4 border-t border-slate-100 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900">Tóm tắt & Đối chiếu GDPT 2018</div>
                <p className="text-slate-700 leading-relaxed">{project.analysis.summary}</p>
                <p className="text-slate-600">{project.analysis.curriculumAlignment}</p>
                {project.analysis.storytellingApproach && (
                  <p className="text-indigo-700 font-medium">
                    Định hướng đạo diễn: {project.analysis.storytellingApproach}
                  </p>
                )}
              </div>

              <div className="p-3.5 bg-indigo-50/50 rounded-lg border border-indigo-100 space-y-2">
                <div className="font-semibold text-indigo-900">Công thức & Điều kiện xác định</div>
                <div className="space-y-2">
                  {project.analysis.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="bg-white px-3 py-2 rounded-lg border border-indigo-100 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-slate-800">{f.name}</div>
                        {f.condition && (
                          <div className="text-[11px] text-slate-500">Điều kiện: {f.condition}</div>
                        )}
                      </div>
                      <MathFormula latex={f.latex} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900">Khái niệm trọng tâm</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {(project.analysis.coreConcepts || []).map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900">Định lý & Tính chất</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {(project.analysis.theorems || []).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900">Ví dụ minh họa & Bài tập</div>
                {(project.analysis.examples || []).map((ex, i) => (
                  <div key={i} className="text-slate-700 pb-1 border-b border-slate-100 last:border-0">
                    <div className="font-medium text-slate-900">{ex.problem}</div>
                    <div className="text-[11px] text-blue-700">Đáp án: {ex.answer}</div>
                  </div>
                ))}
                {(project.analysis.exercises || []).length > 0 && (
                  <div className="text-[11px] text-slate-500 pt-1">
                    Bài tập: {project.analysis.exercises.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* B. VIDEO SETTINGS + COST ESTIMATOR */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
          B. VIDEO SETTINGS · Thiết lập sản xuất & Ước tính tài nguyên
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Thời lượng (1–3 phút)</label>
            <div className="flex gap-2">
              <select
                value={project.settings.durationPreset}
                onChange={(e) => {
                  const preset = e.target.value as VideoProject['settings']['durationPreset'];
                  const mapSec: Record<string, number> = {
                    '60s': 60,
                    '90s': 90,
                    '120s': 120,
                    '180s': 180,
                  };
                  onChangeProject({
                    ...project,
                    settings: {
                      ...project.settings,
                      durationPreset: preset,
                      durationSec: mapSec[preset] || project.settings.durationSec,
                    },
                  });
                }}
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="60s">1 phút (8 phân cảnh)</option>
                <option value="90s">1.5 phút (9 phân cảnh)</option>
                <option value="120s">2 phút (10 phân cảnh)</option>
                <option value="180s">3 phút (12 phân cảnh)</option>
                <option value="custom">Tùy chỉnh (60–180s)</option>
              </select>
              {project.settings.durationPreset === 'custom' && (
                <input
                  type="number"
                  min={60}
                  max={180}
                  step={10}
                  value={project.settings.durationSec}
                  onChange={(e) =>
                    onChangeProject({
                      ...project,
                      settings: {
                        ...project.settings,
                        durationSec: Math.max(60, Math.min(180, Number(e.target.value) || 90)),
                      },
                    })
                  }
                  className="w-20 px-2.5 py-2 text-sm font-mono-math tabular-nums border border-slate-200 rounded-lg"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tỷ lệ & Chất lượng xuất</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={project.settings.aspectRatio}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    settings: { ...project.settings, aspectRatio: e.target.value as '16:9' | '9:16' },
                  })
                }
                className="px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="16:9">16:9 Ngang</option>
                <option value="9:16">9:16 Dọc</option>
              </select>
              <select
                value={project.editorConfig.resolution}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    editorConfig: {
                      ...project.editorConfig,
                      resolution: e.target.value as '720p' | '1080p',
                    },
                  })
                }
                className="px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="1080p">1080p Full HD</option>
                <option value="720p">720p HD</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ngôn ngữ</label>
            <select
              value={project.settings.language}
              onChange={(e) =>
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, language: e.target.value as LanguageMode },
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">Tiếng Anh</option>
              <option value="bilingual">Song ngữ Việt – Anh</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phong cách hình ảnh</label>
            <select
              value={project.settings.style}
              onChange={(e) =>
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, style: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {VIDEO_STYLES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Giọng đọc chủ đạo</label>
            <select
              value={project.settings.voiceStyle}
              onChange={(e) =>
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, voiceStyle: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {VOICE_STYLES.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Chế độ chi phí</label>
            <select
              value={project.productionMode}
              onChange={(e) =>
                onChangeProject({ ...project, productionMode: e.target.value as ProductionMode })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="ECONOMY">ECONOMY (Tiết kiệm · Đồ họa động + TTS)</option>
              <option value="BALANCED">BALANCED (Cân bằng · Ảnh AI + Đồ họa)</option>
              <option value="PREMIUM">PREMIUM (Điện ảnh · Video AI + Hậu kỳ)</option>
            </select>
          </div>
        </div>

        {/* Resource & Cost Estimate Bar */}
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 tabular-nums text-slate-700">
            <span>Số phân cảnh: <strong>{estimatedScenes}</strong></span>
            <span>·</span>
            <span>Ảnh AI trả phí dự kiến: <strong>{estimatedPaidImages}</strong></span>
            <span>·</span>
            <span>Clip Video AI trả phí: <strong>{estimatedPaidClips}</strong></span>
            <span>·</span>
            <span>Thời gian xử lý: <strong>~{project.productionMode === 'PREMIUM' ? '3–5 phút' : '30–60 giây'}</strong></span>
          </div>
          {project.productionMode !== 'ECONOMY' && (
            <label className="inline-flex items-center gap-2 text-indigo-800 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={paidConfirmed}
                onChange={(e) => setPaidConfirmed(e.target.checked)}
                className="accent-blue-600"
              />
              Xác nhận gọi API trả phí (nếu key có hỗ trợ)
            </label>
          )}
        </div>
      </section>

      {/* C. AI STORYBOARD & D. CHARACTER DESIGN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              C. AI STORYBOARD · Phân cảnh đa phong cách ({project.scenes.length} cảnh)
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDirectStoryboard}
                disabled={directing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {directing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {directing ? 'AI Director đang đạo diễn...' : 'AI Director tạo 8–12 cảnh'}
              </button>
              {project.scenes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('script')}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100"
                >
                  Sửa chi tiết <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {project.scenes.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Sau khi phân tích tài liệu ở Khu vực A, nhấn "AI Director tạo 8–12 cảnh" để xây dựng bảng phân cảnh hoàn chỉnh.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
              {project.scenes.map((sc, idx) => (
                <div key={sc.id} className="p-3.5 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-blue-700">
                      Cảnh {idx + 1} · {sc.stage}
                    </span>
                    <span className="tabular-nums font-mono-math">
                      {sc.durationSec}s · {VISUAL_STYLE_META[sc.visualStyle]?.short}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 line-clamp-1">{sc.title}</div>
                  <p className="text-xs text-slate-600 line-clamp-2">{sc.dialogue}</p>
                  {sc.mathFormula && (
                    <div className="px-2 py-1 bg-slate-50 border border-slate-100 rounded text-xs overflow-x-auto">
                      <MathFormula latex={sc.mathFormula} />
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span>
                      {sc.audioUrl ? 'Đã có giọng đọc' : 'Chưa tạo giọng'} ·{' '}
                      {sc.veoVideoUrl ? 'Clip Veo AI' : 'Animated Graphics'}
                    </span>
                    <button
                      type="button"
                      onClick={() => (onEditScene ? onEditScene(idx) : onNavigate('script'))}
                      className="font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Chỉnh sửa cảnh
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* D. CHARACTER DESIGN */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">D. CHARACTER DESIGN</h2>
            <button
              type="button"
              onClick={() => onNavigate('character')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Quản lý nhân vật
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nhân vật chính</label>
              <select
                value={project.settings.mainCharacterId}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    settings: { ...project.settings, mainCharacterId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            {mainCharacter && (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <img
                  src={mainCharacter.avatarUrl}
                  alt={mainCharacter.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-slate-900">{mainCharacter.name}</div>
                  <div className="text-slate-600 line-clamp-2">{mainCharacter.outfit}</div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nhân vật phụ</label>
              <select
                value={project.settings.sideCharacterId}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    settings: { ...project.settings, sideCharacterId: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Không dùng</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </div>

      {/* E. VIDEO GENERATION */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              E. VIDEO GENERATION · Tạo giọng đọc, hình ảnh & chuyển động từng cảnh
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hoặc tinh chỉnh từng cảnh riêng trong Scene Studio & Voice Studio.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('scene')}
              className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Mở Scene Studio
            </button>
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Mở Voice Studio
            </button>
            <button
              type="button"
              onClick={handleRunProductionPipeline}
              disabled={generatingAssets || project.scenes.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {generatingAssets ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
              {generatingAssets ? 'Đang sản xuất các cảnh...' : 'Chạy sản xuất toàn bộ cảnh'}
            </button>
          </div>
        </div>

        {progressNote && (
          <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-sm text-blue-900">
            <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
            <span>{progressNote}</span>
          </div>
        )}

        {project.scenes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3 font-medium">Cảnh</th>
                  <th className="py-2 pr-3 font-medium">Phong cách</th>
                  <th className="py-2 pr-3 font-medium">Giọng đọc</th>
                  <th className="py-2 pr-3 font-medium">Video Adapter</th>
                  <th className="py-2 font-medium text-right">Thời lượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {project.scenes.map((sc, idx) => (
                  <tr key={sc.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {idx + 1}. {sc.stage}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {VISUAL_STYLE_META[sc.visualStyle]?.short}
                    </td>
                    <td className="py-2.5 pr-3">
                      {sc.audioUrl ? (
                        <span className="text-emerald-700 font-medium">
                          Sẵn sàng ({sc.audioDurationSec || sc.durationSec}s)
                        </span>
                      ) : (
                        <span className="text-amber-700">Chưa tạo</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      <div className="flex items-center gap-2">
                        <span>
                          {sc.veoVideoUrl
                            ? `Video AI (${sc.videoModel || 'Omni'})`
                            : sc.videoStatus === 'FALLBACK_ANIMATED'
                              ? 'Animated Video (Dự phòng)'
                              : 'Animated Video + Math SVG'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRetrySceneVideo(idx)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                          title="Thử tạo/tải lại Video AI từ ảnh tham chiếu"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Thử lại
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono-math tabular-nums">{sc.durationSec}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* F. FINAL VIDEO & QUALITY CONTROL */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              F. FINAL VIDEO · Kiểm định chất lượng & Xuất MP4
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hệ thống chạy AI Quality Control (Kiến thức, Hình ảnh, Âm thanh, Video) trước khi kết xuất MP4.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Video className="w-3.5 h-3.5" />
              Mở Timeline 6 Track
            </button>
            <button
              type="button"
              onClick={handleQualityAndExport}
              disabled={qcLoading || rendering || project.scenes.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {qcLoading || rendering ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              {qcLoading
                ? 'Đang kiểm định QC...'
                : rendering
                  ? 'Đang xuất MP4...'
                  : 'Kiểm định & Xuất Video MP4'}
            </button>
          </div>
        </div>

        {project.qualityReport && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              project.qualityReport.passed
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="font-semibold">{project.qualityReport.summary}</div>
            {project.qualityReport.issues.slice(0, 4).map((iss) => (
              <div key={iss.id} className="text-slate-700">
                • [{iss.pillar.toUpperCase()}] {iss.message} — <em>{iss.suggestion}</em>
              </div>
            ))}
          </div>
        )}

        <VideoPreviewPlayer
          videoUrl={project.videoUrl}
          aspectRatio={project.settings.aspectRatio}
          scenes={project.scenes}
          languageMode={project.settings.language}
          introDurationSec={project.editorConfig.includeIntro ? 3 : 0}
          subtitlesBurnedIn={project.settings.includeSubtitles}
          onRegenerateVideo={handleQualityAndExport}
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
      </section>
    </div>
  );
}
