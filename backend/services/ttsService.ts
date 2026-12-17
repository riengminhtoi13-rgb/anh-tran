import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { audioAi, parseGeminiError, withTransientRetry } from '../providers/geminiClient.ts';
import { MEDIA_DIR } from '../storage/mediaStore.ts';

const execFileAsync = promisify(execFile);

export function normalizeMathForSpeech(text: string, lang: 'vi' | 'en'): string {
  if (!text) return '';
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, lang === 'vi' ? '$1 phần $2' : '$1 over $2')
    .replace(/\\sqrt\[3\]\{([^}]+)\}/g, lang === 'vi' ? 'căn bậc ba của $1' : 'cube root of $1')
    .replace(/\\sqrt\{([^}]+)\}/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/√\(([^)]+)\)/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/√([a-zA-Z0-9]+)/g, lang === 'vi' ? 'căn bậc hai của $1' : 'square root of $1')
    .replace(/∛([a-zA-Z0-9]+)/g, lang === 'vi' ? 'căn bậc ba của $1' : 'cube root of $1')
    .replace(/\^2/g, lang === 'vi' ? ' bình phương' : ' squared')
    .replace(/²/g, lang === 'vi' ? ' bình phương' : ' squared')
    .replace(/\^3/g, lang === 'vi' ? ' lập phương' : ' cubed')
    .replace(/³/g, lang === 'vi' ? ' lập phương' : ' cubed')
    .replace(/\\pi|π/g, 'pi')
    .replace(/\\alpha|α/g, 'alpha')
    .replace(/\\beta|β/g, 'beta')
    .replace(/\\Delta|Δ/g, 'delta')
    .replace(/\\ge|≥/g, lang === 'vi' ? ' lớn hơn hoặc bằng ' : ' is greater than or equal to ')
    .replace(/\\le|≤/g, lang === 'vi' ? ' nhỏ hơn hoặc bằng ' : ' is less than or equal to ')
    .replace(/\\neq|≠/g, lang === 'vi' ? ' khác ' : ' is not equal to ')
    .replace(/\\approx|≈/g, lang === 'vi' ? ' xấp xỉ ' : ' is approximately ')
    .replace(/\\times|×/g, lang === 'vi' ? ' nhân ' : ' times ')
    .replace(/\\cdot|·/g, lang === 'vi' ? ' nhân ' : ' times ')
    .replace(/\\div|÷/g, lang === 'vi' ? ' chia ' : ' divided by ')
    .replace(/±/g, lang === 'vi' ? ' cộng trừ ' : ' plus or minus ')
    .replace(/∠/g, lang === 'vi' ? 'góc ' : 'angle ')
    .replace(/°/g, lang === 'vi' ? ' độ' : ' degrees')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tang')
    .replace(/\\cot/g, 'cotang')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWavDurationSec(wavBuffer: Buffer): number {
  if (wavBuffer.length < 44) return 4;
  const byteRate = wavBuffer.readUInt32LE(28);
  const dataSize = wavBuffer.length - 44;
  if (byteRate > 0) {
    return Math.max(1.5, Math.round((dataSize / byteRate) * 10) / 10);
  }
  return 4;
}

const EMOTION_STYLE_MAP: Record<string, string> = {
  enthusiastic: 'Energetic, bright, encouraging tone',
  warm: 'Warm, patient, friendly classroom teacher tone',
  curious: 'Inquisitive, lively middle school student tone',
  calm: 'Calm, crisp, measured instructional clarity',
  dramatic: 'Engaging storyteller tone with natural pauses',
  robot: 'Crisp, friendly robotic AI assistant voice',
};

