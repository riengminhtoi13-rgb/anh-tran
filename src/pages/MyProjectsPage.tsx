import { useState } from 'react';
import { Copy, Download, Film, FolderOpen, History, Plus, Search, Trash2 } from 'lucide-react';
import type { ProjectStatus, VideoProject } from '../types/studio';

interface MyProjectsPageProps {
  projects: VideoProject[];
  onOpenProject: (proj: VideoProject, target?: 'create' | 'editor') => void;
  onCloneProject: (proj: VideoProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

const STATUS_OPTIONS: Array<{ id: 'ALL' | ProjectStatus; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'DRAFT', label: 'Nháp (DRAFT)' },
  { id: 'SCRIPTED', label: 'Đã viết kịch bản' },
  { id: 'STORYBOARD_READY', label: 'Sẵn sàng phân cảnh' },
  { id: 'GENERATING', label: 'Đang sản xuất' },
  { id: 'EDITING', label: 'Đang dựng' },
  { id: 'QUALITY_CHECK', label: 'Kiểm định QC' },
  { id: 'COMPLETED', label: 'Hoàn tất MP4' },
];

export function MyProjectsPage({
  projects,
  onOpenProject,
  onCloneProject,
  onDeleteProject,
  onCreateNew,
}: MyProjectsPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProjectStatus>('ALL');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchQuery =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.subject.toLowerCase().includes(q) ||
      p.textbook.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            My Projects · Quản lý dự án & Lịch sử phiên bản
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi vòng đời dự án từ DRAFT đến COMPLETED, nhân bản tạo phiên bản mới hoặc tải xuống MP4.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo dự án mới
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === opt.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên bài học..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-700">Chưa có dự án nào khớp với bộ lọc hiện tại.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((proj) => {
            const historyOpen = expandedHistoryId === proj.id;
            return (
              <div
                key={proj.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-blue-700">{proj.status}</span>
                      <span>·</span>
                      <span>{proj.productionMode}</span>
                      <span>·</span>
                      <span>
                        {proj.subject} lớp {proj.grade}
                      </span>
                      <span>·</span>
                      <span>{proj.textbook}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{proj.title}</h3>
                    <div className="text-xs text-slate-500 font-mono-math tabular-nums">
                      {proj.scenes.length} cảnh ·{' '}
                      {proj.videoDurationSec
                        ? `MP4 ${proj.videoDurationSec}s`
                        : `${proj.settings.durationSec}s mục tiêu`}
                      {proj.renderMode ? ` · ${proj.renderMode}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj, 'create')}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100"
                    >
                      Mở quy trình tạo
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj, 'editor')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Video Editor
                    </button>
                    <button
                      type="button"
                      onClick={() => onCloneProject(proj)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Tạo phiên bản mới
                    </button>
                    {proj.videoUrl && (
                      <a
                        href={`${proj.videoUrl}?download=1`}
                        download={`${proj.id}.mp4`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                      >
                        <Download className="w-3.5 h-3.5" />
                        MP4
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(historyOpen ? null : proj.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
                      aria-label="Lịch sử chỉnh sửa"
                    >
                      <History className="w-3.5 h-3.5" />
                      Lịch sử ({proj.editHistory?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                      aria-label="Xóa dự án"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {historyOpen && (
                  <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5">
                    <div className="font-medium text-slate-700">Lịch sử chỉnh sửa gần đây</div>
                    {proj.editHistory && proj.editHistory.length > 0 ? (
                      <div className="space-y-1">
                        {[...proj.editHistory].reverse().map((entry, idx) => (
                          <div key={idx} className="text-slate-600 flex items-center gap-2">
                            <span className="font-mono-math text-[11px] text-slate-400">
                              {new Date(entry.at).toLocaleString('vi-VN')}
                            </span>
                            <span>— {entry.action}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-slate-400">Chưa có nhật ký thao tác.</div>
                    )}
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
