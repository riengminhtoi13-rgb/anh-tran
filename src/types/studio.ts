export type GradeLevel = '6' | '7' | '8' | '9';

export type LanguageMode = 'vi' | 'en' | 'bilingual';

export type AspectRatio = '16:9' | '9:16';

export type VoicePreset = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type ProductionMode = 'ECONOMY' | 'BALANCED' | 'PREMIUM';

export type ProjectStatus =
  | 'DRAFT'
  | 'SCRIPTED'
  | 'STORYBOARD_READY'
  | 'GENERATING'
  | 'EDITING'
  | 'QUALITY_CHECK'
  | 'COMPLETED';

export type WorkspacePage =
  | 'dashboard'
  | 'create'
  | 'script'
  | 'character'
  | 'scene'
  | 'voice'
  | 'editor'
  | 'projects';

export type VisualStyleCode =
  | 'STYLE_A_3D_CARTOON'
  | 'STYLE_B_COMIC_ANIMATION'
  | 'STYLE_C_MOTION_GRAPHICS'
  | 'STYLE_D_MATH_SIMULATION'
  | 'STYLE_E_AI_TEACHER'
  | 'STYLE_F_CINEMATIC_STORY';

export type MathVisualType =
  | 'square_root'
  | 'function_graph'
  | 'circle_geometry'
  | 'trig_right_triangle'
  | 'cube_root'
  | 'space_3d'
  | 'formula_steps';

export type ScriptStage =
  | 'HOOK'
  | 'STORY'
  | 'DISCOVERY'
  | 'EXPLANATION'
  | 'EXAMPLE'
  | 'CHALLENGE'
  | 'RECAP';

export const VISUAL_STYLE_META: Record<
  VisualStyleCode,
  { label: string; short: string; desc: string }
> = {
  STYLE_A_3D_CARTOON: {
    label: 'Style A · 3D Cartoon',
    short: '3D Cartoon',
    desc: 'Nhân vật hoạt hình 3D dễ thương, biểu cảm sinh động, bối cảnh học đường.',
  },
  STYLE_B_COMIC_ANIMATION: {
    label: 'Style B · Comic Animation',
    short: 'Comic',
    desc: 'Truyện tranh chuyển động có khung hình và bong bóng hội thoại.',
  },
  STYLE_C_MOTION_GRAPHICS: {
    label: 'Style C · Motion Graphics',
    short: 'Motion Graphics',
    desc: 'Công thức, chữ số, biểu đồ và hình khối chuyển động hiện đại.',
  },
  STYLE_D_MATH_SIMULATION: {
    label: 'Style D · Math Simulation',
    short: 'Math Simulation',
    desc: 'Mô phỏng hình học, đồ thị, hình khối 3D và phép biến đổi chính xác.',
  },
  STYLE_E_AI_TEACHER: {
    label: 'Style E · AI Teacher',
    short: 'AI Teacher',
    desc: 'Giáo viên AI xuất hiện trực tiếp giảng giải và tương tác.',
  },
  STYLE_F_CINEMATIC_STORY: {
    label: 'Style F · Cinematic Story',
    short: 'Cinematic',
    desc: 'Phim ngắn kể chuyện tình huống với góc máy và ánh sáng điện ảnh.',
  },
};

export interface ModelProbeResult {
  id: string;
  role: 'director' | 'tts' | 'image' | 'video';
  available: boolean;
  apiMethod: string;
  tier: 'free_or_standard' | 'paid_required';
  note: string;
}

export interface SystemCapabilities {
  checkedAt: number;
  geminiKeyPresent: boolean;
  ffmpegAvailable: boolean;
  models: ModelProbeResult[];
  recommendedVideoMode: 'veo_ai' | 'animated_video';
  discoveredModelCount?: number;
  deprecatedModelsExcluded?: boolean;
}

export type VideoJobStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'RETRYING'
  | 'COMPLETED'
  | 'FALLBACK_ANIMATED'
  | 'FAILED';

