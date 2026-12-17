import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  CheckCircle2,
  Download,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AspectRatio, LanguageMode, SceneItem } from '../types/studio';

interface VideoPreviewPlayerProps {
  videoUrl?: string;
  aspectRatio: AspectRatio;
  scenes: SceneItem[];
  languageMode: LanguageMode;
  introDurationSec?: number;
  subtitlesBurnedIn?: boolean;
  onSeekToScene?: (sceneIndex: number) => void;
  onRegenerateVideo: () => void;
  onSaveToLibrary: () => void;
  rendering: boolean;
  saving: boolean;
}

export function VideoPreviewPlayer({
  videoUrl,
  aspectRatio,
  scenes,
  languageMode,
  introDurationSec = 0,
  subtitlesBurnedIn = false,
  onSeekToScene,
  onRegenerateVideo,
  onSaveToLibrary,
  rendering,
  saving,
}: VideoPreviewPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [canPlay, setCanPlay] = useState(false);
  const [playError, setPlayError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [showOverlaySubtitles, setShowOverlaySubtitles] = useState(!subtitlesBurnedIn);

  useEffect(() => {
    setShowOverlaySubtitles(!subtitlesBurnedIn);
  }, [subtitlesBurnedIn]);

  useEffect(() => {
    setCanPlay(false);
    setPlayError('');
    setPlaying(false);
    setCurrentTime(0);
  }, [videoUrl]);

  const sceneOffsets = useMemo(() => {
    let acc = introDurationSec;
    return scenes.map((s) => {
      const start = acc;
      const dur = Math.max(2.5, Number(s.durationSec) || 6);
      acc += dur;
      return { id: s.id, stage: s.stage, title: s.title, start, end: acc, scene: s };
    });
  }, [scenes, introDurationSec]);

  const activeSceneInfo = useMemo(() => {
    if (currentTime < introDurationSec) return undefined;
    return (
      sceneOffsets.find((o) => currentTime >= o.start && currentTime < o.end) || sceneOffsets[0]
    );
  }, [sceneOffsets, currentTime, introDurationSec]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlayError('Trình duyệt tạm chặn tự phát; hãy nhấn lại nút Phát.'));
    } else {
      vid.pause();
      setPlaying(false);
    }
  };

  const handleSeek = (sec: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = sec;
    setCurrentTime(sec);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div
        ref={containerRef}
        className="relative bg-slate-950 flex flex-col items-center justify-center"
      >
        {videoUrl ? (
          <div
            className={`relative w-full flex items-center justify-center bg-slate-950 ${
              aspectRatio === '9:16' ? 'max-w-[380px] mx-auto aspect-[9/16]' : 'aspect-video'
            }`}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              preload="metadata"
              onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
              onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
              onCanPlay={() => {
                setCanPlay(true);
                setPlayError('');
              }}
              onError={() => {
                setCanPlay(false);
                setPlayError('Không thể giải mã luồng MP4. Hãy thử xuất lại video.');
              }}
              onEnded={() => setPlaying(false)}
              onClick={togglePlay}
              className="w-full h-full object-contain cursor-pointer"
            />
            {showOverlaySubtitles && activeSceneInfo && (
              <div className="pointer-events-none absolute bottom-4 inset-x-4 flex justify-center">
                <div className="bg-slate-950/80 text-white text-xs sm:text-sm px-3.5 py-2 rounded-lg text-center max-w-2xl">
                  <div>{activeSceneInfo.scene.dialogue}</div>
                  {languageMode === 'bilingual' && activeSceneInfo.scene.dialogueEn && (
                    <div className="text-blue-200 text-xs mt-0.5">
                      {activeSceneInfo.scene.dialogueEn}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="py-16 px-6 text-center text-slate-300 space-y-2">
            <p className="text-sm font-medium text-white">Video MP4 chưa được dựng</p>
            <p className="text-xs text-slate-400">
              Nhấn nút Kiểm định & Xuất MP4 để kết xuất MP4 H.264/AAC hoàn chỉnh.
            </p>
          </div>
        )}

        {/* Custom Player Controls */}
        <div className="w-full bg-slate-900 border-t border-slate-800 px-4 py-3 space-y-2.5 text-white">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-math tabular-nums text-slate-300 w-11">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              disabled={!videoUrl}
              className="flex-1 accent-blue-500 cursor-pointer"
              aria-label="Thanh tiến trình video"
            />
            <span className="text-xs font-mono-math tabular-nums text-slate-300 w-11 text-right">
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!videoUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-xs font-medium transition-colors"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Tạm dừng' : 'Phát'}
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-200 transition-colors"
                aria-label="Bật/tắt âm thanh"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(Number(e.target.value));
                }}
                className="w-20 accent-blue-500"
                aria-label="Âm lượng"
              />
              {videoUrl && canPlay && !playError && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-300 ml-2">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Sẵn sàng phát
                </span>
              )}
              {playError && <span className="text-[11px] text-rose-300 ml-2">{playError}</span>}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOverlaySubtitles((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  showOverlaySubtitles
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
                title={
                  subtitlesBurnedIn
                    ? 'Video đã ghi cứng phụ đề FFmpeg; bật nếu muốn xem thêm phụ đề nổi'
                    : 'Bật/tắt phụ đề xem trước'
                }
              >
                <Captions className="w-3.5 h-3.5" />
                {subtitlesBurnedIn ? 'Phụ đề nổi' : 'Phụ đề'}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-200 transition-colors"
                aria-label="Toàn màn hình"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scene Timeline & Export Actions */}
      <div className="p-4 space-y-4">
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">
            Chuyển nhanh theo từng cảnh ({scenes.length} cảnh
            {introDurationSec > 0 ? ` · Intro ${introDurationSec}s` : ''})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sceneOffsets.map((item, idx) => {
              const isCurrent =
                activeSceneInfo?.id === item.id && (playing || currentTime >= introDurationSec);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleSeek(item.start);
                    onSeekToScene?.(idx);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}. {item.stage}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onRegenerateVideo}
            disabled={rendering}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${rendering ? 'animate-spin' : ''}`} />
            {rendering ? 'Đang kết xuất lại...' : 'Xuất lại toàn bộ video'}
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onSaveToLibrary}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Lưu vào thư viện'}
            </button>
            {videoUrl && (
              <a
                href={`${videoUrl}?download=1`}
                download="ai-math-video-lesson.mp4"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Tải xuống MP4
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