export async function generateSpeechAudio(params: {
  text: string;
  textEn?: string;
  languageMode: 'vi' | 'en' | 'bilingual';
  bilingualOrder?: 'en_first' | 'vi_first';
  voicePreset?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  voiceStyleLabel?: string;
  emotion?: string;
  speakingRate?: number;
  multiSpeaker?: Array<{
    speaker: string;
    text: string;
    voice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
    style?: string;
  }>;
}): Promise<{
  audioUrl: string;
  durationSec: number;
  spokenText: string;
  modelUsed: string;
  usedMultiSpeaker: boolean;
}> {
  const voice = params.voicePreset || 'Kore';
  const rate = Math.max(0.75, Math.min(1.35, Number(params.speakingRate) || 1));

  let spokenText = '';
  if (params.languageMode === 'bilingual' && params.text && params.textEn) {
    const viSpoken = normalizeMathForSpeech(params.text, 'vi');
    const enSpoken = normalizeMathForSpeech(params.textEn, 'en');
    spokenText =
      params.bilingualOrder === 'vi_first' ? `${viSpoken}. ${enSpoken}` : `${enSpoken}. ${viSpoken}`;
  } else if (params.languageMode === 'en') {
    spokenText = normalizeMathForSpeech(params.textEn || params.text, 'en');
  } else {
    spokenText = normalizeMathForSpeech(params.text, 'vi');
  }

  if (!spokenText && params.multiSpeaker && params.multiSpeaker.length > 0) {
    spokenText = params.multiSpeaker
      .map((s) => normalizeMathForSpeech(s.text, params.languageMode === 'en' ? 'en' : 'vi'))
      .join('. ');
  }

  try {
    let wavBuffer: Buffer | null = null;
    let modelUsed = 'gemini-3.8-flash-lite-tts';
    let usedMultiSpeaker = false;

    const isRobotStyle = (params.voiceStyleLabel || '').toLowerCase().includes('robot');
    const emotionPrompt =
      EMOTION_STYLE_MAP[isRobotStyle ? 'robot' : params.emotion || 'warm'] ||
      EMOTION_STYLE_MAP.warm;

    if (params.multiSpeaker && params.multiSpeaker.length >= 2) {
      const speakersConfig = params.multiSpeaker.slice(0, 2).map((s) => ({
        speaker: s.speaker,
        voice: s.voice,
      }));
      const inputBlocks = params.multiSpeaker.slice(0, 2).map((s) => ({
        type: 'text' as const,
        text: `${s.speaker}: ${normalizeMathForSpeech(s.text, params.languageMode === 'en' ? 'en' : 'vi')}`,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker: s.speaker,
            style: `${s.style || emotionPrompt}`,
          },
        ],
      }));

      try {
        const interaction = await withTransientRetry(() =>
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-tts',
            input: inputBlocks,
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: {
                speakers: speakersConfig,
              },
            },
            store: false,
          }),
        );

        const audio = interaction.output_audio;
        if (audio?.data) {
          wavBuffer = Buffer.from(audio.data, 'base64');
          modelUsed = 'gemini-3.8-flash-tts';
          usedMultiSpeaker = true;
        }
      } catch (multiErr) {
        const parsedMulti = parseGeminiError(multiErr);
        if (parsedMulti.code === 'API_KEY_INVALID') {
          throw multiErr;
        }
        // Gracefully fall back to single-speaker gemini-3.8-flash-lite-tts
      }
    }

    if (!wavBuffer) {
      const styleDesc = `${emotionPrompt}. ${params.voiceStyleLabel || 'Clear middle school educational narration'}`;
      const interaction = await withTransientRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: spokenText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: styleDesc,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: params.languageMode === 'en' ? 'en-US' : 'vi-VN',
                voice,
              },
            ],
          },
          store: false,
        }),
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Không nhận được dữ liệu âm thanh từ mô hình TTS.');
      }
      wavBuffer = Buffer.from(audio.data, 'base64');
      modelUsed = 'gemini-3.8-flash-lite-tts';
    }

    const fileName = `tts_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.wav`;
    const targetPath = path.resolve(MEDIA_DIR, fileName);

    if (Math.abs(rate - 1) > 0.04) {
      const rawTmp = path.resolve(MEDIA_DIR, `raw_${fileName}`);
      fs.writeFileSync(rawTmp, wavBuffer);
      try {
        await execFileAsync(
          'ffmpeg',
          ['-y', '-i', rawTmp, '-filter:a', `atempo=${rate.toFixed(2)}`, targetPath],
          { timeout: 15_000 },
        );
        const adjusted = fs.readFileSync(targetPath);
        return {
          audioUrl: `/api/media/${fileName}`,
          durationSec: getWavDurationSec(adjusted),
          spokenText,
          modelUsed,
          usedMultiSpeaker,
        };
      } finally {
        fs.rmSync(rawTmp, { force: true });
      }
    }

    fs.writeFileSync(targetPath, wavBuffer);
    return {
      audioUrl: `/api/media/${fileName}`,
      durationSec: getWavDurationSec(wavBuffer),
      spokenText,
      modelUsed,
      usedMultiSpeaker,
    };
  } catch (err) {
    const parsed = parseGeminiError(err);
    throw new Error(parsed.message);
  }
}
