import fs from 'fs';
import { createDirectorInteraction } from '../providers/geminiClient.ts';
import { sanitizeFilename } from '../storage/mediaStore.ts';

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

export async function runQualityControlCheck(params: {
  title: string;
  rawContent: string;
  aspectRatio: '16:9' | '9:16';
  targetDurationSec: number;
  languageMode: 'vi' | 'en' | 'bilingual';
  scenes: Array<{
    id: string;
    stage: string;
    title: string;
    durationSec: number;
    dialogue: string;
    dialogueEn?: string;
    mathFormula?: string;
    imageUrl?: string;
    audioUrl?: string;
    audioDurationSec?: number;
  }>;
}): Promise<QualityReport> {
  const issues: QualityIssue[] = [];

  if (!params.scenes || params.scenes.length === 0) {
    issues.push({
      id: 'qc_no_scenes',
      pillar: 'video',
      severity: 'critical',
      message: 'Chưa có cảnh nào trong kịch bản.',
      suggestion: 'Hãy quay lại Script Studio để AI Director tạo phân cảnh.',
    });
  }

  let totalDur = 0;

  // Deterministic Audio & Video & Visual structural checks
  params.scenes.forEach((scene, idx) => {
    totalDur += Number(scene.durationSec) || 0;

    if (!scene.dialogue || scene.dialogue.trim().length < 4) {
      issues.push({
        id: `qc_empty_dialogue_${idx}`,
        pillar: 'audio',
        severity: 'critical',
        sceneId: scene.id,
        sceneIndex: idx,
        message: `Cảnh ${idx + 1} (${scene.stage}) đang thiếu lời thoại.`,
        suggestion: 'Nhập lời thoại ngắn gọn, rõ ràng cho cảnh này.',
      });
    }

    if (params.languageMode === 'bilingual' && (!scene.dialogueEn || scene.dialogueEn.trim().length < 4)) {
      issues.push({
        id: `qc_missing_en_${idx}`,
        pillar: 'audio',
        severity: 'critical',
        sceneId: scene.id,
        sceneIndex: idx,
        message: `Cảnh ${idx + 1} thiếu bản dịch tiếng Anh ở chế độ Song ngữ.`,
        suggestion: 'Bổ sung lời thoại tiếng Anh trong Script Studio hoặc Voice Studio.',
      });
    }

    // Check real audio WAV exists on disk
    if (!scene.audioUrl) {
      issues.push({
        id: `qc_no_audio_${idx}`,
        pillar: 'audio',
        severity: 'critical',
        sceneId: scene.id,
        sceneIndex: idx,
        message: `Cảnh ${idx + 1} (${scene.stage}) chưa có tệp giọng đọc.`,
        suggestion: 'Nhấn "Tạo giọng đọc" cho cảnh này trong Voice Studio trước khi xuất video.',
      });
    } else if (scene.audioUrl.startsWith('/api/media/')) {
      const fileName = scene.audioUrl.replace('/api/media/', '');
      const resolved = sanitizeFilename(fileName);
      if (!resolved || !fs.existsSync(resolved)) {
        issues.push({
          id: `qc_missing_wav_${idx}`,
          pillar: 'audio',
          severity: 'critical',
          sceneId: scene.id,
          sceneIndex: idx,
          message: `Tệp âm thanh của cảnh ${idx + 1} không tồn tại trên máy chủ.`,
          suggestion: 'Tạo lại giọng đọc cho cảnh này.',
        });
      } else if (scene.audioDurationSec && scene.audioDurationSec > scene.durationSec + 0.3) {
        issues.push({
          id: `qc_audio_overflow_${idx}`,
          pillar: 'audio',
          severity: 'warning',
          sceneId: scene.id,
          sceneIndex: idx,
          message: `Giọng đọc cảnh ${idx + 1} (${scene.audioDurationSec}s) dài hơn thời lượng cảnh (${scene.durationSec}s).`,
          suggestion: 'Tăng thời lượng cảnh hoặc tăng tốc độ đọc nhẹ.',
        });
      }
    }

    if (!scene.imageUrl) {
      issues.push({
        id: `qc_no_bg_${idx}`,
        pillar: 'visual',
        severity: 'warning',
        sceneId: scene.id,
        sceneIndex: idx,
        message: `Cảnh ${idx + 1} chưa có ảnh nền riêng (sẽ dùng nền lớp học mặc định).`,
        suggestion: 'Tạo ảnh AI hoặc tải ảnh minh họa trong Scene Studio.',
      });
    }
  });

  if (totalDur > 0 && Math.abs(totalDur - params.targetDurationSec) > 45) {
    issues.push({
      id: 'qc_duration_drift',
      pillar: 'video',
      severity: 'warning',
      message: `Tổng thời lượng (${Math.round(totalDur)}s) chênh lệch đáng kể so với mục tiêu (${params.targetDurationSec}s).`,
      suggestion: 'Điều chỉnh thời lượng từng cảnh trên Timeline nếu cần.',
    });
  }

  // AI Knowledge Audit against source material
  if (params.scenes.length > 0 && params.rawContent.trim().length > 0) {
    try {
      const { interaction } = await createDirectorInteraction({
        system_instruction: `Bạn là chuyên gia kiểm định chất lượng kiến thức Toán THCS.
Hãy đối chiếu các công thức và lời thoại trong các cảnh với tài liệu gốc.
Chỉ báo lỗi nếu thực sự phát hiện công thức toán sai, sai điều kiện xác định hoặc mâu thuẫn với sách giáo khoa.`,
        input: JSON.stringify({
          title: params.title,
          sourceContent: params.rawContent.slice(0, 6000),
          scenes: params.scenes.map((s, idx) => ({
            index: idx,
            id: s.id,
            stage: s.stage,
            dialogue: s.dialogue,
            mathFormula: s.mathFormula,
          })),
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              knowledgeIssues: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sceneIndex: { type: 'integer' },
                    severity: { type: 'string', enum: ['critical', 'warning'] },
                    message: { type: 'string' },
                    suggestion: { type: 'string' },
                  },
                  required: ['sceneIndex', 'severity', 'message', 'suggestion'],
                },
              },
              summary: { type: 'string' },
            },
            required: ['knowledgeIssues', 'summary'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"knowledgeIssues":[],"summary":""}');
      if (Array.isArray(parsed.knowledgeIssues)) {
        for (const k of parsed.knowledgeIssues) {
          const targetScene = params.scenes[k.sceneIndex];
          issues.push({
            id: `qc_math_${k.sceneIndex}_${Date.now()}`,
            pillar: 'knowledge',
            severity: k.severity === 'critical' ? 'critical' : 'warning',
            sceneId: targetScene?.id,
            sceneIndex: k.sceneIndex,
            message: k.message,
            suggestion: k.suggestion,
          });
        }
      }
    } catch {
      issues.push({
        id: 'qc_ai_skip',
        pillar: 'knowledge',
        severity: 'warning',
        message: 'Không thể chạy kiểm tra kiến thức AI tự động lúc này, đã hoàn tất kiểm tra kỹ thuật âm thanh & hình ảnh.',
        suggestion: 'Giáo viên vui lòng rà soát nhanh công thức trước khi xuất.',
      });
    }
  }

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    checkedAt: Date.now(),
    passed: criticalCount === 0,
    criticalCount,
    warningCount,
    summary:
      criticalCount === 0
        ? 'Đạt chuẩn kiểm định chất lượng. Video sẵn sàng kết xuất MP4!'
        : `Phát hiện ${criticalCount} lỗi nghiêm trọng cần xử lý trước khi xuất bản.`,
    issues,
  };
}
