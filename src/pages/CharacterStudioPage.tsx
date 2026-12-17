import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildCharacterConsistencyPrompt,
  type AICharacter,
  type VideoProject,
  type VoicePreset,
} from '../types/studio';
import { generateSceneImageApi, uploadImageFileApi } from '../services/studioApi';

interface CharacterStudioPageProps {
  characters: AICharacter[];
  activeProject?: VideoProject;
  onAssignCharacter?: (role: 'main' | 'side', charId: string) => void;
  onSaveCharacter: (char: AICharacter) => Promise<void>;
  onDeleteCharacter: (id: string) => void;
}

function slugifyId(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return ascii ? `char_${ascii}_${Math.floor(100 + Math.random() * 899)}` : `char_${Date.now()}`;
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildReferenceCardSvg(c: AICharacter): string {
  const color = c.signatureColor || '#3B82F6';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <rect width="960" height="540" fill="#0f172a" rx="18"/>
  <rect x="24" y="24" width="912" height="492" fill="#1e293b" stroke="${escapeXml(color)}" stroke-width="2" rx="14"/>
  <rect x="48" y="48" width="220" height="220" fill="#0f172a" stroke="${escapeXml(color)}" stroke-width="2" rx="14"/>
  <circle cx="158" cy="128" r="46" fill="${escapeXml(color)}" fill-opacity="0.25" stroke="${escapeXml(color)}" stroke-width="2.5"/>
  <path d="M98 232 C98 190, 218 190, 218 232" fill="${escapeXml(color)}" fill-opacity="0.22" stroke="${escapeXml(color)}" stroke-width="2.5"/>
  <text x="158" y="298" text-anchor="middle" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700">${escapeXml(c.name)}</text>
  <text x="158" y="324" text-anchor="middle" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="13">ID: ${escapeXml(c.id)}</text>
  <rect x="64" y="352" width="188" height="36" fill="${escapeXml(color)}" rx="8"/>
  <text x="158" y="375" text-anchor="middle" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="13" font-weight="600">Palette ${escapeXml(color)}</text>
  <text x="308" y="76" fill="#93c5fd" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600">CHARACTER REFERENCE SHEET · ${escapeXml(c.roleType.toUpperCase())}</text>
  <text x="308" y="122" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">Ngoại hình:</text>
  <text x="308" y="148" fill="#cbd5e1" font-family="Plus Jakarta Sans, sans-serif" font-size="14">${escapeXml(c.appearance.slice(0, 74))}</text>
  <text x="308" y="190" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">Khuôn mặt &amp; Kiểu tóc:</text>
  <text x="308" y="216" fill="#cbd5e1" font-family="Plus Jakarta Sans, sans-serif" font-size="14">${escapeXml(`${c.faceDetails || ''} · ${c.hairStyle || ''}`.slice(0, 74))}</text>
  <text x="308" y="258" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">Trang phục cố định:</text>
  <text x="308" y="284" fill="#cbd5e1" font-family="Plus Jakarta Sans, sans-serif" font-size="14">${escapeXml(c.outfit.slice(0, 74))}</text>
  <text x="308" y="326" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">Biểu cảm &amp; Giọng nói (${escapeXml(c.voicePreset)}):</text>
  <text x="308" y="352" fill="#cbd5e1" font-family="Plus Jakarta Sans, sans-serif" font-size="14">${escapeXml((c.expressionStyle || c.personality || '').slice(0, 74))}</text>
  <rect x="308" y="388" width="600" height="96" fill="#0f172a" stroke="#334155" rx="10"/>
  <text x="324" y="414" fill="#93c5fd" font-family="JetBrains Mono, monospace" font-size="12" font-weight="600">CONSISTENCY PROMPT LOCK</text>
  <text x="324" y="440" fill="#e2e8f0" font-family="JetBrains Mono, monospace" font-size="11">${escapeXml((c.consistencyPrompt || buildCharacterConsistencyPrompt(c)).slice(0, 82))}</text>
  <text x="324" y="462" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="11">${escapeXml((c.consistencyPrompt || buildCharacterConsistencyPrompt(c)).slice(82, 164))}</text>
</svg>`;
}

export function CharacterStudioPage({
  characters,
  activeProject,
  onAssignCharacter,
  onSaveCharacter,
  onDeleteCharacter,
}: CharacterStudioPageProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customId, setCustomId] = useState('');
  const [name, setName] = useState('');
  const [roleType, setRoleType] = useState<AICharacter['roleType']>('teacher');
  const [appearance, setAppearance] = useState('');
  const [faceDetails, setFaceDetails] = useState('');
  const [hairStyle, setHairStyle] = useState('');
  const [outfit, setOutfit] = useState('');
  const [signatureColor, setSignatureColor] = useState('#3B82F6');
  const [personality, setPersonality] = useState('');
  const [expressionStyle, setExpressionStyle] = useState('');
  const [styleTag, setStyleTag] = useState('3D Pixar-inspired Vietnamese EdTech');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>('Kore');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [referenceSheetUrl, setReferenceSheetUrl] = useState('');
  const [manualConsistencyPrompt, setManualConsistencyPrompt] = useState('');

  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sheetChar, setSheetChar] = useState<AICharacter | null>(null);

  const resolvedId = editingId || customId.trim() || (name.trim() ? slugifyId(name) : 'char_moi');

  const computedConsistencyPrompt = useMemo(
    () =>
      buildCharacterConsistencyPrompt({
        id: resolvedId,
        name: name.trim() || 'Nhân vật mới',
        roleType,
        appearance,
        faceDetails,
        hairStyle,
        outfit,
        signatureColor,
        expressionStyle,
        styleTag,
      }),
    [resolvedId, name, roleType, appearance, faceDetails, hairStyle, outfit, signatureColor, expressionStyle, styleTag],
  );

  const resetForm = () => {
    setEditingId(null);
    setCustomId('');
    setName('');
    setRoleType('teacher');
    setAppearance('');
    setFaceDetails('');
    setHairStyle('');
    setOutfit('');
    setSignatureColor('#3B82F6');
    setPersonality('');
    setExpressionStyle('');
    setStyleTag('3D Pixar-inspired Vietnamese EdTech');
    setVoicePreset('Kore');
    setAvatarUrl('');
    setReferenceSheetUrl('');
    setManualConsistencyPrompt('');
  };

  const loadForEdit = (c: AICharacter, cloneAsNew = false) => {
    if (cloneAsNew) {
      setEditingId(null);
      setCustomId(slugifyId(`${c.name} ban sao`));
      setName(`${c.name} (Bản sao)`);
    } else {
      setEditingId(c.id);
      setCustomId(c.id);
      setName(c.name);
    }
    setRoleType(c.roleType);
    setAppearance(c.appearance);
    setFaceDetails(c.faceDetails || '');
    setHairStyle(c.hairStyle || '');
    setOutfit(c.outfit);
    setSignatureColor(c.signatureColor || '#3B82F6');
    setPersonality(c.personality || '');
    setExpressionStyle(c.expressionStyle || '');
    setStyleTag(c.styleTag || '3D Pixar-inspired Vietnamese EdTech');
    setVoicePreset(c.voicePreset);
    setAvatarUrl(c.avatarUrl || '');
    setReferenceSheetUrl(c.referenceSheetUrl || '');
    setManualConsistencyPrompt(c.consistencyPrompt || '');
    setNotice(
      cloneAsNew
        ? `Đang nhân bản từ "${c.name}". Bạn có thể tùy chỉnh ngoại hình và lưu với Character ID mới.`
        : `Đang chỉnh sửa Character ID "${c.id}" — mọi cảnh gắn ID này sẽ tự động đồng bộ ngoại hình mới.`,
    );
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadSvgSheet = (c: AICharacter) => {
    const svg = buildReferenceCardSvg(c);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${c.id}_reference_sheet.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateReferenceSheet = async () => {
    if (!name.trim() || !appearance.trim()) {
      setNotice('Vui lòng nhập Tên và Ngoại hình nhân vật trước khi tạo Character Reference Sheet AI.');
      return;
    }
    setGenerating(true);
    setNotice('');
    try {
      const prompt = `Character turnaround reference sheet of ${name}, ${appearance}, face: ${faceDetails || 'warm approachable educational expression'}, hair: ${hairStyle || 'neat dark hair'}, outfit: ${outfit || 'smart school attire'}, signature palette ${signatureColor}, art style: ${styleTag}`;
      const res = await generateSceneImageApi({
        mode: 'character_sheet',
        prompt,
        aspectRatio: '16:9',
        characters: [
          {
            id: resolvedId,
            name: name.trim(),
            roleType,
            appearance: appearance.trim(),
            faceDetails: faceDetails.trim(),
            hairStyle: hairStyle.trim(),
            outfit: outfit.trim(),
            signatureColor,
            expressionStyle: expressionStyle.trim(),
            consistencyPrompt: manualConsistencyPrompt.trim() || computedConsistencyPrompt,
            styleTag,
            avatarUrl: avatarUrl || undefined,
          },
        ],
        negativePrompt: 'text, letters, names, labels, numbers, math formulas, multiple unrelated characters, watermark',
      });
      if (res.available && res.imageUrl) {
        setReferenceSheetUrl(res.imageUrl);
        if (!avatarUrl) setAvatarUrl(res.imageUrl);
        setNotice(
          `Đã tạo Character Reference Sheet AI (${res.modelUsed || 'gemini-image'}) không chứa chữ/công thức.`,
        );
      } else {
        setNotice(
          res.message ||
            'API tạo ảnh AI hiện chưa khả dụng trên khóa hiện tại. Bạn có thể tải ảnh nhân vật lên hoặc lưu Reference Sheet dạng Vector SVG.',
        );
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadCharacterImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'sheet',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice('');
    try {
      const res = await uploadImageFileApi(file);
      if (target === 'avatar') {
        setAvatarUrl(res.imageUrl);
        if (!referenceSheetUrl) setReferenceSheetUrl(res.imageUrl);
      } else {
        setReferenceSheetUrl(res.imageUrl);
        if (!avatarUrl) setAvatarUrl(res.imageUrl);
      }
      setNotice(`Đã tải ảnh tham chiếu "${file.name}" và gắn vào hồ sơ nhân vật.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setNotice('');
    try {
      const finalId = (editingId || customId.trim() || slugifyId(name.trim()))
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 64);

      const finalChar: AICharacter = {
        id: finalId,
        ownerId: 'local',
        name: name.trim(),
        roleType,
        appearance: appearance.trim() || 'Nhân vật giáo dục thân thiện',
        faceDetails: faceDetails.trim() || 'Biểu cảm ấm áp, rõ nét',
        hairStyle: hairStyle.trim() || 'Gọn gàng tự nhiên',
        outfit: outfit.trim() || 'Trang phục học đường thanh lịch',
        signatureColor,
        personality: personality.trim() || 'Nhiệt tình, dễ gần',
        expressionStyle: expressionStyle.trim() || 'Cử chỉ rõ ràng theo lời giảng',
        styleTag: styleTag.trim() || '3D Pixar-inspired Vietnamese EdTech',
        voicePreset,
        avatarUrl: avatarUrl || referenceSheetUrl || '/src/assets/images/char_thay_minh_1797425902154.jpg',
        referenceSheetUrl: referenceSheetUrl || avatarUrl || '',
        consistencyPrompt: manualConsistencyPrompt.trim() || computedConsistencyPrompt,
      };
      await onSaveCharacter(finalChar);
      setNotice(
        editingId
          ? `Đã cập nhật Character ID "${finalId}" và đồng bộ kho nhân vật.`
          : `Đã lưu nhân vật mới với ID "${finalId}". Bạn có thể dùng ID này xuyên suốt mọi cảnh quay.`,
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Character Studio · Hệ thống Character ID & Reference Sheet
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Mỗi nhân vật được lưu bằng một Character ID cố định kèm Character Reference Sheet (khuôn mặt, kiểu tóc, trang phục, bảng màu, biểu cảm và giọng đọc) để Image Engine giữ ngoại hình nhất quán xuyên suốt toàn bộ video.
          </p>
        </div>
        {activeProject && (
          <div className="text-xs text-slate-600 tabular-nums">
            Dự án hiện tại: <strong className="text-slate-900">{activeProject.title}</strong>
          </div>
        )}
      </div>

      {/* Reference Sheets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {characters.map((c) => {
          const isMain = activeProject?.settings.mainCharacterId === c.id;
          const isSide = activeProject?.settings.sideCharacterId === c.id;
          const displayImg = c.referenceSheetUrl || c.avatarUrl || '/src/assets/images/char_thay_minh_1797425902154.jpg';

          return (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
            >
              <div className="flex gap-4 items-start">
                <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-slate-200 bg-slate-100">
                  <img
                    src={displayImg}
                    alt={c.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyId(c.id)}
                      className="inline-flex items-center gap-1 font-mono-math text-[11px] text-slate-500 hover:text-blue-700"
                      title="Sao chép Character ID"
                    >
                      {copiedId === c.id ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {c.id}
                    </button>
                  </div>

                  <div className="text-slate-500 flex flex-wrap items-center gap-1.5">
                    <span>
                      {c.roleType === 'teacher'
                        ? 'Giáo viên'
                        : c.roleType === 'student'
                          ? 'Học sinh'
                          : 'Người dẫn'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Giọng {c.voicePreset}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      Màu
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm border border-slate-200"
                        style={{ backgroundColor: c.signatureColor || '#3B82F6' }}
                      />
                    </span>
                    {(isMain || isSide) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-blue-700">
                          {isMain ? 'Nhân vật chính đang chọn' : 'Nhân vật phụ đang chọn'}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="text-slate-700 line-clamp-1">
                    <strong>Khuôn mặt & Tóc:</strong> {c.faceDetails || c.appearance}
                    {c.hairStyle ? ` · ${c.hairStyle}` : ''}
                  </div>
                  <div className="text-slate-700 line-clamp-1">
                    <strong>Trang phục:</strong> {c.outfit}
                  </div>
                  <div className="text-slate-600 line-clamp-1">
                    <strong>Biểu cảm:</strong> {c.expressionStyle || c.personality}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSheetChar(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" /> Reference Sheet
                  </button>
                  {onAssignCharacter && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAssignCharacter('main', c.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                          isMain
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'text-blue-700 border-blue-200 bg-blue-50/50 hover:bg-blue-50'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" /> {isMain ? 'Đang là NV Chính' : 'Đặt NV Chính'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onAssignCharacter('side', c.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                          isSide
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {isSide ? 'Đang là NV Phụ' : 'Đặt NV Phụ'}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {c.isBuiltin ? (
                    <button
                      type="button"
                      onClick={() => loadForEdit(c, true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" /> Nhân bản
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => loadForEdit(c, false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCharacter(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-rose-600 hover:text-rose-700 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Character Reference Sheet */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-5xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <UserPlus className="w-4 h-4 text-blue-600" />
            <span>
              {editingId
                ? `Chỉnh sửa Character Reference Sheet (${editingId})`
                : 'Tạo Character Reference Sheet & Lưu ID nhân vật mới'}
            </span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Hủy chỉnh sửa (tạo nhân vật mới)
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Character ID cố định</label>
            <input
              type="text"
              value={editingId || customId}
              disabled={Boolean(editingId)}
              onChange={(e) => setCustomId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '_'))}
              placeholder="Tự động (vd: char_co_mai)"
              className="w-full px-3 py-2 text-xs font-mono-math border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tên nhân vật</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Cô Mai"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vai trò</label>
            <select
              value={roleType}
              onChange={(e) => setRoleType(e.target.value as AICharacter['roleType'])}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="teacher">Giáo viên</option>
              <option value="student">Học sinh</option>
              <option value="narrator">Người dẫn chuyện</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Giọng nói</label>
            <select
              value={voicePreset}
              onChange={(e) => setVoicePreset(e.target.value as VoicePreset)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Kore">Kore (Nữ rõ ràng)</option>
              <option value="Zephyr">Zephyr (Nữ trẻ trung)</option>
              <option value="Charon">Charon (Nam trầm ấm)</option>
              <option value="Puck">Puck (Nam năng động)</option>
              <option value="Fenrir">Fenrir (Nam kể chuyện)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Màu đặc trưng</label>
            <input
              type="color"
              value={signatureColor}
              onChange={(e) => setSignatureColor(e.target.value)}
              className="w-full h-9 px-1 py-1 border border-slate-200 rounded-lg bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ngoại hình tổng thể</label>
            <input
              type="text"
              value={appearance}
              onChange={(e) => setAppearance(e.target.value)}
              placeholder="Giáo viên trẻ trung, dáng cân đối..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Khuôn mặt & Ánh mắt</label>
            <input
              type="text"
              value={faceDetails}
              onChange={(e) => setFaceDetails(e.target.value)}
              placeholder="Khuôn mặt thân thiện, đeo kính tròn..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kiểu tóc</label>
            <input
              type="text"
              value={hairStyle}
              onChange={(e) => setHairStyle(e.target.value)}
              placeholder="Tóc đen ngắn gọn gàng..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Trang phục cố định</label>
            <input
              type="text"
              value={outfit}
              onChange={(e) => setOutfit(e.target.value)}
              placeholder="Sơ mi xanh nhạt hoặc áo dài..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cách biểu cảm</label>
            <input
              type="text"
              value={expressionStyle}
              onChange={(e) => setExpressionStyle(e.target.value)}
              placeholder="Chỉ tay vào bảng, gật đầu khích lệ..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phong cách nét vẽ chuẩn</label>
            <input
              type="text"
              value={styleTag}
              onChange={(e) => setStyleTag(e.target.value)}
              placeholder="3D Pixar-inspired Vietnamese EdTech"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {/* Visual Reference Preview & Upload */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Ảnh Character Reference Sheet</span>
              <span className="font-mono-math text-[11px] text-slate-500">Không chứa chữ/công thức</span>
            </div>
            <div className="aspect-video bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center border border-slate-800">
              {referenceSheetUrl || avatarUrl ? (
                <img
                  src={referenceSheetUrl || avatarUrl}
                  alt={name || 'Reference preview'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center px-4 text-xs text-slate-400">
                  Chưa có ảnh tham chiếu. Nhấn "Tạo Reference Sheet AI" hoặc tải ảnh chân dung lên.
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Consistency Prompt Lock (tự động gắn vào mọi cảnh có ID "{resolvedId}")
            </label>
            <textarea
              rows={3}
              value={manualConsistencyPrompt || computedConsistencyPrompt}
              onChange={(e) => setManualConsistencyPrompt(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono-math border border-slate-200 rounded-lg bg-slate-50"
            />
            <p className="text-[11px] text-slate-500">
              Khi tạo ảnh từng cảnh trong Scene Studio, Image Engine sẽ gửi kèm ảnh Reference Sheet (nếu có) cùng chuỗi khóa nhân vật này và cấm mô hình AI tự vẽ chữ/công thức toán học lên ảnh.
            </p>
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleGenerateReferenceSheet}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Tạo Reference Sheet AI
          </button>

          <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Tải ảnh tham chiếu lên
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleUploadCharacterImage(e, 'sheet')}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saving ? 'Đang lưu...' : editingId ? 'Cập nhật nhân vật' : 'Lưu ID nhân vật'}
          </button>
        </div>
      </form>

      {/* Reference Sheet Modal Viewer */}
      {sheetChar && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Character Reference Sheet · {sheetChar.name}
                </h2>
                <div className="text-xs font-mono-math text-slate-500">
                  Character ID: {sheetChar.id} · Voice: {sheetChar.voicePreset}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetChar(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 space-y-2">
                <div className="aspect-square bg-slate-900 rounded-xl overflow-hidden border border-slate-200">
                  <img
                    src={
                      sheetChar.referenceSheetUrl ||
                      sheetChar.avatarUrl ||
                      '/src/assets/images/char_thay_minh_1797425902154.jpg'
                    }
                    alt={sheetChar.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-600">Màu nhận diện:</span>
                  <span className="inline-flex items-center gap-1.5 font-mono-math">
                    <span
                      className="w-4 h-4 rounded border border-slate-200"
                      style={{ backgroundColor: sheetChar.signatureColor || '#3B82F6' }}
                    />
                    {sheetChar.signatureColor || '#3B82F6'}
                  </span>
                </div>
              </div>

              <div className="md:col-span-7 space-y-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                  <div><strong>Ngoại hình:</strong> {sheetChar.appearance}</div>
                  <div><strong>Khuôn mặt:</strong> {sheetChar.faceDetails || 'Thân thiện, rõ nét'}</div>
                  <div><strong>Kiểu tóc:</strong> {sheetChar.hairStyle || 'Gọn gàng'}</div>
                  <div><strong>Trang phục cố định:</strong> {sheetChar.outfit}</div>
                  <div><strong>Biểu cảm đặc trưng:</strong> {sheetChar.expressionStyle || sheetChar.personality}</div>
                  <div><strong>Nét vẽ chuẩn:</strong> {sheetChar.styleTag || '3D Stylized Vietnamese EdTech'}</div>
                </div>

                <div className="p-3 bg-indigo-50/60 rounded-lg border border-indigo-100 space-y-1">
                  <div className="font-semibold text-indigo-900">Consistency Prompt Lock</div>
                  <p className="font-mono-math text-[11px] text-slate-700 break-words">
                    {sheetChar.consistencyPrompt || buildCharacterConsistencyPrompt(sheetChar)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleDownloadSvgSheet(sheetChar)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Tải Vector Reference Sheet (SVG)
              </button>
              <button
                type="button"
                onClick={() => handleCopyId(sheetChar.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Copy className="w-3.5 h-3.5" /> Sao chép ID: {sheetChar.id}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