export interface Mp4VerificationReport {
  videoUrl: string;
  fileName: string;
  exists: boolean;
  playable: boolean;
  downloadable: boolean;
  fileSizeBytes: number;
  videoCodec: string;
  audioCodec: string;
  isH264Aac: boolean;
  width: number;
  height: number;
  fps: number;
  aspectRatioActual: string;
  aspectRatioMatch: boolean;
  durationSec: number;
  videoDurationSec: number;
  audioDurationSec: number;
  avDriftSec: number;
  avSynced: boolean;
  expectedDurationSec?: number;
  durationMatch: boolean;
  hasAudioStream: boolean;
  hasVideoStream: boolean;
  summary: string;
}

export interface VideoJobStatusResponse {
  id: string;
  kind: 'scene_clip' | 'final_render';
  sceneId?: string;
  status: VideoJobStatus;
  attempt: number;
  maxAttempts: number;
  stageLabel: string;
  message: string;
  fallbackReason?: string;
  usedReferenceImage?: boolean;
  model?: string;
  result?: {
    sceneId?: string;
    status?: 'COMPLETED' | 'FALLBACK_ANIMATED' | 'FAILED';
    videoUrl?: string;
    durationSec?: number;
    renderMode?: 'veo_ai' | 'hybrid' | 'animated_video';
    resolution?: string;
    verification?: Mp4VerificationReport;
    model?: string;
    attempts?: number;
    usedReferenceImage?: boolean;
    fallbackReason?: string;
    message?: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface AICharacter {
  id: string;
  ownerId: string;
  name: string;
  roleType: 'teacher' | 'student' | 'narrator' | 'companion';
  appearance: string;
  faceDetails?: string;
  hairStyle?: string;
  outfit: string;
  signatureColor?: string;
  personality?: string;
  expressionStyle?: string;
  voicePreset: VoicePreset;
  avatarUrl?: string;
  referenceSheetUrl?: string;
  consistencyPrompt?: string;
  styleTag?: string;
  isBuiltin?: boolean;
}

export function buildCharacterConsistencyPrompt(char: Partial<AICharacter>): string {
  const parts = [
    char.id ? `[Character ID: ${char.id}]` : '',
    char.name ? `Name: ${char.name}` : '',
    char.roleType ? `Role: ${char.roleType}` : '',
    char.appearance ? `Body & Vibe: ${char.appearance}` : '',
    char.faceDetails ? `Face: ${char.faceDetails}` : '',
    char.hairStyle ? `Hair: ${char.hairStyle}` : '',
    char.outfit ? `Outfit: ${char.outfit}` : '',
    char.signatureColor ? `Signature Color: ${char.signatureColor}` : '',
    char.expressionStyle ? `Expressions: ${char.expressionStyle}` : '',
    char.styleTag ? `Art Style: ${char.styleTag}` : '',
  ].filter(Boolean);
  return parts.join(' | ');
}

export interface VideoSettings {
  durationSec: number;
  durationPreset: '60s' | '90s' | '120s' | '180s' | 'custom';
  style: string;
  targetGrade: GradeLevel;
  language: LanguageMode;
  bilingualOrder: 'en_first' | 'vi_first';
  voiceStyle: string;
  aspectRatio: AspectRatio;
  mainCharacterId: string;
  sideCharacterId: string;
  includeSubtitles: boolean;
  includeMusic: boolean;
}

export interface EditorConfig {
  resolution: '720p' | '1080p';
  includeIntro: boolean;
  includeOutro: boolean;
  watermarkText: string;
  musicTheme: 'calm_study' | 'bright_discovery' | 'minimal_piano';
  bgmVolume: number;
  voiceVolume: number;
}

export interface FormulaItem {
  name: string;
  latex: string;
  condition: string;
}

export interface ExampleItem {
  problem: string;
  steps: string[];
  answer: string;
}

export interface LessonAnalysis {
  summary: string;
  curriculumAlignment: string;
  storytellingApproach?: string;
  visualNeeds?: string[];
  coreConcepts: string[];
  theorems: string[];
  formulas: FormulaItem[];
  examples: ExampleItem[];
  exercises: string[];
  recommendedMathVisual: MathVisualType;
}

export interface SceneItem {
  id: string;
  stage: ScriptStage;
  visualStyle: VisualStyleCode;
  title: string;
  durationSec: number;
  visualDescription: string;
  characters: string[];
  action: string;
  dialogue: string;
  dialogueEn: string;
  voiceSpeaker: string;
  voiceSpeakerId?: string;
  multiSpeakerEnabled?: boolean;
  ttsModel?: string;
  emotion?: 'enthusiastic' | 'warm' | 'curious' | 'calm' | 'dramatic';
  speakingRate?: number;
  onScreenText: string;
  mathFormula: string;
  mathVisualType: MathVisualType;
  soundEffect: string;
  imagePrompt: string;
  environment?: string;
  lighting?: string;
  cameraAngle?: string;
  composition?: string;
  negativePrompt?: string;
  motionPrompt: string;
  cameraMovement?: string;
  imageUrl?: string;
  imageSource?: 'ai_generated' | 'uploaded' | 'studio_backdrop';
  imageModel?: string;
  imageSeed?: number;
  imagePromptUsed?: string;
  characterIds?: string[];
  audioUrl?: string;
  audioDurationSec?: number;
  veoVideoUrl?: string;
  videoModel?: string;
  videoJobId?: string;
  videoFallbackReason?: string;
  videoMessage?: string;
  videoStatus?:
    | 'IDLE'
    | 'QUEUED'
    | 'GENERATING'
    | 'RETRYING'
    | 'COMPLETED'
    | 'FALLBACK_ANIMATED'
    | 'FAILED';
  motionEffect?: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right';
}

export interface QualityIssue {
  id: string;
  pillar: 'knowledge' | 'visual' | 'audio' | 'video';
  severity: 'critical' | 'warning';
  sceneId?: string;
  sceneIndex?: number;
  message: string;
  suggestion: string;
}

export interface QualityReport {
  checkedAt: number;
  passed: boolean;
  criticalCount: number;
  warningCount: number;
  summary: string;
  issues: QualityIssue[];
}

export interface QuizData {
  mcqs: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  trueFalse: {
    statement: string;
    isTrue: boolean;
    explanation: string;
  };
  practical: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    sampleAnswer: string;
  };
}

export interface EditHistoryEntry {
  at: number;
  action: string;
}

export interface VideoProject {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  grade: GradeLevel;
  textbook: string;
  learningObjectives?: string;
  status: ProjectStatus;
  productionMode: ProductionMode;
  rawContent: string;
  settings: VideoSettings;
  editorConfig: EditorConfig;
  analysis?: LessonAnalysis;
  scenes: SceneItem[];
  qualityReport?: QualityReport;
  quiz?: QuizData;
  editHistory?: EditHistoryEntry[];
  videoUrl?: string;
  renderMode?: 'veo_ai' | 'hybrid' | 'animated_video';
  videoDurationSec?: number;
  mp4Verification?: Mp4VerificationReport;
  updatedAtMs?: number;
}

export const DEFAULT_CLASSROOM_BACKDROP =
  '/src/assets/images/scene_classroom_backdrop_1797425904611.jpg';
export const HERO_STUDIO_IMAGE = '/src/assets/images/hero_math_studio_1797425901416.jpg';

export const BUILTIN_CHARACTERS: AICharacter[] = [
  {
    id: 'char_thay_minh',
    ownerId: 'builtin',
    name: 'Thầy Minh',
    roleType: 'teacher',
    appearance: 'Giáo viên Toán trẻ trung, vóc dáng cân đối, cầm compa đồng.',
    faceDetails: 'Khuôn mặt hiền hậu, đeo kính tròn gọng kim loại mảnh, nụ cười khích lệ',
    hairStyle: 'Tóc đen cắt gọn gàng rẽ ngôi tự nhiên',
    outfit: 'Áo sơ mi xanh da trời sáng gọn gàng',
    signatureColor: '#3B82F6',
    personality: 'Kiên nhẫn, giảng bài trực quan, hay gợi mở bằng câu hỏi thực tế.',
    expressionStyle: 'Ánh mắt tập trung, tay chỉ bảng mạch lạc, gật đầu động viên',
    voicePreset: 'Charon',
    avatarUrl: '/src/assets/images/char_thay_minh_1797425902154.jpg',
    isBuiltin: true,
  },
  {
    id: 'char_co_lan',
    ownerId: 'builtin',
    name: 'Cô Lan',
    roleType: 'teacher',
    appearance: 'Nữ giáo viên năng động, tác phong sư phạm hiện đại.',
    faceDetails: 'Gương mặt thanh tú, đôi mắt sáng, nụ cười rạng rỡ',
    hairStyle: 'Tóc đen ngang vai uốn nhẹ tự nhiên',
    outfit: 'Áo blazer tím nhạt kết hợp áo trắng thanh lịch',
    signatureColor: '#7C3AED',
    personality: 'Truyền cảm hứng, giải thích mạch lạc, nhấn mạnh trọng tâm.',
    expressionStyle: 'Cử chỉ tay uyển chuyển, biểu cảm hào hứng khi khám phá công thức',
    voicePreset: 'Kore',
    avatarUrl: '/src/assets/images/char_co_lan_1797425902313.jpg',
    isBuiltin: true,
  },
  {
    id: 'char_ban_an',
    ownerId: 'builtin',
    name: 'Bạn An',
    roleType: 'student',
    appearance: 'Học sinh nam lớp 7 nhanh nhẹn, năng lượng tích cực.',
    faceDetails: 'Đôi mắt to tròn tò mò, má ửng nhẹ, nụ cười tươi',
    hairStyle: 'Tóc đen ngắn mái ngang gọn gàng',
    outfit: 'Đồng phục áo trắng học sinh THCS thắt khăn quàng đỏ',
    signatureColor: '#0EA5E9',
    personality: 'Tò mò, hay đặt câu hỏi "Tại sao lại như vậy?" giúp làm rõ bản chất.',
    expressionStyle: 'Nghiêng đầu suy nghĩ, giơ tay phát biểu hào hứng',
    voicePreset: 'Puck',
    avatarUrl: '/src/assets/images/char_ban_an_1797425904914.jpg',
    isBuiltin: true,
  },
  {
    id: 'char_ban_vy',
    ownerId: 'builtin',
    name: 'Bạn Vy',
    roleType: 'student',
    appearance: 'Học sinh nữ lớp 9 thông minh, phong thái tự tin.',
    faceDetails: 'Đeo kính tròn mảnh, nụ cười tự tin thân thiện',
    hairStyle: 'Tóc đen buộc đuôi ngựa cao gọn gàng',
    outfit: 'Đồng phục áo sơ mi trắng THCS gọn gàng',
    signatureColor: '#6366F1',
    personality: 'Tư duy logic, thích tổng hợp công thức và giải ví dụ nhanh.',
    expressionStyle: 'Ghi chép cẩn thận, ánh mắt sáng khi tìm ra lời giải',
    voicePreset: 'Zephyr',
    avatarUrl: '/src/assets/images/char_ban_vy_1797425903797.jpg',
    isBuiltin: true,
  },
];

export const VIDEO_STYLES = [
  'Phối hợp đa phong cách thông minh (AI Director)',
  'Hoạt hình 3D dễ thương',
  'Truyện tranh chuyển động',
  'Motion Graphics hiện đại',
  'Mô phỏng Toán học trực quan',
  'Giáo viên AI giảng bài',
  'Phim ngắn kể chuyện điện ảnh',
];

export const VOICE_STYLES = [
  'Nam giáo viên truyền cảm',
  'Nữ giáo viên rõ ràng',
  'Giọng học sinh THCS',
  'Giọng kể chuyện cuốn hút',
  'Giọng trợ lý Robot AI',
  'Hội thoại nhiều nhân vật',
];

export const TEXTBOOKS = [
  'Kết nối tri thức với cuộc sống',
  'Chân trời sáng tạo',
  'Cánh diều',
  'Tài liệu tự biên soạn',
];

export const SUBJECTS = [
  'Toán',
  'Khoa học tự nhiên',
  'Vật lí',
  'Hóa học',
  'Tin học',
  'Ngữ văn',
  'Tiếng Anh',
];

export const LESSON_PRESETS: Array<{
  id: string;
  title: string;
  subject: string;
  grade: GradeLevel;
  textbook: string;
  learningObjectives: string;
  content: string;
}> = [
  {
    id: 'preset_toan7_canbachai',
    title: 'Bài 6: Số vô tỉ. Căn bậc hai số học',
    subject: 'Toán',
    grade: '7',
    textbook: 'Kết nối tri thức với cuộc sống',
    learningObjectives:
      'Hiểu khái niệm căn bậc hai số học của số không âm; phân biệt số hữu tỉ và số vô tỉ qua bài toán cạnh hình vuông.',
    content: `1. Khái niệm căn bậc hai số học:
Căn bậc hai số học của một số a không âm, kí hiệu là √a, là số x không âm sao cho x² = a.
Ví dụ: √9 = 3 vì 3 ≥ 0 và 3² = 9. √0 = 0.
2. Số vô tỉ:
Số vô tỉ là số viết được dưới dạng số thập phân vô hạn không tuần hoàn.
Ví dụ: √2 = 1,41421356... là số vô tỉ (cạnh của hình vuông có diện tích bằng 2).
3. Ví dụ áp dụng:
- Tính: √16 = 4; √(0,25) = 0,5; √(4/9) = 2/3.
- Một mảnh đất hình vuông có diện tích 144 m². Cạnh mảnh đất đó là √144 = 12 (m).`,
  },
  {
    id: 'preset_toan9_hethucluong',
    title: 'Bài 11: Tỉ số lượng giác của góc nhọn',
    subject: 'Toán',
    grade: '9',
    textbook: 'Kết nối tri thức với cuộc sống',
    learningObjectives:
      'Nắm vững 4 tỉ số lượng giác sin, cos, tan, cot trong tam giác vuông và áp dụng tính cạnh/góc thực tế.',
    content: `Cho tam giác ABC vuông tại A, xét góc nhọn α = ∠B:
- Cạnh đối của góc α là AC, cạnh kề là AB, cạnh huyền là BC.
1. Định nghĩa tỉ số lượng giác:
- sin α = cạnh đối / cạnh huyền = AC / BC
- cos α = cạnh kề / cạnh huyền = AB / BC
- tan α = cạnh đối / cạnh kề = AC / AB
- cot α = cạnh kề / cạnh đối = AB / AC
2. Tính chất: Với góc nhọn α, ta luôn có 0 < sin α < 1 và 0 < cos α < 1.
3. Ví dụ: Cho tam giác ABC vuông tại A có AB = 3 cm, AC = 4 cm, BC = 5 cm.
Khi đó sin B = 4/5 = 0,8; cos B = 3/5 = 0,6; tan B = 4/3.`,
  },
  {
    id: 'preset_toan9_duongtron',
    title: 'Bài 13: Mở đầu về đường tròn. Dây cung và đường kính',
    subject: 'Toán',
    grade: '9',
    textbook: 'Kết nối tri thức với cuộc sống',
    learningObjectives:
      'Xác định tâm, bán kính, dây cung, đường kính của đường tròn và vận dụng định lí đường kính lớn nhất.',
    content: `1. Đường tròn tâm O bán kính R (R > 0), kí hiệu (O; R), là tập hợp các điểm cách điểm O một khoảng bằng R.
2. Dây và đường kính:
- Đoạn thẳng nối hai điểm bất kì trên đường tròn gọi là dây cung.
- Dây đi qua tâm O gọi là đường kính. Đường kính có độ dài bằng 2R.
3. Định lí quan hệ giữa đường kính và dây:
- Trong các dây của một đường tròn, dây lớn nhất là đường kính (CD ≤ 2R).
- Đường kính vuông góc với một dây thì đi qua trung điểm của dây ấy.`,
  },
  {
    id: 'preset_toan8_hamso',
    title: 'Đồ thị hàm số bậc nhất y = ax + b',
    subject: 'Toán',
    grade: '8',
    textbook: 'Kết nối tri thức với cuộc sống',
    learningObjectives:
      'Biết cách lập bảng giá trị, xác định giao điểm với trục tung và vẽ đồ thị đường thẳng y = ax + b.',
    content: `1. Khái niệm: Hàm số bậc nhất có dạng y = ax + b với a ≠ 0.
2. Đồ thị của hàm số y = ax + b (a ≠ 0) là một đường thẳng:
- Cắt trục tung tại điểm có tung độ bằng b: điểm (0; b).
- Nếu a > 0 đường thẳng đi lên từ trái sang phải; nếu a < 0 đường thẳng đi xuống từ trái sang phải.
3. Ví dụ: Vẽ đồ thị hàm số y = 2x - 1 bằng cách xác định hai điểm A(0; -1) và B(1; 1).`,
  },
];
