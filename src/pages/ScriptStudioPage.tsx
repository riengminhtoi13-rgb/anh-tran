import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_CLASSROOM_BACKDROP,
  VISUAL_STYLE_META,
  type AICharacter,
  type MathVisualType,
  type SceneItem,
  type ScriptStage,
  type VideoProject,
  type VisualStyleCode,
  type WorkspacePage,
} from '../types/studio';
import { generateStoryboardApi, rewriteSingleSceneApi } from '../services/studioApi';
import { MathFormula } from '../components/MathFormula';

interface ScriptStudioPageProps {
  project: VideoProject;
  characters: AICharacter[];
  initialSceneIndex?: number;
  onChangeProject: (p: VideoProject) => void;
  onSaveProject: (p?: VideoProject) => Promise<void>;
  savingProject: boolean;
  onNavigate: (page: WorkspacePage) => void;
}

const STAGES: ScriptStage[] = [
  'HOOK',
  'STORY',
  'DISCOVERY',
  'EXPLANATION',
  'EXAMPLE',
  'CHALLENGE',
  'RECAP',
];

export function ScriptStudioPage({
  project,
  characters,
  initialSceneIndex = 0,
  onChangeProject,
  onSaveProject,
  savingProject,
  onNavigate,
}: ScriptStudioPageProps) {
  const [selectedIdx, setSelectedIdx] = useState(initialSceneIndex);
  const [loading, setLoading] = useState(false);
  const [rewritingIdx, setRewritingIdx] = useState<number | null>(null);
  const [rewriteInstruction, setRewriteInstruction] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    setSelectedIdx(initialSceneIndex);
  }, [initialSceneIndex]);

  const safeIdx = Math.min(selectedIdx, Math.max(0, project.scenes.length - 1));
  const activeScene = project.scenes[safeIdx];
  const totalDuration = project.scenes.reduce((acc, s) => acc + (Number(s.durationSec) || 6), 0);

  const mainCharacter =
    characters.find((c) => c.id === project.settings.mainCharacterId) || characters[0];
  const sideCharacter = characters.find((c) => c.id === project.settings.sideCharacterId);

  const updateScenes = (nextScenes: SceneItem[], historyNote?: string) => {
    onChangeProject({
      ...project,
      status: project.status === 'DRAFT' ? 'SCRIPTED' : project.status,
      scenes: nextScenes,
      editHistory: historyNote
        ? [...(project.editHistory || []), { at: Date.now(), action: historyNote }].slice(-30)
        : project.editHistory,
    });
  };

  const updateScene = (idx: number, patch: Partial<SceneItem>) => {
    const next = project.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    updateScenes(next);
  };

  const handleMoveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= project.scenes.length) return;
    const next = [...project.scenes];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateScenes(next, `Đổi vị trí cảnh ${idx + 1} sang ${target + 1}`);
    setSelectedIdx(target);
  };

  const handleDuplicateScene = (idx: number) => {
    if (project.scenes.length >= 12) {
      setErr('Tối đa 12 cảnh cho mỗi video bài học 1–3 phút.');
      return;
    }
    const src = project.scenes[idx];
    const copy: SceneItem = {
      ...src,
      id: `scene_${Date.now()}`,
      title: `${src.title} (Bản sao)`,
      audioUrl: undefined,
      veoVideoUrl: undefined,
    };
    const next = [...project.scenes];
    next.splice(idx + 1, 0, copy);
    updateScenes(next, `Nhân bản cảnh ${idx + 1}`);
    setSelectedIdx(idx + 1);
    setInfo('Đã nhân bản cảnh để giáo viên tùy chỉnh thêm.');
  };

  const handleAddScene = () => {
    if (project.scenes.length >= 12) {
      setErr('Tối đa 12 cảnh cho mỗi video bài học 1–3 phút.');
      return;
    }
    const newScene: SceneItem = {
      id: `scene_${Date.now()}`,
      stage: 'EXPLANATION',
      visualStyle: 'STYLE_E_AI_TEACHER',
      title: `Cảnh mới ${project.scenes.length + 1}`,
      durationSec: 8,
      visualDescription: `${mainCharacter?.name || 'Thầy Minh'} giảng giải kiến thức trên bảng lớp học.`,
      characters: [mainCharacter?.name || 'Thầy Minh'],
      action: 'Chỉ tay vào công thức trọng tâm và đặt câu hỏi gợi mở.',
      dialogue: 'Các em cùng chú ý chi tiết quan trọng tiếp theo của bài học nhé.',
      dialogueEn: 'Let us pay attention to the next important detail of this lesson.',
      voiceSpeaker: mainCharacter?.name || 'Thầy Minh',
      emotion: 'warm',
      onScreenText: 'Kiến thức trọng tâm',
      mathFormula: project.analysis?.formulas?.[0]?.latex || '',
      mathVisualType: project.analysis?.recommendedMathVisual || 'formula_steps',
      soundEffect: 'soft chime',
      imagePrompt: `Vietnamese math classroom, ${mainCharacter?.name || 'teacher'} pointing at clean board, educational 3D style`,
      environment: 'Modern Vietnamese middle school classroom',
      lighting: 'Soft bright classroom daylight',
      cameraAngle: 'Medium eye-level shot',
      composition: 'Balanced rule of thirds',
      negativePrompt: 'no distorted faces, no garbled text, no wrong math formulas, no watermark',
      motionPrompt: 'Gentle slow push-in toward the math board',
      cameraMovement: 'Slow dolly in',
      imageUrl: DEFAULT_CLASSROOM_BACKDROP,
      motionEffect: 'zoom_in',
    };
    const next = [...project.scenes, newScene];
    updateScenes(next, `Thêm cảnh mới thứ ${next.length}`);
    setSelectedIdx(next.length - 1);
  };

  const handleDeleteScene = (idx: number) => {
    if (project.scenes.length <= 1) {
      setErr('Cần giữ ít nhất 1 cảnh trong kịch bản.');
      return;
    }
    const next = project.scenes.filter((_, i) => i !== idx);
    updateScenes(next, `Xóa cảnh ${idx + 1}`);
    setSelectedIdx(Math.max(0, Math.min(idx, next.length - 1)));
  };

  const handleRegenerateAll = async () => {
    if (!project.analysis) {
      setErr('Vui lòng phân tích bài học trong mục Create New Video trước.');
      return;
    }
    setLoading(true);
    setErr('');
    setInfo('');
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
      const normalized = scenes.map((s, i) => ({
        ...s,
        id: s.id || `scene_${i + 1}`,
        imageUrl: project.scenes[i]?.imageUrl || DEFAULT_CLASSROOM_BACKDROP,
        motionEffect: (['zoom_in', 'pan_right', 'zoom_out', 'pan_left'] as const)[i % 4],
      }));
      updateScenes(normalized, `AI Director viết lại ${normalized.length} cảnh`);
      setSelectedIdx(0);
      setInfo(`Đã tạo mới toàn bộ ${normalized.length} cảnh kịch bản & storyboard.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi tạo kịch bản.');
    } finally {
      setLoading(false);
    }
  };

  const handleRewriteSingleScene = async (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc) return;
    setRewritingIdx(idx);
    setErr('');
    setInfo('');
    try {
      const { scene: rewritten } = await rewriteSingleSceneApi({
        project,
        scene: sc,
        sceneIndex: idx,
        instruction: rewriteInstruction,
        mainCharacterName: mainCharacter?.name,
        sideCharacterName: sideCharacter?.name,
      });
      const merged: SceneItem = {
        ...sc,
        ...rewritten,
        id: sc.id,
        imageUrl: sc.imageUrl || DEFAULT_CLASSROOM_BACKDROP,
        audioUrl: undefined,
        veoVideoUrl: undefined,
      };
      const next = project.scenes.map((s, i) => (i === idx ? merged : s));
      updateScenes(next, `AI viết lại Cảnh ${idx + 1}`);
      setRewriteInstruction('');
      setInfo(`Đã viết lại Cảnh ${idx + 1} bằng Gemini AI.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể viết lại cảnh.');
    } finally {
      setRewritingIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Script Studio · Chỉnh sửa Kịch bản & Storyboard 8–12 cảnh
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Hiện có <strong>{project.scenes.length} cảnh</strong> · Tổng thời lượng{' '}
            <strong>{Math.round(totalDuration)}s</strong> ({Math.floor(totalDuration / 60)}p{' '}
            {Math.round(totalDuration % 60)}s)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSaveProject()}
            disabled={savingProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
          >
            <Save className="w-3.5 h-3.5" />
            {savingProject ? 'Đang lưu...' : 'Lưu kịch bản'}
          </button>
          <button
            type="button"
            onClick={handleRegenerateAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            AI viết lại toàn bộ
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scene')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Sang Scene Studio <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {err && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {err}
        </div>
      )}
      {info && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{info}</span>
        </div>
      )}

      {project.scenes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-blue-600 mx-auto" />
          <p className="text-sm text-slate-700">Chưa có kịch bản phân cảnh.</p>
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
          >
            Vào Create New Video để tải tài liệu & tạo kịch bản
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Storyboard Scene List (Reorder / Add / Select) */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-xs font-semibold text-slate-900">
                Danh sách phân cảnh ({project.scenes.length}/12)
              </span>
              <button
                type="button"
                onClick={handleAddScene}
                disabled={project.scenes.length >= 12}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:opacity-40"
              >
                <Plus className="w-3 h-3" /> Thêm cảnh
              </button>
            </div>

            {project.scenes.length < 8 && (
              <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Khuyến nghị từ 8–12 cảnh cho video 1–3 phút mạch lạc.
              </div>
            )}

            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
              {project.scenes.map((sc, idx) => {
                const selected = idx === safeIdx;
                return (
                  <div
                    key={sc.id}
                    className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-50/80 border-blue-500'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                    onClick={() => setSelectedIdx(idx)}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-blue-700">
                        Cảnh {idx + 1} · {sc.stage}
                      </span>
                      <span className="font-mono-math tabular-nums">{sc.durationSec}s</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 line-clamp-1 mt-0.5">
                      {sc.title}
                    </div>
                    <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                      {sc.dialogue}
                    </div>
                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100">
                      <span className="text-[10px] text-slate-500">
                        {VISUAL_STYLE_META[sc.visualStyle]?.short}
                      </span>
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleMoveScene(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                          aria-label="Di chuyển lên"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveScene(idx, 1)}
                          disabled={idx === project.scenes.length - 1}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                          aria-label="Di chuyển xuống"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateScene(idx)}
                          className="p-1 text-slate-500 hover:text-blue-700"
                          aria-label="Nhân bản cảnh"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteScene(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          aria-label="Xóa cảnh"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Detailed Per-Scene Editor */}
          {activeScene && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-medium text-blue-700">
                    Đang chỉnh sửa Cảnh {safeIdx + 1}/{project.scenes.length}
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{activeScene.title}</h2>
                </div>
                <div className="text-xs font-mono-math tabular-nums text-slate-500">
                  {activeScene.stage} · {activeScene.durationSec}s
                </div>
              </div>

              {/* AI Rewrite Single Scene Bar */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="text-xs font-semibold text-indigo-900">
                  Nhờ Gemini AI viết lại riêng cảnh này (giữ nguyên kiến thức chuẩn)
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={rewriteInstruction}
                    onChange={(e) => setRewriteInstruction(e.target.value)}
                    placeholder="Ví dụ: Đổi ví dụ gần gũi hơn với học sinh lớp 7, lời thoại vui nhộn hơn..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-indigo-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleRewriteSingleScene(safeIdx)}
                    disabled={rewritingIdx === safeIdx}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {rewritingIdx === safeIdx ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI viết lại cảnh {safeIdx + 1}
                  </button>
                </div>
              </div>

              {/* Core Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề cảnh</label>
                  <input
                    type="text"
                    value={activeScene.title}
                    onChange={(e) => updateScene(safeIdx, { title: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Giai đoạn kịch bản</label>
                  <select
                    value={activeScene.stage}
                    onChange={(e) => updateScene(safeIdx, { stage: e.target.value as ScriptStage })}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Thời lượng (giây)</label>
                  <input
                    type="number"
                    min={3}
                    max={45}
                    value={activeScene.durationSec}
                    onChange={(e) =>
                      updateScene(safeIdx, { durationSec: Number(e.target.value) || 6 })
                    }
                    className="w-full px-3 py-1.5 text-sm font-mono-math tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phong cách hình ảnh (A–F)
                  </label>
                  <select
                    value={activeScene.visualStyle}
                    onChange={(e) =>
                      updateScene(safeIdx, { visualStyle: e.target.value as VisualStyleCode })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {Object.entries(VISUAL_STYLE_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Người nói</label>
                  <input
                    type="text"
                    value={activeScene.voiceSpeaker}
                    onChange={(e) => updateScene(safeIdx, { voiceSpeaker: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cảm xúc lời thoại</label>
                  <select
                    value={activeScene.emotion || 'warm'}
                    onChange={(e) =>
                      updateScene(safeIdx, {
                        emotion: e.target.value as SceneItem['emotion'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="enthusiastic">Hào hứng</option>
                    <option value="warm">Ấm áp</option>
                    <option value="curious">Tò mò</option>
                    <option value="calm">Chậm rãi</option>
                    <option value="dramatic">Nhấn mạnh</option>
                  </select>
                </div>
              </div>

              {/* Dialogues */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lời thoại Tiếng Việt
                  </label>
                  <textarea
                    rows={3}
                    value={activeScene.dialogue}
                    onChange={(e) => updateScene(safeIdx, { dialogue: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lời thoại Tiếng Anh (English / Song ngữ)
                  </label>
                  <textarea
                    rows={3}
                    value={activeScene.dialogueEn}
                    onChange={(e) => updateScene(safeIdx, { dialogueEn: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg leading-relaxed"
                  />
                </div>
              </div>

              {/* Math & On-screen */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Chữ hiển thị trên màn hình
                  </label>
                  <input
                    type="text"
                    value={activeScene.onScreenText}
                    onChange={(e) => updateScene(safeIdx, { onScreenText: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Công thức LaTeX
                  </label>
                  <input
                    type="text"
                    value={activeScene.mathFormula}
                    onChange={(e) => updateScene(safeIdx, { mathFormula: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm font-mono-math border border-slate-200 rounded-lg"
                  />
                  {activeScene.mathFormula && (
                    <div className="mt-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs">
                      <MathFormula latex={activeScene.mathFormula} />
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mô hình Toán học trực quan
                  </label>
                  <select
                    value={activeScene.mathVisualType}
                    onChange={(e) =>
                      updateScene(safeIdx, { mathVisualType: e.target.value as MathVisualType })
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="square_root">Căn bậc hai & Hình vuông</option>
                    <option value="function_graph">Hàm số & Hệ trục tọa độ</option>
                    <option value="circle_geometry">Đường tròn & Dây cung</option>
                    <option value="trig_right_triangle">Hệ thức lượng & Lượng giác</option>
                    <option value="cube_root">Căn bậc ba & Khối lập phương</option>
                    <option value="space_3d">Hình học không gian 3D</option>
                    <option value="formula_steps">Các bước biến đổi công thức</option>
                  </select>
                </div>
              </div>

              {/* Action & Visual Direction */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mô tả hình ảnh & Bối cảnh cảnh quay
                  </label>
                  <textarea
                    rows={2}
                    value={activeScene.visualDescription}
                    onChange={(e) => updateScene(safeIdx, { visualDescription: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hành động nhân vật & Hiệu ứng âm thanh ({activeScene.soundEffect})
                  </label>
                  <textarea
                    rows={2}
                    value={activeScene.action}
                    onChange={(e) => updateScene(safeIdx, { action: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Image Prompt ({activeScene.lighting || 'Natural'} · {activeScene.cameraAngle || 'Medium'})
                  </label>
                  <textarea
                    rows={2}
                    value={activeScene.imagePrompt}
                    onChange={(e) => updateScene(safeIdx, { imagePrompt: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Motion Prompt ({activeScene.cameraMovement || 'Smooth pan'})
                  </label>
                  <textarea
                    rows={2}
                    value={activeScene.motionPrompt}
                    onChange={(e) => updateScene(safeIdx, { motionPrompt: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
