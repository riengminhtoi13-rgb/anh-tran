import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  Music,
  Play,
  RefreshCw,
  Users,
  Volume2,
} from 'lucide-react';
import {
  VOICE_STYLES,
  type AICharacter,
  type LanguageMode,
  type SceneItem,
  type VideoProject,
  type WorkspacePage,
} from '../types/studio';
import { generateSceneTtsApi } from '../services/studioApi';

interface VoiceStudioPageProps {
  project: VideoProject;
  characters: AICharacter[];
  onChangeProject: (p: VideoProject) => void;
  onSaveProject: (p?: VideoProject) => Promise<void>;
  onNavigate: (page: WorkspacePage) => void;
}

const EMOTION_OPTIONS: Array<{ id: NonNullable<SceneItem['emotion']>; label: string }> = [
  { id: 'enthusiastic', label: 'Hào hứng, năng lượng' },
  { id: 'warm', label: 'Ấm áp, gần gũi' },
  { id: 'curious', label: 'Tò mò, đặt câu hỏi' },
  { id: 'calm', label: 'Chậm rãi, giải thích' },
  { id: 'dramatic', label: 'Nhấn mạnh, kịch tính' },
];

function previewMathForSpeech(text: string, lang: 'vi' | 'en'): string {
  if (!text) return '';
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, lang === 'vi' ? '$1 phần $2' : '$1 over $2')
    .replace(/\\sqrt\[3\]\{([^}]+)\}/g, lang === 'vi' ? 'căn bậc ba của $1' : 'cube root of $1')
    .replace(/\\sqrt\{([^}]+)\}/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/√\(([^)]+)\)/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/√([a-zA-Z0-9]+)/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/\^2|²/g, lang === 'vi' ? ' bình phương' : ' squared')
    .replace(/\^3|³/g, lang === 'vi' ? ' lập phương' : ' cubed')
    .replace(/\\ge|≥/g, lang === 'vi' ? ' lớn hơn hoặc bằng ' : ' greater than or equal to ')
    .replace(/\\le|≤/g, lang === 'vi' ? ' nhỏ hơn hoặc bằng ' : ' less than or equal to ')
    .replace(/\\neq|≠/g, lang === 'vi' ? ' khác ' : ' not equal to ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function VoiceStudioPage({
  project,
  characters,
  onChangeProject,
  onSaveProject,
  onNavigate,
}: VoiceStudioPageProps) {
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState('');
  const [spokenPreviewMap, setSpokenPreviewMap] = useState<Record<string, string>>({});
  const [sceneErrorMap, setSceneErrorMap] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const mainCharacter =
    characters.find((c) => c.id === project.settings.mainCharacterId) || characters[0];
  const sideCharacter = characters.find((c) => c.id === project.settings.sideCharacterId);

  const updateScene = (idx: number, patch: Partial<SceneItem>) => {
    const next = project.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChangeProject({ ...project, scenes: next });
  };

  const resolveSpeakerCharacter = (scene: SceneItem): AICharacter | undefined => {
    if (scene.voiceSpeakerId) {
      const byId = characters.find((c) => c.id === scene.voiceSpeakerId);
      if (byId) return byId;
    }
    const sp = (scene.voiceSpeaker || '').toLowerCase();
    const byName = characters.find(
      (c) => sp && (sp === c.name.toLowerCase() || sp.includes(c.name.toLowerCase())),
    );
    if (byName) return byName;
    if (sideCharacter && sp.includes(sideCharacter.name.toLowerCase())) {
      return sideCharacter;
    }
    return mainCharacter;
  };

  const resolveSpeakerVoice = (scene: SceneItem) => {
    return resolveSpeakerCharacter(scene)?.voicePreset || 'Kore';
  };

  const buildTtsPayloadForScene = (scene: SceneItem) => {
    const speakerChar = resolveSpeakerCharacter(scene);
    const partnerChar =
      sideCharacter && sideCharacter.id !== speakerChar?.id
        ? sideCharacter
        : characters.find((c) => c.id !== speakerChar?.id);

    const wantsMulti =
      Boolean(scene.multiSpeakerEnabled) ||
      (project.settings.voiceStyle === 'Hội thoại nhiều nhân vật' &&
        Boolean(partnerChar) &&
        scene.dialogue.includes(':'));

    let multiSpeaker:
      | Array<{ speaker: string; text: string; voice: string; style?: string }>
      | undefined;

    if (wantsMulti && partnerChar && speakerChar) {
      const rawLines = scene.dialogue
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (rawLines.length >= 2) {
        multiSpeaker = rawLines.slice(0, 2).map((ln, lIdx) => {
          const matchedChar = characters.find((c) =>
            ln.toLowerCase().startsWith(c.name.toLowerCase() + ':'),
          );
          const fallbackChar = lIdx % 2 === 0 ? speakerChar : partnerChar;
          const activeChar = matchedChar || fallbackChar;
          return {
            speaker: activeChar.name,
            text: ln.replace(/^[^:]{1,28}:\s*/, ''),
            voice: activeChar.voicePreset,
          };
        });
      } else if (scene.dialogue.trim()) {
        // Split single paragraph into 2 natural turns for dual-speaker narration
        const sentences = scene.dialogue
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const mid = Math.max(1, Math.ceil(sentences.length / 2));
        const part1 = sentences.slice(0, mid).join(' ');
        const part2 = sentences.slice(mid).join(' ') || part1;
        multiSpeaker = [
          { speaker: speakerChar.name, text: part1, voice: speakerChar.voicePreset },
          { speaker: partnerChar.name, text: part2, voice: partnerChar.voicePreset },
        ];
      }
    }

    return {
      text: scene.dialogue,
      textEn: scene.dialogueEn,
      languageMode: project.settings.language,
      bilingualOrder: project.settings.bilingualOrder,
      voicePreset: speakerChar?.voicePreset || 'Kore',
      voiceStyleLabel: `${project.settings.voiceStyle}${speakerChar ? ` (${speakerChar.name})` : ''}`,
      emotion: scene.emotion || 'warm',
      speakingRate: scene.speakingRate || 1,
      multiSpeaker,
    };
  };

  const handleGenerateSingle = async (idx: number) => {
    const scene = project.scenes[idx];
    if (!scene) return;
    setGeneratingSceneId(scene.id);
    setErrorMsg('');
    setInfoMsg('');
    setSceneErrorMap((prev) => {
      const next = { ...prev };
      delete next[scene.id];
      return next;
    });

    try {
      const res = await generateSceneTtsApi(buildTtsPayloadForScene(scene));
      setSpokenPreviewMap((prev) => ({ ...prev, [scene.id]: res.spokenText }));
      updateScene(idx, {
        audioUrl: res.audioUrl,
        audioDurationSec: res.durationSec,
        ttsModel: res.modelUsed || 'gemini-3.8-flash-lite-tts',
        durationSec: Math.max(scene.durationSec, Math.ceil(res.durationSec + 0.6)),
      });
      setInfoMsg(
        `Đã tạo giọng đọc Cảnh ${idx + 1} bằng ${res.modelUsed || 'gemini-3.8-flash-lite-tts'} (${res.durationSec}s) và tự động khớp thời lượng cảnh.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tạo giọng đọc AI.';
      setSceneErrorMap((prev) => ({ ...prev, [scene.id]: msg }));
      setErrorMsg(msg);
    } finally {
      setGeneratingSceneId(null);
    }
  };

  const handleGenerateAllMissing = async (forceAll: boolean) => {
    if (project.scenes.length === 0) return;
    setBatchLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    const working = [...project.scenes];
    let generated = 0;

    try {
      for (let i = 0; i < working.length; i++) {
        const sc = working[i];
        if (!forceAll && sc.audioUrl) continue;
        setBatchProgress(`Đang tạo giọng đọc cảnh ${i + 1}/${working.length}...`);
        try {
          const res = await generateSceneTtsApi(buildTtsPayloadForScene(sc));
          generated++;
          setSpokenPreviewMap((prev) => ({ ...prev, [sc.id]: res.spokenText }));
          setSceneErrorMap((prev) => {
            const next = { ...prev };
            delete next[sc.id];
            return next;
          });
          working[i] = {
            ...sc,
            audioUrl: res.audioUrl,
            audioDurationSec: res.durationSec,
            ttsModel: res.modelUsed || 'gemini-3.8-flash-lite-tts',
            durationSec: Math.max(sc.durationSec, Math.ceil(res.durationSec + 0.6)),
          };
          onChangeProject({ ...project, scenes: [...working] });
        } catch (sceneErr) {
          const msg = sceneErr instanceof Error ? sceneErr.message : 'Lỗi tạo giọng đọc AI.';
          setSceneErrorMap((prev) => ({ ...prev, [sc.id]: msg }));
          setErrorMsg(`Cảnh ${i + 1}: ${msg}`);
        }
      }
      const saved = { ...project, scenes: working };
      onChangeProject(saved);
      await onSaveProject(saved);
      if (generated > 0) {
        setInfoMsg(`Đã tạo và đồng bộ âm thanh cho ${generated} cảnh.`);
      }
    } finally {
      setBatchLoading(false);
      setBatchProgress('');
    }
  };

  const handleSyncSceneDuration = (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc || !sc.audioDurationSec) return;
    const synced = Math.max(3, Math.ceil(sc.audioDurationSec + 0.6));
    updateScene(idx, { durationSec: synced });
    setInfoMsg(`Đã đồng bộ thời lượng Cảnh ${idx + 1} thành ${synced}s khớp với WAV ${sc.audioDurationSec}s.`);
  };

  const handleSyncAllAudioDurations = async () => {
    let changed = 0;
    const next = project.scenes.map((sc) => {
      if (!sc.audioDurationSec) return sc;
      const synced = Math.max(3, Math.ceil(sc.audioDurationSec + 0.6));
      if (sc.durationSec !== synced) changed++;
      return { ...sc, durationSec: synced };
    });
    const updated = { ...project, scenes: next };
    onChangeProject(updated);
    await onSaveProject(updated);
    setInfoMsg(
      changed > 0
        ? `Đã đồng bộ thời lượng ${changed} cảnh khớp chính xác với độ dài tệp âm thanh WAV.`
        : 'Tất cả cảnh đã có thời lượng khớp với tệp âm thanh.',
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Voice Studio · Giọng đọc theo nhân vật & Đồng bộ âm thanh
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Gán giọng đọc riêng từng nhân vật hoặc hội thoại 2 nhân vật, chuẩn hóa công thức Toán học và đồng bộ thời lượng khung hình khớp WAV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleGenerateAllMissing(false)}
            disabled={batchLoading || project.scenes.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {batchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
            Tạo các cảnh chưa có giọng
          </button>
          <button
            type="button"
            onClick={() => handleGenerateAllMissing(true)}
            disabled={batchLoading || project.scenes.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tạo lại tất cả
          </button>
          <button
            type="button"
            onClick={handleSyncAllAudioDurations}
            disabled={batchLoading || project.scenes.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5" />
            Đồng bộ tất cả cảnh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('editor')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            Sang Video Editor <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Global Voice & BGM Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Chế độ ngôn ngữ</label>
          <select
            value={project.settings.language}
            onChange={(e) =>
              onChangeProject({
                ...project,
                settings: { ...project.settings, language: e.target.value as LanguageMode },
              })
            }
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">Tiếng Anh</option>
            <option value="bilingual">Song ngữ Việt – Anh</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Thứ tự đọc song ngữ
          </label>
          <select
            value={project.settings.bilingualOrder}
            disabled={project.settings.language !== 'bilingual'}
            onChange={(e) =>
              onChangeProject({
                ...project,
                settings: {
                  ...project.settings,
                  bilingualOrder: e.target.value as 'en_first' | 'vi_first',
                },
              })
            }
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
          >
            <option value="en_first">Tiếng Anh trước → Tiếng Việt sau</option>
            <option value="vi_first">Tiếng Việt trước → Tiếng Anh sau</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Phong cách giọng đọc
          </label>
          <select
            value={project.settings.voiceStyle}
            onChange={(e) =>
              onChangeProject({
                ...project,
                settings: { ...project.settings, voiceStyle: e.target.value },
              })
            }
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            {VOICE_STYLES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            <span className="inline-flex items-center gap-1">
              <Music className="w-3.5 h-3.5 text-violet-600" /> Nhạc nền bài giảng
            </span>
          </label>
          <select
            value={project.settings.includeMusic ? project.editorConfig.musicTheme : 'none'}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'none') {
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, includeMusic: false },
                });
              } else {
                onChangeProject({
                  ...project,
                  settings: { ...project.settings, includeMusic: true },
                  editorConfig: {
                    ...project.editorConfig,
                    musicTheme: val as VideoProject['editorConfig']['musicTheme'],
                  },
                });
              }
            }}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="calm_study">Êm dịu tập trung (Calm Study)</option>
            <option value="bright_discovery">Tươi sáng khám phá (Bright Discovery)</option>
            <option value="minimal_piano">Piano tối giản (Minimal Piano)</option>
            <option value="none">Không dùng nhạc nền</option>
          </select>
        </div>
      </div>

      {batchProgress && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>{batchProgress}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {infoMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Per-scene Voice Tracks */}
      {project.scenes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Volume2 className="w-8 h-8 text-blue-600 mx-auto" />
          <p className="text-sm text-slate-700">Chưa có cảnh nào để tạo giọng đọc.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {project.scenes.map((sc, idx) => {
            const busy = generatingSceneId === sc.id;
            const rate = sc.speakingRate ?? 1.0;
            const speakerChar = resolveSpeakerCharacter(sc);
            const sceneErr = sceneErrorMap[sc.id];
            const audioDur = sc.audioDurationSec || 0;
            const needsSync = audioDur > 0 && audioDur > sc.durationSec;
            const liveMathPreview = previewMathForSpeech(
              project.settings.language === 'en' ? sc.dialogueEn || sc.dialogue : sc.dialogue,
              project.settings.language === 'en' ? 'en' : 'vi',
            );

            return (
              <div key={sc.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Cảnh {idx + 1} · {sc.stage} — {sc.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      Nhân vật đọc: <strong>{speakerChar?.name || sc.voiceSpeaker || 'Thầy Minh'}</strong> · Giọng{' '}
                      <span className="font-mono-math">{resolveSpeakerVoice(sc)}</span> · Thời lượng cảnh{' '}
                      <span className="font-mono-math tabular-nums">{sc.durationSec}s</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {needsSync && (
                      <button
                        type="button"
                        onClick={() => handleSyncSceneDuration(idx)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Khớp {Math.ceil(audioDur + 0.6)}s
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleGenerateSingle(idx)}
                      disabled={busy || batchLoading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : sceneErr ? (
                        <RefreshCw className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {sceneErr
                        ? 'Thử lại TTS'
                        : sc.audioUrl
                          ? 'Tạo lại giọng'
                          : 'Tạo & Nghe thử'}
                    </button>
                  </div>
                </div>

                {/* Character speaker & dialogue assignment */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nhân vật lồng tiếng
                    </label>
                    <select
                      value={speakerChar?.id || ''}
                      onChange={(e) => {
                        const chosen = characters.find((c) => c.id === e.target.value);
                        if (chosen) {
                          updateScene(idx, {
                            voiceSpeakerId: chosen.id,
                            voiceSpeaker: chosen.name,
                          });
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {characters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.name} ({ch.voicePreset})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Cảm xúc giọng đọc
                    </label>
                    <select
                      value={sc.emotion || 'warm'}
                      onChange={(e) =>
                        updateScene(idx, { emotion: e.target.value as SceneItem['emotion'] })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {EMOTION_OPTIONS.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex justify-between text-[11px] font-medium text-slate-700 mb-1">
                      <span>Tốc độ nói</span>
                      <span className="font-mono-math tabular-nums text-blue-700">
                        {rate.toFixed(2)}x
                      </span>
                    </label>
                    <input
                      type="range"
                      min={0.75}
                      max={1.35}
                      step={0.05}
                      value={rate}
                      onChange={(e) => updateScene(idx, { speakingRate: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </div>

                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sc.multiSpeakerEnabled)}
                        onChange={(e) =>
                          updateScene(idx, { multiSpeakerEnabled: e.target.checked })
                        }
                        className="accent-indigo-600"
                      />
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Hội thoại 2 nhân vật</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Lời thoại Tiếng Việt{' '}
                      {sc.multiSpeakerEnabled && (
                        <span className="text-indigo-600 font-normal">
                          (tách dòng &ldquo;Tên: Lời thoại&rdquo; cho 2 nhân vật)
                        </span>
                      )}
                    </label>
                    <textarea
                      rows={2}
                      value={sc.dialogue}
                      onChange={(e) => updateScene(idx, { dialogue: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Lời thoại Tiếng Anh
                    </label>
                    <textarea
                      rows={2}
                      value={sc.dialogueEn}
                      onChange={(e) => updateScene(idx, { dialogueEn: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pt-1">
                  <div className="lg:col-span-6">
                    {sc.audioUrl ? (
                      <div className="space-y-1">
                        <audio controls src={sc.audioUrl} className="w-full h-9" />
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-math tabular-nums">
                          <span className="text-emerald-700">
                            WAV · {sc.audioDurationSec || sc.durationSec}s
                          </span>
                          <span className="text-slate-500">
                            Model: {sc.ttsModel || 'gemini-3.8-flash-lite-tts'}
                          </span>
                          {needsSync ? (
                            <span className="text-amber-700">
                              Âm thanh dài hơn cảnh {(audioDur - sc.durationSec).toFixed(1)}s
                            </span>
                          ) : (
                            <span className="text-blue-700">Khớp đồng bộ A/V</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-amber-700">
                        Chưa có tệp âm thanh cho cảnh này.
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <strong>Phiên âm Toán học chuẩn bị đọc:</strong>{' '}
                    {spokenPreviewMap[sc.id] || liveMathPreview || '—'}
                  </div>
                </div>

                {sceneErr && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                    <span>{sceneErr}</span>
                    <button
                      type="button"
                      onClick={() => handleGenerateSingle(idx)}
                      className="font-semibold text-rose-900 underline shrink-0"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
