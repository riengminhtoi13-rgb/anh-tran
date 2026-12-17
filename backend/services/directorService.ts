import { createDirectorInteraction } from '../providers/geminiClient.ts';

export interface DirectorLessonInput {
  title: string;
  subject: string;
  grade: string;
  textbook: string;
  learningObjectives?: string;
  content: string;
}

export interface DirectorSettingsInput {
  durationSec: number;
  style: string;
  targetGrade: string;
  language: 'vi' | 'en' | 'bilingual';
  voiceStyle: string;
  aspectRatio: '16:9' | '9:16';
  mainCharacterName: string;
  mainCharacterAppearance: string;
  mainCharacterOutfit: string;
  sideCharacterName?: string;
  sideCharacterAppearance?: string;
  sideCharacterOutfit?: string;
}

function getTargetSceneCount(durationSec: number): number {
  if (durationSec >= 150) return 12;
  if (durationSec >= 110) return 10;
  if (durationSec >= 80) return 9;
  return 8;
}

const SCENE_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    stage: {
      type: 'string',
      enum: ['HOOK', 'STORY', 'DISCOVERY', 'EXPLANATION', 'EXAMPLE', 'CHALLENGE', 'RECAP'],
    },
    visualStyle: {
      type: 'string',
      enum: [
        'STYLE_A_3D_CARTOON',
        'STYLE_B_COMIC_ANIMATION',
        'STYLE_C_MOTION_GRAPHICS',
        'STYLE_D_MATH_SIMULATION',
        'STYLE_E_AI_TEACHER',
        'STYLE_F_CINEMATIC_STORY',
      ],
    },
    title: { type: 'string' },
    durationSec: { type: 'number' },
    visualDescription: { type: 'string' },
    characters: { type: 'array', items: { type: 'string' } },
    action: { type: 'string' },
    dialogue: { type: 'string' },
    dialogueEn: { type: 'string' },
    voiceSpeaker: { type: 'string' },
    emotion: {
      type: 'string',
      enum: ['enthusiastic', 'warm', 'curious', 'calm', 'dramatic'],
    },
    onScreenText: { type: 'string' },
    mathFormula: { type: 'string' },
    mathVisualType: {
      type: 'string',
      enum: [
        'square_root',
        'function_graph',
        'circle_geometry',
        'trig_right_triangle',
        'cube_root',
        'space_3d',
        'formula_steps',
      ],
    },
    soundEffect: { type: 'string' },
    imagePrompt: { type: 'string' },
    environment: { type: 'string' },
    lighting: { type: 'string' },
    cameraAngle: { type: 'string' },
    composition: { type: 'string' },
    negativePrompt: { type: 'string' },
    motionPrompt: { type: 'string' },
    cameraMovement: { type: 'string' },
  },
  required: [
    'id',
    'stage',
    'visualStyle',
    'title',
    'durationSec',
    'visualDescription',
    'characters',
    'action',
    'dialogue',
    'dialogueEn',
    'voiceSpeaker',
    'emotion',
    'onScreenText',
    'mathFormula',
    'mathVisualType',
    'soundEffect',
    'imagePrompt',
    'environment',
    'lighting',
    'cameraAngle',
    'composition',
    'negativePrompt',
    'motionPrompt',
    'cameraMovement',
  ],
} as const;

export async function analyzeLessonWithDirector(payload: DirectorLessonInput) {
  const systemInstruction = `Bạn là Chuyên gia Giáo dục Toán học và Đạo diễn nội dung EdTech theo Chương trình GDPT 2018 (ưu tiên bộ sách ${payload.textbook}).
Nhiệm vụ:
1. Đọc kỹ tài liệu và mục tiêu kiến thức giáo viên cung cấp.
2. Phân biệt rõ: khái niệm trọng tâm, định lý/tính chất, công thức (kèm điều kiện xác định), ví dụ minh họa và bài tập luyện tập.
3. TUYỆT ĐỐI giữ chính xác 100% ký hiệu, điều kiện xác định và công thức toán học (LaTeX chuẩn, không bọc $$). Không tự ý thêm kiến thức sai ngoài tài liệu/GDPT 2018.
4. Chọn loại mô phỏng Toán học phù hợp nhất: "square_root", "function_graph", "circle_geometry", "trig_right_triangle", "cube_root", "space_3d", "formula_steps".`;

  const prompt = `Phân tích bài học:
- Tên bài học: ${payload.title}
- Môn học: ${payload.subject}
- Lớp: ${payload.grade}
- Bộ sách: ${payload.textbook}
- Mục tiêu kiến thức giáo viên mong muốn: ${payload.learningObjectives || 'Theo chuẩn cần đạt GDPT 2018'}

Nội dung tài liệu:
${payload.content}`;

  const { interaction, modelUsed } = await createDirectorInteraction({
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          curriculumAlignment: { type: 'string' },
          storytellingApproach: { type: 'string' },
          visualNeeds: { type: 'array', items: { type: 'string' } },
          coreConcepts: { type: 'array', items: { type: 'string' } },
          theorems: { type: 'array', items: { type: 'string' } },
          formulas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                latex: { type: 'string' },
                condition: { type: 'string' },
              },
              required: ['name', 'latex', 'condition'],
            },
          },
          examples: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                problem: { type: 'string' },
                steps: { type: 'array', items: { type: 'string' } },
                answer: { type: 'string' },
              },
              required: ['problem', 'steps', 'answer'],
            },
          },
          exercises: { type: 'array', items: { type: 'string' } },
          recommendedMathVisual: {
            type: 'string',
            enum: [
              'square_root',
              'function_graph',
              'circle_geometry',
              'trig_right_triangle',
              'cube_root',
              'space_3d',
              'formula_steps',
            ],
          },
        },
        required: [
          'summary',
          'curriculumAlignment',
          'storytellingApproach',
          'visualNeeds',
          'coreConcepts',
          'theorems',
          'formulas',
          'examples',
          'exercises',
          'recommendedMathVisual',
        ],
      },
    },
  });

  const analysis = JSON.parse(interaction.output_text?.trim() || '{}');
  return { analysis, modelUsed };
}

