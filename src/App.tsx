import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Clapperboard,
  FileText,
  Film,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutAccount,
  testConnection,
} from './lib/firebase';
import {
  deleteCharacterDoc,
  deleteProjectDoc,
  ensureTeacherProfile,
  fetchUserCharacters,
  fetchUserProjects,
  saveCharacterDoc,
  saveProjectMetadata,
  updateProjectAnalysis,
  updateProjectQualityReport,
  updateProjectQuiz,
  updateProjectScenes,
  updateProjectVideoResult,
} from './lib/firestoreStore';
import {
  BUILTIN_CHARACTERS,
  LESSON_PRESETS,
  type AICharacter,
  type ProductionMode,
  type SystemCapabilities,
  type VideoProject,
  type WorkspacePage,
} from './types/studio';
import { fetchCapabilities } from './services/studioApi';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudioIntroScreen } from './components/StudioIntroScreen';
import { StudioLogo, TEACHER_SIGNATURE } from './components/StudioLogo';
import { DashboardPage } from './pages/DashboardPage';
import { CreateVideoPage } from './pages/CreateVideoPage';
import { ScriptStudioPage } from './pages/ScriptStudioPage';
import { CharacterStudioPage } from './pages/CharacterStudioPage';
import { SceneStudioPage } from './pages/SceneStudioPage';
import { VoiceStudioPage } from './pages/VoiceStudioPage';
import { VideoEditorPage } from './pages/VideoEditorPage';
import { MyProjectsPage } from './pages/MyProjectsPage';

const LOCAL_PROJECTS_KEY = 'ai_math_studio_pro_projects_v1';
const LOCAL_CHARS_KEY = 'ai_math_studio_pro_chars_v1';

function createEmptyProject(ownerId = 'local'): VideoProject {
  const defaultPreset = LESSON_PRESETS[0];
  return {
    id: `proj_${Date.now()}`,
    ownerId,
    title: defaultPreset.title,
    subject: defaultPreset.subject,
    grade: defaultPreset.grade,
    textbook: defaultPreset.textbook,
    learningObjectives: defaultPreset.learningObjectives,
    status: 'DRAFT',
    productionMode: 'ECONOMY',
    rawContent: defaultPreset.content,
    settings: {
      durationSec: 60,
      durationPreset: '60s',
      style: 'Phối hợp đa phong cách thông minh (AI Director)',
      targetGrade: defaultPreset.grade,
      language: 'vi',
      bilingualOrder: 'en_first',
      voiceStyle: 'Nam giáo viên truyền cảm',
      aspectRatio: '16:9',
      mainCharacterId: 'char_thay_minh',
      sideCharacterId: 'char_ban_an',
      includeSubtitles: true,
      includeMusic: true,
    },
    editorConfig: {
      resolution: '1080p',
      includeIntro: true,
      includeOutro: true,
      watermarkText: TEACHER_SIGNATURE,
      musicTheme: 'calm_study',
      bgmVolume: 0.06,
      voiceVolume: 1.0,
    },
    scenes: [],
    editHistory: [{ at: Date.now(), action: 'Khởi tạo dự án mới' }],
    updatedAtMs: Date.now(),
  };
}

