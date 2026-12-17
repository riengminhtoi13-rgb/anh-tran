import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Cpu,
  FileText,
  Film,
  Layers,
  Mic,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  HERO_STUDIO_IMAGE,
  LESSON_PRESETS,
  type ProductionMode,
  type SystemCapabilities,
  type VideoProject,
  type WorkspacePage,
} from '../types/studio';
import { StudioLogo, TEACHER_SIGNATURE } from '../components/StudioLogo';

interface DashboardPageProps {
  capabilities: SystemCapabilities | null;
  loadingCaps: boolean;
  onRefreshCaps: () => void;
  projects: VideoProject[];
  charactersCount: number;
  activeProject: VideoProject;
  onChangeProductionMode: (mode: ProductionMode) => void;
  onCreateNew: () => void;
  onStartPreset: (preset: (typeof LESSON_PRESETS)[number]) => void;
  onNavigate: (page: WorkspacePage) => void;
  onOpenProject: (proj: VideoProject) => void;
}

export function DashboardPage({
  capabilities,
  loadingCaps,
  onRefreshCaps,
  projects,
  charactersCount,
  activeProject,
  onChangeProductionMode,
  onCreateNew,
  onStartPreset,
  onNavigate,
  onOpenProject,
}: DashboardPageProps) {
  const completedCount = projects.filter((p) => p.status === 'COMPLETED' && p.videoUrl).length;

  const modes: Array<{
    id: ProductionMode;
    title: string;
    cost: string;
    desc: string;
  }> = [
    {
      id: 'ECONOMY',
      title: 'ECONOMY · Tiết kiệm',
      cost: 'Miễn phí / Tối ưu',
      desc: 'Ưu tiên đồ họa Toán học vector, Motion Graphics, chuyển động camera mượt, giọng đọc TTS và FFmpeg MP4.',
    },
    {
      id: 'BALANCED',
      title: 'BALANCED · Cân bằng',
      cost: 'Chi phí vừa phải',
      desc: 'Kết hợp đồ họa Toán học chuẩn xác với hình ảnh AI ở các cảnh kể chuyện và nhân vật.',
    },
    {
      id: 'PREMIUM',
      title: 'PREMIUM · Điện ảnh AI',
      cost: 'Yêu cầu Paid API',
      desc: 'Ưu tiên video AI chuyển động thực (Omni/Veo) cho cảnh nhân vật kết hợp hậu kỳ FFmpeg.',
    },
  ];

  const studioPipeline: Array<{
    step: string;
    title: string;
    subtitle: string;
    page: WorkspacePage;
    icon: typeof FileText;
  }> = [
    {
      step: '01',
      title: 'Tài liệu bài học',
      subtitle: 'PDF, DOCX, PPTX, ảnh',
      page: 'create',
      icon: Sparkles,
    },
    {
      step: '02',
      title: 'Kịch bản AI Director',
      subtitle: '8–12 cảnh đa phong cách',
      page: 'script',
      icon: FileText,
    },
    {
      step: '03',
      title: 'Nhân vật nhất quán',
      subtitle: 'Reference Sheet & ID',
      page: 'character',
      icon: Users,
    },
    {
      step: '04',
      title: 'Ảnh & Toán SVG',
      subtitle: 'KaTeX / Hình học 3D',
      page: 'scene',
      icon: Clapperboard,
    },
    {
      step: '05',
      title: 'Voice Studio TTS',
      subtitle: 'Giọng đọc Việt / Song ngữ',
      page: 'voice',
      icon: Mic,
    },
    {
      step: '06',
      title: 'Video Editor MP4',
      subtitle: 'H.264/AAC & Kiểm định',
      page: 'editor',
      icon: Film,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Studio Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative overflow-hidden bg-gradient-to-br from-[#0b1528] via-[#112448] to-[#173569] text-white border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148, 163, 184, 0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.25) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-3.5">
              <StudioLogo size="md" rounded="full" className="ring-2 ring-white/25 border-white/60" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-blue-300">
                  AI Math Video Studio Pro · Quy trình sản xuất video giáo dục
                </div>
                <div className="text-sm font-semibold italic text-white">
                  {TEACHER_SIGNATURE}
                </div>
              </div>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight text-balance">
              Studio sản xuất video bài học Toán THCS từ giáo án đến MP4 hoàn chỉnh
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed max-w-2xl">
              Phối hợp AI Director (8–12 phân cảnh đa phong cách), Nhân vật nhất quán, Bộ dựng hình Toán học KaTeX/3D, Studio giọng đọc song ngữ, Trình chỉnh sửa 6 track và Kiểm định chất lượng trước khi xuất MP4.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white rounded-xl hover:bg-blue-50 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 text-blue-700" />
                Create New Video
              </button>
              <button
                type="button"
                onClick={() => onNavigate('editor')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-white/10 border border-white/20 rounded-xl hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4" />
                Mở Video Editor
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-900 border border-slate-200 rounded-2xl overflow-hidden relative min-h-[260px]">
          <img
            src={HERO_STUDIO_IMAGE}
            alt="AI Math Video Studio Pro"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070f1f]/95 via-[#070f1f]/35 to-transparent flex items-end p-6">
            <div className="grid grid-cols-3 gap-4 w-full text-white pt-4 border-t border-white/15">
              <div>
                <div className="text-xs text-slate-300">Dự án</div>
                <div className="text-xl font-bold tabular-nums font-mono-math">
                  {projects.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-300">Video MP4</div>
                <div className="text-xl font-bold tabular-nums font-mono-math text-emerald-300">
                  {completedCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-300">Nhân vật</div>
                <div className="text-xl font-bold tabular-nums font-mono-math">
                  {charactersCount}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 6-Stage Studio Pipeline */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Quy trình sản xuất phim bài giảng 6 bước
          </h2>
          <span className="text-xs text-slate-500">Chọn bước để mở nhanh phân xưởng tương ứng</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {studioPipeline.map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.step}
                type="button"
                onClick={() => onNavigate(stage.page)}
                className="group text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-400 hover:shadow-sm transition-all space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono-math font-semibold text-blue-700">
                    {stage.step}
                  </span>
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-800">
                    {stage.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{stage.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Runtime AI Model Capabilities Inspector */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Kiểm tra khả năng mô hình AI thực tế tại thời điểm chạy
            </h2>
          </div>
          <button
            type="button"
            onClick={onRefreshCaps}
            disabled={loadingCaps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingCaps ? 'animate-spin' : ''}`} />
            Kiểm tra lại
          </button>
        </div>

        {capabilities ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {capabilities.models.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold font-mono-math text-slate-900">
                      {m.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        m.available ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {m.available ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      {m.available ? 'Khả dụng' : 'Dự phòng'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">{m.apiMethod}</div>
                  <div className="text-xs text-slate-600">{m.note}</div>
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-4 pt-1">
              <span>
                FFmpeg Server:{' '}
                <strong className={capabilities.ffmpegAvailable ? 'text-emerald-700' : 'text-rose-700'}>
                  {capabilities.ffmpegAvailable ? 'Sẵn sàng xuất MP4 H.264/AAC' : 'Chưa tìm thấy'}
                </strong>
              </span>
              <span>·</span>
              <span>
                Chế độ dựng đề xuất:{' '}
                <strong className="text-blue-700">
                  {capabilities.recommendedVideoMode === 'veo_ai'
                    ? 'Veo / Omni AI + FFmpeg'
                    : 'Animated Video (Đồ họa động + Camera + TTS + FFmpeg)'}
                </strong>
              </span>
              {typeof capabilities.discoveredModelCount === 'number' && capabilities.discoveredModelCount > 0 && (
                <>
                  <span>·</span>
                  <span>
                    Catalog Google AI:{' '}
                    <strong className="font-mono-math tabular-nums text-slate-800">
                      {capabilities.discoveredModelCount} model hoạt động
                    </strong>
                    {capabilities.deprecatedModelsExcluded ? ' (đã lọc bỏ model ngừng hỗ trợ)' : ''}
                  </span>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500">Đang kiểm tra trạng thái hệ thống...</div>
        )}
      </section>

      {/* Production Mode Selector */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-violet-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Chế độ sản xuất & Tối ưu chi phí (Đang chọn: {activeProject.productionMode})
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {modes.map((mode) => {
            const selected = activeProject.productionMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeProductionMode(mode.id)}
                className={`text-left p-4 rounded-xl border transition-colors space-y-2 ${
                  selected
                    ? 'bg-blue-50/70 border-blue-500'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{mode.title}</span>
                  <span className="text-xs font-medium text-indigo-700">{mode.cost}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{mode.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Start Lesson Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Khởi tạo nhanh bài học Toán THCS (Kết nối tri thức)
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            Xem tất cả dự án
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LESSON_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs text-slate-500">
                  {preset.subject} lớp {preset.grade} · {preset.textbook}
                </div>
                <div className="text-sm font-semibold text-slate-900">{preset.title}</div>
              </div>
              <button
                type="button"
                onClick={() => onStartPreset(preset)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Mở Studio
              </button>
            </div>
          ))}
        </div>
      </section>

      {projects.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Dự án gần đây</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {projects.slice(0, 3).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProject(p)}
                className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-300 space-y-1.5"
              >
                <div className="text-xs text-slate-500">
                  {p.status} · {p.scenes.length} cảnh
                </div>
                <div className="text-sm font-semibold text-slate-900 line-clamp-1">{p.title}</div>
                <div className="inline-flex items-center gap-1 text-xs text-blue-600 font-medium">
                  Tiếp tục sản xuất <ArrowRight className="w-3 h-3" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
