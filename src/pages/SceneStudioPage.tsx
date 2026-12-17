import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import {
  buildCharacterConsistencyPrompt,
  VISUAL_STYLE_META,
  type AICharacter,
  type MathVisualType,
  type SceneItem,
  type VideoProject,
  type VisualStyleCode,
  type WorkspacePage,
} from '../types/studio';
import {
  generateSceneImageApi,
  retryVideoJobApi,
  startSceneVideoJobApi,
  uploadImageFileApi,
  waitForVideoJob,
} from '../services/studioApi';
import { renderSceneFrameDataUrl } from '../video/sceneRenderer';
import { MathVisualizer } from '../components/MathVisualizer';
import { MathFormula } from '../components/MathFormula';

interface SceneStudioPageProps {
  project: VideoProject;
  characters: AICharacter[];
  onChangeProject: (p: VideoProject) => void;
  onNavigate: (page: WorkspacePage) => void;
}

export function SceneStudioPage({
  project,
  characters,
  onChangeProject,
  onNavigate,
}: SceneStudioPageProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [previewMode, setPreviewMode] = useState<'composite' | 'raw_ai'>('composite');
  const [compositeUrl, setCompositeUrl] = useState('');
  const [generatingImg, setGeneratingImg] = useState(false);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [generatingClip, setGeneratingClip] = useState(false);
  const [videoJobStage, setVideoJobStage] = useState('');
  const [variationNote, setVariationNote] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusKind, setStatusKind] = useState<'info' | 'error'>('info');

  const safeIdx = Math.min(selectedIdx, Math.max(0, project.scenes.length - 1));
  const scene = project.scenes[safeIdx];

  const defaultMainChar =
    characters.find((c) => c.id === project.settings.mainCharacterId) || characters[0];
  const defaultSideChar = characters.find((c) => c.id === project.settings.sideCharacterId);

  // Per-scene character ID locking (defaults to project main + side characters)
  const sceneCharacterIds = useMemo(() => {
    if (!scene) return [];
    if (scene.characterIds && scene.characterIds.length > 0) {
      return scene.characterIds;
    }
    return [defaultMainChar?.id, defaultSideChar?.id].filter((id): id is string => Boolean(id));
  }, [scene, defaultMainChar?.id, defaultSideChar?.id]);

  const lockedCharacters = useMemo(
    () =>
      sceneCharacterIds
        .map((id) => characters.find((c) => c.id === id))
        .filter((c): c is AICharacter => Boolean(c)),
    [sceneCharacterIds, characters],
  );

  const mainCharacter = lockedCharacters[0] || defaultMainChar;
  const sideCharacter = lockedCharacters[1];

  useEffect(() => {
    let active = true;
    if (!scene) {
      setCompositeUrl('');
      return;
    }
    renderSceneFrameDataUrl({
      scene,
      aspectRatio: project.settings.aspectRatio,
      resolution: '720p',
      mainCharacter,
      sideCharacter,
      lessonTitle: project.title,
    }).then((url) => {
      if (active) setCompositeUrl(url);
    });
    return () => {
      active = false;
    };
  }, [scene, project.settings.aspectRatio, project.title, mainCharacter, sideCharacter]);

  const updateSceneAt = (idx: number, patch: Partial<SceneItem>) => {
    const next = project.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChangeProject({ ...project, scenes: next });
  };

  const updateScene = (patch: Partial<SceneItem>) => {
    if (!scene) return;
    updateSceneAt(safeIdx, patch);
  };

  const toggleSceneCharacter = (charId: string) => {
    if (!scene) return;
    const exists = sceneCharacterIds.includes(charId);
    const nextIds = exists
      ? sceneCharacterIds.filter((id) => id !== charId)
      : [...sceneCharacterIds, charId].slice(0, 2);
    updateScene({ characterIds: nextIds });
  };

  const buildCharacterPayload = (chars: AICharacter[]) =>
    chars.map((c) => ({
      id: c.id,
      name: c.name,
      roleType: c.roleType,
      appearance: c.appearance,
      faceDetails: c.faceDetails,
      hairStyle: c.hairStyle,
      outfit: c.outfit,
      signatureColor: c.signatureColor,
      expressionStyle: c.expressionStyle,
      consistencyPrompt: c.consistencyPrompt || buildCharacterConsistencyPrompt(c),
      styleTag: c.styleTag,
      avatarUrl: c.avatarUrl,
      referenceSheetUrl: c.referenceSheetUrl,
    }));

  const handleGenerateImage = async (isRegenerate = false) => {
    if (!scene) return;
    setGeneratingImg(true);
    setStatusMsg('');
    setStatusKind('info');
    try {
      const nextSeed = isRegenerate
        ? Math.floor(100000 + Math.random() * 899999)
        : scene.imageSeed || Math.floor(100000 + Math.random() * 899999);

      const res = await generateSceneImageApi({
        mode: 'scene',
        prompt: scene.imagePrompt || scene.visualDescription,
        aspectRatio: project.settings.aspectRatio,
        characters: buildCharacterPayload(lockedCharacters),
        environment: scene.environment,
        lighting: scene.lighting,
        cameraAngle: scene.cameraAngle,
        composition: scene.composition,
        visualStyle: VISUAL_STYLE_META[scene.visualStyle]?.label,
        negativePrompt: scene.negativePrompt,
        variationNote: isRegenerate ? variationNote.trim() || 'Fresh framing & pose while keeping exact character identity' : undefined,
        seed: nextSeed,
      });

      if (res.available && res.imageUrl) {
        updateScene({
          imageUrl: res.imageUrl,
          imageSource: 'ai_generated',
          imageModel: res.modelUsed || 'gemini-3.1-flash-lite-image',
          imageSeed: res.seed || nextSeed,
          imagePromptUsed: res.promptUsed,
          characterIds: sceneCharacterIds,
        });
        setStatusKind('info');
        setStatusMsg(
          `${isRegenerate ? 'Đã tạo lại' : 'Đã tạo'} ảnh AI cho Cảnh ${safeIdx + 1} (${res.modelUsed}, Seed ${res.seed}, khóa ${sceneCharacterIds.length} nhân vật). Công thức toán được render riêng bằng SVG/KaTeX.`,
        );
      } else {
        setStatusKind('error');
        setStatusMsg(
          res.message ||
            'API tạo ảnh AI chưa thể tạo mới trên khóa hiện tại. Bạn có thể tải ảnh minh họa riêng hoặc giữ nền Studio kết hợp đồ họa Toán SVG/KaTeX.',
        );
      }
    } catch (err) {
      setStatusKind('error');
      setStatusMsg(err instanceof Error ? err.message : 'Lỗi tạo ảnh AI.');
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleBatchGenerateImages = async () => {
    if (project.scenes.length === 0) return;
    setBatchGenerating(true);
    setStatusMsg('');
    setStatusKind('info');

    let updatedScenes = [...project.scenes];
    let createdCount = 0;

    try {
      for (let i = 0; i < updatedScenes.length; i++) {
        const sc = updatedScenes[i];
        setBatchProgress(`Đang tạo ảnh AI cho Cảnh ${i + 1}/${updatedScenes.length}...`);

        const ids =
          sc.characterIds && sc.characterIds.length > 0
            ? sc.characterIds
            : [defaultMainChar?.id, defaultSideChar?.id].filter((id): id is string => Boolean(id));
        const charsForScene = ids
          .map((id) => characters.find((c) => c.id === id))
          .filter((c): c is AICharacter => Boolean(c));

        const res = await generateSceneImageApi({
          mode: 'scene',
          prompt: sc.imagePrompt || sc.visualDescription,
          aspectRatio: project.settings.aspectRatio,
          characters: buildCharacterPayload(charsForScene),
          environment: sc.environment,
          lighting: sc.lighting,
          cameraAngle: sc.cameraAngle,
          composition: sc.composition,
          visualStyle: VISUAL_STYLE_META[sc.visualStyle]?.label,
          negativePrompt: sc.negativePrompt,
          seed: sc.imageSeed || Math.floor(100000 + Math.random() * 899999),
        });

        if (res.available && res.imageUrl) {
          createdCount++;
          updatedScenes = updatedScenes.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  imageUrl: res.imageUrl,
                  imageSource: 'ai_generated',
                  imageModel: res.modelUsed,
                  imageSeed: res.seed,
                  imagePromptUsed: res.promptUsed,
                  characterIds: ids,
                }
              : item,
          );
          onChangeProject({ ...project, scenes: updatedScenes });
        } else {
          // Stop batch early if quota/paid key error occurs so user isn't stuck waiting
          setStatusKind('error');
          setStatusMsg(
            `Đã tạo ${createdCount}/${updatedScenes.length} ảnh. Dừng tại Cảnh ${i + 1}: ${res.message || 'Cần Paid API key để tạo ảnh hàng loạt.'}`,
          );
          return;
        }
      }
      setStatusKind('info');
      setStatusMsg(`Hoàn tất tạo ảnh riêng nhất quán cho toàn bộ ${createdCount} cảnh!`);
    } finally {
      setBatchGenerating(false);
      setBatchProgress('');
    }
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setStatusMsg('');
    setStatusKind('info');
    try {
      const res = await uploadImageFileApi(file);
      updateScene({
        imageUrl: res.imageUrl,
        imageSource: 'uploaded',
      });
      setStatusMsg(`Đã tải ảnh nền riêng "${file.name}" cho Cảnh ${safeIdx + 1}.`);
    } catch (err) {
      setStatusKind('error');
      setStatusMsg(err instanceof Error ? err.message : 'Không thể tải ảnh.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const applyJobResultToScene = (
    targetIdx: number,
    job: Awaited<ReturnType<typeof waitForVideoJob>>,
  ) => {
    const res = job.result;
    const finalStatus =
      job.status === 'COMPLETED'
        ? 'COMPLETED'
        : job.status === 'FAILED'
          ? 'FAILED'
          : 'FALLBACK_ANIMATED';

    updateSceneAt(targetIdx, {
      veoVideoUrl: res?.videoUrl,
      videoModel: res?.model || job.model || 'gemini-omni-1.2-flash',
      videoJobId: job.id,
      videoFallbackReason: job.fallbackReason || res?.fallbackReason,
      videoMessage: res?.message || job.message,
      videoStatus: finalStatus,
    });
    setStatusKind(job.status === 'COMPLETED' ? 'info' : 'error');
    setStatusMsg(res?.message || job.message);
  };

  const handleGenerateVideoClip = async () => {
    if (!scene) return;
    const targetIdx = safeIdx;
    setGeneratingClip(true);
    setStatusMsg('');
    setStatusKind('info');
    setVideoJobStage('Đang khởi tạo tác vụ bất đồng bộ...');

    const referenceImageUrl =
      scene.imageUrl || mainCharacter?.referenceSheetUrl || mainCharacter?.avatarUrl;

    try {
      updateSceneAt(targetIdx, { videoStatus: 'QUEUED' });
      const initialJob = await startSceneVideoJobApi({
        sceneId: scene.id,
        motionPrompt: scene.motionPrompt || scene.visualDescription,
        cameraMovement: scene.cameraMovement || 'Smooth slow dolly in',
        aspectRatio: project.settings.aspectRatio,
        durationSec: scene.durationSec,
        referenceImageUrl,
        maxRetries: 2,
      });

      const finalJob = await waitForVideoJob(initialJob, (live) => {
        setVideoJobStage(
          `${live.stageLabel} (Lần ${Math.max(1, live.attempt)}/${live.maxAttempts})`,
        );
        if (live.status === 'RETRYING') {
          updateSceneAt(targetIdx, { videoStatus: 'RETRYING', videoJobId: live.id });
        } else if (live.status === 'PROCESSING') {
          updateSceneAt(targetIdx, { videoStatus: 'GENERATING', videoJobId: live.id });
        }
      });

      applyJobResultToScene(targetIdx, finalJob);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tạo clip AI.';
      updateSceneAt(targetIdx, { videoStatus: 'FALLBACK_ANIMATED', videoMessage: msg });
      setStatusKind('error');
      setStatusMsg(
        `${msg} Hệ thống giữ nguyên chế độ Animated Video (Ken Burns + Đồ họa Toán SVG + âm thanh).`,
      );
    } finally {
      setGeneratingClip(false);
      setVideoJobStage('');
    }
  };

  const handleRetryVideoClip = async () => {
    if (!scene?.videoJobId) {
      await handleGenerateVideoClip();
      return;
    }
    const targetIdx = safeIdx;
    setGeneratingClip(true);
    setStatusMsg('');
    setStatusKind('info');
    setVideoJobStage('Đang thử lại tác vụ video...');
    try {
      updateSceneAt(targetIdx, { videoStatus: 'QUEUED' });
      const restarted = await retryVideoJobApi(scene.videoJobId);
      const finalJob = await waitForVideoJob(restarted, (live) => {
        setVideoJobStage(
          `${live.stageLabel} (Lần ${Math.max(1, live.attempt)}/${live.maxAttempts})`,
        );
      });
      applyJobResultToScene(targetIdx, finalJob);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thử lại không thành công.';
      setStatusKind('error');
      setStatusMsg(msg);
    } finally {
      setGeneratingClip(false);
      setVideoJobStage('');
    }
  };

  if (project.scenes.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <Film className="w-8 h-8 text-blue-600 mx-auto" />
        <h2 className="text-base font-semibold text-slate-900">Scene Studio chưa có phân cảnh</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Hãy vào Create New Video để AI Director phân tích bài học và chia 8–12 cảnh trước khi tạo ảnh từng cảnh.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
        >
          Mở Create New Video
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Scene Studio · Image Generation Engine & Đồ họa Toán SVG/KaTeX
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tạo ảnh riêng từng cảnh giữ ngoại hình nhân vật nhất quán theo Character ID; công thức toán học luôn render bằng SVG / KaTeX ở lớp đồ họa riêng.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBatchGenerateImages}
            disabled={batchGenerating || generatingImg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {batchGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {batchGenerating ? batchProgress || 'Đang tạo hàng loạt...' : 'Tạo ảnh AI toàn bộ cảnh'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('voice')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            Sang Voice Studio <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scene Selector Strip */}
      <div className="flex flex-wrap gap-2">
        {project.scenes.map((sc, idx) => (
          <button
            key={sc.id}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              idx === safeIdx
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Cảnh {idx + 1} · {sc.stage}
            {sc.imageSource === 'ai_generated'
              ? ' (AI)'
              : sc.imageSource === 'uploaded'
                ? ' (Ảnh)'
                : ''}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            statusKind === 'error'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-indigo-50 border-indigo-200 text-indigo-900'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {scene && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Rendered Composite Preview + Math Visualizer */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Cảnh {safeIdx + 1}: {scene.title}
                  </div>
                  <div className="text-[11px] font-mono-math tabular-nums text-slate-500">
                    {project.settings.aspectRatio} · {scene.durationSec}s ·{' '}
                    {scene.imageSource === 'ai_generated'
                      ? `Ảnh AI (${scene.imageModel || 'Gemini'}, Seed ${scene.imageSeed || '-'})`
                      : scene.imageSource === 'uploaded'
                        ? 'Ảnh tải lên'
                        : 'Nền Studio + Đồ họa Toán SVG'}
                  </div>
                </div>

                {/* Toggle Composite vs Clean AI Image */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('composite')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                      previewMode === 'composite'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Khung hình hoàn chỉnh (SVG)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('raw_ai')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                      previewMode === 'raw_ai'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Ảnh cảnh gốc (không chữ)
                  </button>
                </div>
              </div>

              <div className="bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center border border-slate-800 relative">
                {previewMode === 'raw_ai' ? (
                  scene.imageUrl ? (
                    <img
                      src={scene.imageUrl}
                      alt={`Ảnh gốc cảnh ${safeIdx + 1}`}
                      referrerPolicy="no-referrer"
                      className={
                        project.settings.aspectRatio === '9:16'
                          ? 'max-h-[420px] w-auto object-contain'
                          : 'w-full h-auto object-contain'
                      }
                    />
                  ) : (
                    <div className="py-20 px-6 text-center text-xs text-slate-400 space-y-2">
                      <div>Cảnh này chưa có ảnh AI riêng (đang sử dụng nền lớp học mặc định).</div>
                      <div>Nhấn "Tạo ảnh AI cho cảnh" bên dưới để tạo ảnh bối cảnh không chứa công thức.</div>
                    </div>
                  )
                ) : scene.veoVideoUrl ? (
                  <video
                    src={scene.veoVideoUrl}
                    controls
                    className={
                      project.settings.aspectRatio === '9:16'
                        ? 'max-h-[420px] aspect-[9/16]'
                        : 'w-full aspect-video'
                    }
                  />
                ) : compositeUrl ? (
                  <img
                    src={compositeUrl}
                    alt={scene.title}
                    className={
                      project.settings.aspectRatio === '9:16'
                        ? 'max-h-[420px] w-auto object-contain'
                        : 'w-full h-auto object-contain'
                    }
                  />
                ) : (
                  <div className="py-16 text-xs text-slate-400">Đang dựng khung hình SVG/Canvas...</div>
                )}
              </div>

              {/* Separate Vector Math Strip confirming pure KaTeX/SVG overlay */}
              {scene.mathFormula && (
                <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500">
                    Công thức render bằng <strong>SVG / KaTeX</strong> (tách rời khỏi ảnh AI):
                  </div>
                  <div className="flex items-center gap-4 overflow-x-auto">
                    <MathFormula latex={scene.mathFormula} engine="svg" svgColor="#1d4ed8" svgHeightPx={28} />
                  </div>
                </div>
              )}

              {/* Locked Characters Bar for Consistency */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-blue-600" />
                    Khóa Character ID giữ ngoại hình nhất quán (tối đa 2)
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('character')}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-700"
                  >
                    Mở Character Studio
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {characters.map((ch) => {
                    const active = sceneCharacterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleSceneCharacter(ch.id)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                          active
                            ? 'bg-blue-50 border-blue-400 text-blue-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <img
                          src={
                            ch.referenceSheetUrl ||
                            ch.avatarUrl ||
                            '/src/assets/images/char_thay_minh_1797425902154.jpg'
                          }
                          alt={ch.name}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded object-cover"
                        />
                        <span>{ch.name}</span>
                        <span className="font-mono-math text-[10px] text-slate-400">{ch.id}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Scene Generation & Regeneration Controls */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerateImage(Boolean(scene.imageUrl))}
                    disabled={generatingImg || batchGenerating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {generatingImg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : scene.imageUrl ? (
                      <RefreshCw className="w-3.5 h-3.5" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5" />
                    )}
                    {scene.imageUrl ? 'Tạo lại ảnh cảnh này' : 'Tạo ảnh AI cho cảnh'}
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
                    {uploadingImg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Tải ảnh nền riêng
                    <input type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
                  </label>

                  {scene.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateScene({
                          imageUrl: undefined,
                          imageSource: 'studio_backdrop',
                          imageModel: undefined,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Dùng nền mặc định
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleGenerateVideoClip}
                    disabled={generatingClip}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {generatingClip ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Video className="w-3.5 h-3.5" />
                    )}
                    {generatingClip
                      ? videoJobStage || 'Đang xử lý Video AI...'
                      : 'Tạo Video AI từ ảnh tham chiếu'}
                  </button>

                  {scene.videoJobId && !generatingClip && (
                    <button
                      type="button"
                      onClick={handleRetryVideoClip}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Thử lại Video AI
                    </button>
                  )}
                </div>

                {scene.videoStatus && scene.videoStatus !== 'IDLE' && (
                  <div
                    className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                      scene.videoStatus === 'COMPLETED'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : scene.videoStatus === 'FAILED'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : scene.videoStatus === 'FALLBACK_ANIMATED'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-blue-50 border-blue-200 text-blue-900'
                    }`}
                  >
                    <span>
                      <strong>Video Engine ({scene.videoModel || 'Animated Video'}):</strong>{' '}
                      {scene.videoMessage ||
                        (scene.videoStatus === 'FALLBACK_ANIMATED'
                          ? 'Đã chuyển sang Animated Video (Ken Burns + Đồ họa Toán SVG + âm thanh).'
                          : videoJobStage || scene.videoStatus)}
                    </span>
                    <span className="font-mono-math">{scene.videoStatus}</span>
                  </div>
                )}

                {scene.imageUrl && (
                  <input
                    type="text"
                    value={variationNote}
                    onChange={(e) => setVariationNote(e.target.value)}
                    placeholder="Ghi chú biến thể khi tạo lại ảnh (vd: góc máy cận mặt hơn, ánh sáng ấm hơn...)"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                )}
              </div>
            </div>

            {/* Interactive Math Graphics Preview */}
            <MathVisualizer
              visualType={scene.mathVisualType}
              formula={scene.mathFormula}
              onScreenText={scene.onScreenText}
            />
          </div>

          {/* Right: Scene Parameters & Prompts */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-violet-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Thông số đạo diễn & Prompt tách công thức
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phong cách hình ảnh (A–F)
                </label>
                <select
                  value={scene.visualStyle}
                  onChange={(e) => updateScene({ visualStyle: e.target.value as VisualStyleCode })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {Object.entries(VISUAL_STYLE_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hiệu ứng Ken Burns FFmpeg
                </label>
                <select
                  value={scene.motionEffect || 'zoom_in'}
                  onChange={(e) =>
                    updateScene({
                      motionEffect: e.target.value as SceneItem['motionEffect'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="zoom_in">Zoom In (Thu phóng cận)</option>
                  <option value="zoom_out">Zoom Out (Mở rộng khung)</option>
                  <option value="pan_right">Pan Right (Lia sang phải)</option>
                  <option value="pan_left">Pan Left (Lia sang trái)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mô hình Toán học SVG
                </label>
                <select
                  value={scene.mathVisualType}
                  onChange={(e) =>
                    updateScene({ mathVisualType: e.target.value as MathVisualType })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="square_root">Căn bậc hai & Hình vuông</option>
                  <option value="function_graph">Hàm số & Hệ trục tọa độ</option>
                  <option value="circle_geometry">Đường tròn & Dây cung</option>
                  <option value="trig_right_triangle">Tỉ số lượng giác</option>
                  <option value="cube_root">Căn bậc ba & Lập phương</option>
                  <option value="space_3d">Hình học không gian 3D</option>
                  <option value="formula_steps">Các bước công thức</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Thời lượng cảnh (giây)
                </label>
                <input
                  type="number"
                  min={3}
                  max={45}
                  value={scene.durationSec}
                  onChange={(e) => updateScene({ durationSec: Number(e.target.value) || 6 })}
                  className="w-full px-2.5 py-2 text-xs font-mono-math tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Công thức LaTeX (Render riêng bằng SVG/KaTeX, không gửi vào AI Image)
              </label>
              <input
                type="text"
                value={scene.mathFormula}
                onChange={(e) => updateScene({ mathFormula: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono-math border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Chữ nhấn mạnh trên bảng (On-screen Text)
              </label>
              <input
                type="text"
                value={scene.onScreenText}
                onChange={(e) => updateScene({ onScreenText: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bối cảnh</label>
                <input
                  type="text"
                  value={scene.environment || ''}
                  onChange={(e) => updateScene({ environment: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ánh sáng</label>
                <input
                  type="text"
                  value={scene.lighting || ''}
                  onChange={(e) => updateScene({ lighting: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Góc máy</label>
                <input
                  type="text"
                  value={scene.cameraAngle || ''}
                  onChange={(e) => updateScene({ cameraAngle: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bố cục</label>
                <input
                  type="text"
                  value={scene.composition || ''}
                  onChange={(e) => updateScene({ composition: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Image Prompt (tự động loại bỏ công thức khi gửi Engine)
              </label>
              <textarea
                rows={2}
                value={scene.imagePrompt}
                onChange={(e) => updateScene({ imagePrompt: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Negative Prompt
              </label>
              <input
                type="text"
                value={scene.negativePrompt || ''}
                onChange={(e) => updateScene({ negativePrompt: e.target.value })}
                placeholder="text, math formulas, distorted hands, watermark..."
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motion Prompt ({scene.cameraMovement || 'Smooth camera'})
              </label>
              <textarea
                rows={2}
                value={scene.motionPrompt}
                onChange={(e) => updateScene({ motionPrompt: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            {scene.imagePromptUsed && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
                <div className="font-semibold text-slate-800">Prompt thực tế đã gửi Image Engine:</div>
                <div className="font-mono-math break-words line-clamp-4">{scene.imagePromptUsed}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