function StudioAppShell() {
  const [enteredStudio, setEnteredStudio] = useState(false);
  const [page, setPage] = useState<WorkspacePage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authNotice, setAuthNotice] = useState('');

  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [loadingCaps, setLoadingCaps] = useState(false);

  const [projects, setProjects] = useState<VideoProject[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_PROJECTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [customCharacters, setCustomCharacters] = useState<AICharacter[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_CHARS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeProject, setActiveProject] = useState<VideoProject>(() => createEmptyProject());
  const [editingSceneIdx, setEditingSceneIdx] = useState(0);
  const [savingProject, setSavingProject] = useState(false);

  const allCharacters = [...BUILTIN_CHARACTERS, ...customCharacters];

  const loadCapabilities = async (refresh = false) => {
    setLoadingCaps(true);
    try {
      const caps = await fetchCapabilities(refresh);
      setCapabilities(caps);
    } catch {
      // ignore initial probe error; user can retry from Dashboard
    } finally {
      setLoadingCaps(false);
    }
  };

  useEffect(() => {
    loadCapabilities(false);
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await ensureTeacherProfile(nextUser);
          const [cloudProjects, cloudChars] = await Promise.all([
            fetchUserProjects(nextUser.uid),
            fetchUserCharacters(nextUser.uid),
          ]);
          if (cloudProjects.length > 0) {
            setProjects(cloudProjects);
          }
          if (cloudChars.length > 0) {
            setCustomCharacters(cloudChars);
          }
        } catch (err) {
          console.error(err);
        }
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(projects.slice(0, 20)));
    } catch {
      // ignore storage quota
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_CHARS_KEY, JSON.stringify(customCharacters.slice(0, 30)));
    } catch {
      // ignore storage quota
    }
  }, [customCharacters]);

  const handleSaveProject = async (projOverride?: VideoProject) => {
    const target: VideoProject = {
      ...(projOverride || activeProject),
      updatedAtMs: Date.now(),
    };
    setSavingProject(true);
    try {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === target.id);
        return exists ? prev.map((p) => (p.id === target.id ? target : p)) : [target, ...prev];
      });
      if (user) {
        await saveProjectMetadata(user.uid, target);
        if (target.analysis) {
          await updateProjectAnalysis(
            target.id,
            target.analysis,
            target.status,
            target.editHistory,
          );
        }
        if (target.scenes.length > 0 && !target.videoUrl) {
          await updateProjectScenes(target.id, target.scenes, target.status, target.editHistory);
        }
        if (target.qualityReport && !target.videoUrl) {
          await updateProjectQualityReport(
            target.id,
            target.qualityReport,
            target.status,
            target.editHistory,
          );
        }
        if (target.videoUrl) {
          await updateProjectVideoResult(
            target.id,
            target.scenes,
            target.videoUrl,
            target.renderMode || 'animated_video',
            target.videoDurationSec || 0,
            target.editorConfig,
            target.qualityReport,
            target.editHistory,
          );
        }
        if (target.quiz) {
          await updateProjectQuiz(target.id, target.quiz);
        }
      }
    } finally {
      setSavingProject(false);
    }
  };

  const handleCreateNew = () => {
    setActiveProject(createEmptyProject(user?.uid || 'local'));
    setPage('create');
    setMobileMenuOpen(false);
  };

  const handleStartPreset = (preset: (typeof LESSON_PRESETS)[number]) => {
    const fresh = createEmptyProject(user?.uid || 'local');
    setActiveProject({
      ...fresh,
      title: preset.title,
      subject: preset.subject,
      grade: preset.grade,
      textbook: preset.textbook,
      learningObjectives: preset.learningObjectives,
      rawContent: preset.content,
      settings: {
        ...fresh.settings,
        targetGrade: preset.grade,
      },
      editHistory: [{ at: Date.now(), action: `Khởi tạo từ bài mẫu: ${preset.title}` }],
    });
    setPage('create');
  };

  const handleOpenProject = (proj: VideoProject, target: 'create' | 'editor' = 'create') => {
    setActiveProject(proj);
    setPage(target);
    setMobileMenuOpen(false);
  };

  const handleCloneProject = async (proj: VideoProject) => {
    const cloned: VideoProject = {
      ...proj,
      id: `proj_${Date.now()}`,
      ownerId: user?.uid || 'local',
      title: `${proj.title} (Phiên bản mới)`,
      status: proj.scenes.length > 0 ? 'EDITING' : 'DRAFT',
      videoUrl: undefined,
      renderMode: undefined,
      qualityReport: undefined,
      editHistory: [
        ...(proj.editHistory || []),
        { at: Date.now(), action: `Nhân bản phiên bản mới từ ${proj.id}` },
      ].slice(-30),
      updatedAtMs: Date.now(),
    };
    setActiveProject(cloned);
    setProjects((prev) => [cloned, ...prev]);
    if (user) {
      await saveProjectMetadata(user.uid, cloned);
    }
    setPage('create');
  };

  const handleDeleteProject = async (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (user) {
      await deleteProjectDoc(id);
    }
  };

  const handleSaveCharacter = async (char: AICharacter) => {
    const item: AICharacter = { ...char, ownerId: user?.uid || 'local' };
    setCustomCharacters((prev) => {
      const exists = prev.some((c) => c.id === item.id);
      return exists ? prev.map((c) => (c.id === item.id ? item : c)) : [item, ...prev];
    });
    if (user) {
      await saveCharacterDoc(user.uid, item);
    }
  };

  const handleDeleteCharacter = async (id: string) => {
    setCustomCharacters((prev) => prev.filter((c) => c.id !== id));
    if (user) {
      await deleteCharacterDoc(id);
    }
  };

  const handleChangeProductionMode = (mode: ProductionMode) => {
    setActiveProject((prev) => ({
      ...prev,
      productionMode: mode,
      editHistory: [
        ...(prev.editHistory || []),
        { at: Date.now(), action: `Chuyển chế độ sản xuất sang ${mode}` },
      ].slice(-30),
    }));
  };

  const handleLogin = async () => {
    setAuthNotice('');
    try {
      await signInWithGoogle();
    } catch {
      setAuthNotice('Không thể mở cửa sổ đăng nhập Google. Vui lòng thử lại.');
    }
  };

  const navItems: Array<{
    id: WorkspacePage;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'create', label: 'Create New Video', icon: Sparkles },
    { id: 'script', label: 'Script Studio', icon: FileText },
    { id: 'character', label: 'Character Studio', icon: Users },
    { id: 'scene', label: 'Scene Studio', icon: Clapperboard },
    { id: 'voice', label: 'Voice Studio', icon: Mic },
    { id: 'editor', label: 'Video Editor', icon: Film },
    { id: 'projects', label: 'My Projects', icon: FolderKanban },
  ];

  if (!enteredStudio) {
    return <StudioIntroScreen onEnter={() => setEnteredStudio(true)} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f9] text-slate-900">
      {/* Strict 3-Zone Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 h-16 px-4 sm:px-6 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Mở thanh điều hướng studio"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => setPage('dashboard')}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <StudioLogo size="sm" rounded="full" />
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-display">
              AI Math Video Studio Pro
            </span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-500 truncate max-w-lg px-3.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80">
          <span className="font-semibold text-slate-800 truncate">{activeProject.title}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-math text-blue-700 font-medium shrink-0">
            {activeProject.status}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-math text-slate-600 shrink-0">
            {activeProject.productionMode}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCreateNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          Create New Video
        </button>
      </header>

      <div className="flex-1 flex w-full">
        {/* Left Cinema Studio Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-800/90 bg-[#0b1528] text-slate-300 p-4 gap-1.5">
          <div className="px-3 py-2 text-[11px] font-semibold tracking-wider text-slate-400">
            Studio Workspaces
          </div>
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`group flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap text-left cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-white' : 'text-slate-400 group-hover:text-blue-300'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`text-[11px] font-mono-math tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
              </button>
            );
          })}

          <div className="mt-auto pt-4 border-t border-slate-800/80 space-y-3">
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center gap-3">
              <StudioLogo size="sm" rounded="full" className="border-white/25" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  AI Math Studio Pro
                </div>
                <div className="text-[11px] font-medium italic text-blue-300 truncate">
                  {TEACHER_SIGNATURE}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnteredStudio(false)}
              className="w-full text-left px-2 text-[11px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Xem màn hình giới thiệu
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-x-0 top-16 z-40 bg-[#0b1528] text-slate-200 border-b border-slate-800 p-4 space-y-1 shadow-xl">
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPage(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm font-medium ${
                    active ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-[11px] font-mono-math text-slate-400">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
            <div className="pt-3 mt-2 border-t border-slate-800 flex items-center justify-between px-3">
              <span className="text-xs font-medium italic text-blue-300">{TEACHER_SIGNATURE}</span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setEnteredStudio(false);
                }}
                className="text-xs font-medium text-slate-400 hover:text-white"
              >
                Màn hình chào
              </button>
            </div>
          </div>
        )}

        {/* Workspace Main Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Cloud Sync Strip (inside workspace, below header) */}
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pb-3 border-b border-slate-200/80">
              <div>
                {authReady && user
                  ? `Đang đồng bộ đám mây với tài khoản ${user.displayName || user.email}`
                  : 'Chế độ làm việc tại trình duyệt · Đăng nhập Google để lưu đồng bộ đa thiết bị'}
              </div>
              <div className="flex items-center gap-3">
                {authNotice && <span className="text-rose-600">{authNotice}</span>}
                {authReady && user ? (
                  <button
                    type="button"
                    onClick={() => signOutAccount()}
                    className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Đăng xuất
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogin}
                    className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:text-blue-700"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Đăng nhập Google
                  </button>
                )}
              </div>
            </div>
          </div>

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
            {page === 'dashboard' && (
              <DashboardPage
                capabilities={capabilities}
                loadingCaps={loadingCaps}
                onRefreshCaps={() => loadCapabilities(true)}
                projects={projects}
                charactersCount={allCharacters.length}
                activeProject={activeProject}
                onChangeProductionMode={handleChangeProductionMode}
                onCreateNew={handleCreateNew}
                onStartPreset={handleStartPreset}
                onNavigate={setPage}
                onOpenProject={(p) => handleOpenProject(p, 'create')}
              />
            )}

            {page === 'create' && (
              <CreateVideoPage
                project={activeProject}
                characters={allCharacters}
                onChangeProject={setActiveProject}
                onSaveProject={handleSaveProject}
                savingProject={savingProject}
                onNavigate={setPage}
                onEditScene={(idx) => {
                  setEditingSceneIdx(idx);
                  setPage('script');
                }}
              />
            )}

            {page === 'script' && (
              <ScriptStudioPage
                project={activeProject}
                characters={allCharacters}
                initialSceneIndex={editingSceneIdx}
                onChangeProject={setActiveProject}
                onSaveProject={handleSaveProject}
                savingProject={savingProject}
                onNavigate={setPage}
              />
            )}

            {page === 'character' && (
              <CharacterStudioPage
                characters={allCharacters}
                activeProject={activeProject}
                onAssignCharacter={(role, charId) =>
                  setActiveProject((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      ...(role === 'main' ? { mainCharacterId: charId } : { sideCharacterId: charId }),
                    },
                  }))
                }
                onSaveCharacter={handleSaveCharacter}
                onDeleteCharacter={handleDeleteCharacter}
              />
            )}

            {page === 'scene' && (
              <SceneStudioPage
                project={activeProject}
                characters={allCharacters}
                onChangeProject={setActiveProject}
                onNavigate={setPage}
              />
            )}

            {page === 'voice' && (
              <VoiceStudioPage
                project={activeProject}
                characters={allCharacters}
                onChangeProject={setActiveProject}
                onSaveProject={handleSaveProject}
                onNavigate={setPage}
              />
            )}

            {page === 'editor' && (
              <VideoEditorPage
                project={activeProject}
                characters={allCharacters}
                onChangeProject={setActiveProject}
                onSaveProject={handleSaveProject}
                savingProject={savingProject}
                onNavigate={setPage}
              />
            )}

            {page === 'projects' && (
              <MyProjectsPage
                projects={projects}
                onOpenProject={handleOpenProject}
                onCloneProject={handleCloneProject}
                onDeleteProject={handleDeleteProject}
                onCreateNew={handleCreateNew}
              />
            )}
          </main>

          <footer className="px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200/80 bg-white/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2.5">
              <StudioLogo size="xs" rounded="full" />
              <span className="font-medium text-slate-700">AI Math Video Studio Pro</span>
            </div>
            <div className="font-medium italic text-slate-700">
              {TEACHER_SIGNATURE}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioAppShell />
    </ErrorBoundary>
  );
}