export async function directStoryboardScenes(
  lesson: DirectorLessonInput,
  analysis: Record<string, unknown>,
  settings: DirectorSettingsInput,
) {
  const sceneCount = getTargetSceneCount(settings.durationSec);
  const avgSceneSec = Math.max(5, Math.round(settings.durationSec / sceneCount));
  const isBilingual = settings.language === 'bilingual';

  const systemInstruction = `Bạn là AI DIRECTOR — Đạo diễn phim giáo dục Toán học chuyên nghiệp.
Hãy chia bài học thành đúng ${sceneCount} cảnh mạch lạc cho video tổng thời lượng ~${settings.durationSec} giây (trung bình ~${avgSceneSec} giây/cảnh, tổng thời lượng các cảnh nằm trong khoảng ${Math.max(55, settings.durationSec - 10)}–${Math.min(185, settings.durationSec + 10)} giây).
Cấu trúc sư phạm xuyên suốt ${sceneCount} cảnh:
- Mở đầu (HOOK & STORY): gợi tò mò, tình huống đời sống gần gũi học sinh lớp ${settings.targetGrade}.
- Khám phá & Giải thích (DISCOVERY & EXPLANATION): kết hợp hình ảnh trực quan, mô phỏng hình học/đồ thị, lý thuyết chính xác.
- Ví dụ & Luyện tập (EXAMPLE & CHALLENGE): giải từng bước rõ ràng + câu hỏi thử thách tư duy.
- Tổng kết (RECAP): khắc sâu công thức, điều kiện xác định và thông điệp ứng dụng.

PHỐI HỢP PHONG CÁCH THÔNG MINH (Mixed Visual Style):
Chọn cho từng cảnh đúng 1 phong cách phù hợp từ 6 phong cách sau (không đổi phong cách tùy tiện):
- STYLE_A_3D_CARTOON: Nhân vật hoạt hình 3D dễ thương, bối cảnh học đường.
- STYLE_B_COMIC_ANIMATION: Truyện tranh có khung hình, bong bóng hội thoại sinh động.
- STYLE_C_MOTION_GRAPHICS: Công thức, chữ số, biểu đồ và hình khối chuyển động hiện đại.
- STYLE_D_MATH_SIMULATION: Mô phỏng hình học, đồ thị, hình khối 3D và phép biến đổi chính xác.
- STYLE_E_AI_TEACHER: Giáo viên AI xuất hiện giải thích kiến thức, tương tác với học sinh.
- STYLE_F_CINEMATIC_STORY: Phim ngắn kể chuyện, góc máy điện ảnh, ánh sáng chuyên nghiệp.

NHÂN VẬT NHẤT QUÁN:
- Nhân vật chính: ${settings.mainCharacterName} (${settings.mainCharacterAppearance}; Trang phục: ${settings.mainCharacterOutfit}).
${settings.sideCharacterName ? `- Nhân vật phụ: ${settings.sideCharacterName} (${settings.sideCharacterAppearance || ''}; Trang phục: ${settings.sideCharacterOutfit || ''}).` : ''}

AN TOÀN TOÁN HỌC:
- Mọi công thức đặt trong mathFormula (LaTeX sạch, tuyệt đối chính xác theo tài liệu gốc).
- Trong imagePrompt: mô tả bằng tiếng Anh đầy đủ (subject, environment, lighting, cameraAngle, composition), kèm negativePrompt rõ ràng ("no distorted faces, no garbled text, no wrong math formulas, no watermark").
- Ngôn ngữ thoại: ${isBilingual ? 'Song ngữ Việt - Anh chuẩn thuật ngữ Toán học (dialogue viết tiếng Việt, dialogueEn viết tiếng Anh chính xác theo nghĩa toán học)' : settings.language === 'en' ? 'Tiếng Anh chuẩn thuật ngữ Toán học THCS (dialogue viết tiếng Anh, dialogueEn viết bản dịch tiếng Việt tham khảo)' : 'Tiếng Việt tự nhiên, truyền cảm (dialogue viết tiếng Việt, dialogueEn viết bản dịch tiếng Anh chuẩn thuật ngữ Toán học để sẵn sàng chế độ song ngữ)'}.`;

  const prompt = `Bài học: ${lesson.title} (${lesson.subject} lớp ${lesson.grade} - ${lesson.textbook})
Mục tiêu kiến thức: ${lesson.learningObjectives || 'Chuẩn GDPT 2018'}
Phong cách ưu tiên: ${settings.style}
Tỷ lệ khung hình: ${settings.aspectRatio}
Giọng đọc: ${settings.voiceStyle}

Dữ liệu phân tích chuẩn xác:
${JSON.stringify(analysis)}

Hãy xuất ra đúng ${sceneCount} cảnh storyboard hoàn chỉnh.`;

  const { interaction, modelUsed } = await createDirectorInteraction({
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          scenes: {
            type: 'array',
            items: SCENE_ITEM_SCHEMA,
          },
        },
        required: ['scenes'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{"scenes":[]}');
  const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
  const scenes = rawScenes.map((s: Record<string, unknown>, idx: number) => ({
    ...s,
    id: `scene_${idx + 1}`,
    durationSec: Math.max(4, Math.min(30, Number(s.durationSec) || avgSceneSec)),
  }));
  return { scenes, modelUsed };
}

export async function rewriteSingleSceneWithDirector(params: {
  lesson: DirectorLessonInput;
  scene: Record<string, unknown>;
  sceneIndex: number;
  instruction?: string;
  language?: 'vi' | 'en' | 'bilingual';
  mainCharacterName?: string;
  sideCharacterName?: string;
}) {
  const systemInstruction = `Bạn là AI DIRECTOR & Chuyên gia Toán học THCS.
Hãy viết lại DUY NHẤT cảnh số ${params.sceneIndex + 1} theo yêu cầu của giáo viên, giữ nguyên độ chính xác Toán học của bài "${params.lesson.title}" (Lớp ${params.lesson.grade} - ${params.lesson.textbook}).
- Nhân vật chính: ${params.mainCharacterName || 'Thầy Minh'}${params.sideCharacterName ? `, Nhân vật phụ: ${params.sideCharacterName}` : ''}.
- Ngôn ngữ: ${params.language || 'vi'}.
- Công thức LaTeX trong mathFormula phải chính xác tuyệt đối, không bọc $$.`;

  const prompt = `Yêu cầu chỉnh sửa của giáo viên: ${
    params.instruction?.trim() || 'Làm lời thoại sinh động, trực quan và dễ hiểu hơn cho học sinh THCS.'
  }

Nội dung bài học gốc (tham chiếu để đảm bảo chính xác):
${params.lesson.content.slice(0, 4000)}

Cảnh hiện tại cần viết lại:
${JSON.stringify(params.scene)}`;

  const { interaction, modelUsed } = await createDirectorInteraction({
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: SCENE_ITEM_SCHEMA,
    },
  });

  const scene = JSON.parse(interaction.output_text?.trim() || '{}');
  return { scene, modelUsed };
}

export async function generatePostVideoQuiz(
  lesson: DirectorLessonInput,
  analysis: Record<string, unknown>,
) {
  const systemInstruction = `Bạn là giáo viên Toán THCS ra đề kiểm tra nhanh sau video bài học.
Hãy tạo bộ câu hỏi kiểm tra dựa strictly trên nội dung bài học:
- Đúng 3 câu hỏi trắc nghiệm (4 đáp án, 1 đáp án đúng, kèm giải thích).
- Đúng 1 câu hỏi Đúng / Sai kèm giải thích.
- Đúng 1 câu hỏi Vận dụng thực tế (có 4 lựa chọn + đáp án mẫu).`;

  const { interaction } = await createDirectorInteraction({
    system_instruction: systemInstruction,
    input: `Bài học: ${lesson.title} (Lớp ${lesson.grade}, ${lesson.textbook})\nKiến thức: ${JSON.stringify(analysis)}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          mcqs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
          trueFalse: {
            type: 'object',
            properties: {
              statement: { type: 'string' },
              isTrue: { type: 'boolean' },
              explanation: { type: 'string' },
            },
            required: ['statement', 'isTrue', 'explanation'],
          },
          practical: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
              sampleAnswer: { type: 'string' },
            },
            required: ['question', 'options', 'correctIndex', 'explanation', 'sampleAnswer'],
          },
        },
        required: ['mcqs', 'trueFalse', 'practical'],
      },
    },
  });

  return JSON.parse(interaction.output_text?.trim() || '{}');
}
