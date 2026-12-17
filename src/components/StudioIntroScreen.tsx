import { useEffect } from 'react';
import { ArrowRight, Clapperboard, Layers, Mic } from 'lucide-react';
import { StudioLogo, TEACHER_SIGNATURE } from './StudioLogo';

interface StudioIntroScreenProps {
  onEnter: () => void;
}

const STUDIO_HIGHLIGHTS = [
  {
    index: '01',
    icon: Layers,
    title: 'AI Director & Phân cảnh đa phong cách',
    desc: 'Phân tích giáo án Toán THCS, tạo kịch bản 1–3 phút và 8–12 cảnh phối hợp 3D, Motion Graphics, mô phỏng hình học.',
  },
  {
    index: '02',
    icon: Clapperboard,
    title: 'Nhân vật nhất quán & Công thức KaTeX/SVG',
    desc: 'Quản lý Character Reference Sheet và render công thức, đồ thị sắc nét tuyệt đối bằng đồ họa vector.',
  },
  {
    index: '03',
    icon: Mic,
    title: 'Giọng đọc song ngữ & Xuất MP4 H.264/AAC',
    desc: 'Đồng bộ TTS từng cảnh, nhạc nền, phụ đề, chỉnh sửa trực tiếp và kiểm định chuẩn phát/tải MP4 tự động.',
  },
];

export function StudioIntroScreen({ onEnter }: StudioIntroScreenProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onEnter();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEnter]);

  return (
    <div className="min-h-screen w-full bg-[#091326] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural math grid & gentle depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-blue-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-24 w-[460px] h-[460px] rounded-full bg-emerald-600/10 blur-3xl"
      />

      {/* Top minimal studio bar */}
      <header className="relative z-10 h-14 px-6 sm:px-10 flex items-center justify-between text-xs text-slate-400 max-w-6xl w-full mx-auto">
        <span className="font-medium tracking-wide text-slate-200">
          AI Math Video Studio Pro
        </span>
        <span>Hệ thống sản xuất video giáo dục Toán học</span>
      </header>

      {/* Main Two-Column Split Showcase */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-slate-700/70 bg-[#0e1c36] shadow-2xl items-stretch">
          {/* Left Stage: Logo Emblem & Teacher Signature */}
          <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-6 bg-gradient-to-b from-[#102243] to-[#0b172e] border-b lg:border-b-0 lg:border-r border-slate-700/60 relative">
            <div className="relative p-2.5 rounded-full bg-white/10 ring-1 ring-white/20 shadow-lg">
              <StudioLogo size="hero" rounded="full" className="border-white/70" />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-blue-300 tracking-wide">
                Biên soạn &amp; Hướng dẫn chuyên môn
              </div>
              <div className="text-xl sm:text-2xl font-semibold italic tracking-wide text-white font-display">
                {TEACHER_SIGNATURE}
              </div>
              <svg
                aria-hidden="true"
                viewBox="0 0 220 14"
                className="w-48 h-3.5 mx-auto text-blue-400"
                fill="none"
              >
                <path
                  d="M6 9.5C52 4.5 138 3.2 214 7.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M42 12.2C96 9.6 156 9.2 198 11"
                  stroke="#34d399"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
              </svg>
            </div>
          </div>

          {/* Right Panel: Crisp Editorial Studio Entry */}
          <div className="lg:col-span-7 bg-white text-slate-900 p-8 sm:p-10 flex flex-col justify-between gap-7">
            <div className="space-y-3">
              <div className="text-xs font-semibold tracking-wide text-blue-700">
                Xưởng làm phim bài giảng Toán AI
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 font-display leading-tight text-balance">
                AI Math Video Studio Pro
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                Biến tài liệu giáo án Toán học thành video bài giảng hoàn chỉnh chuẩn MP4 H.264/AAC với quy trình đạo diễn AI, nhân vật nhất quán và hậu kỳ đa lớp.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border-y border-slate-100">
              {STUDIO_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.index} className="py-3.5 flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-blue-700" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900">
                        <span className="font-mono-math text-xs text-blue-700 mr-2">
                          {item.index}.
                        </span>
                        {item.title}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={onEnter}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-white bg-blue-700 rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <span>Vào Studio làm việc</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Nhấn <kbd className="px-1.5 py-0.5 text-[11px] font-mono-math bg-slate-100 border border-slate-200 rounded">Enter</kbd> để bắt đầu nhanh
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 px-6 text-center text-xs text-slate-400">
        <span>AI Math Video Studio Pro</span>
        <span aria-hidden="true" className="mx-2">·</span>
        <span className="font-medium text-slate-200">{TEACHER_SIGNATURE}</span>
      </footer>
    </div>
  );
}
