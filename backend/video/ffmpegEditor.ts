import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { MEDIA_DIR, sanitizeFilename } from '../storage/mediaStore.ts';

const execFileAsync = promisify(execFile);

export interface EditorSceneInput {
  id: string;
  stage: string;
  durationSec: number;
  frameDataUrl: string;
  audioUrl?: string;
  veoVideoUrl?: string;
  subtitleVi: string;
  subtitleEn?: string;
  motionEffect?: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right';
}

export interface EditorRenderRequest {
  scenes: EditorSceneInput[];
  aspectRatio: '16:9' | '9:16';
  resolution: '720p' | '1080p';
  includeSubtitles: boolean;
  includeMusic: boolean;
  musicTheme?: 'calm_study' | 'bright_discovery' | 'minimal_piano';
  bgmVolume?: number; // 0.02 - 0.25
  voiceVolume?: number; // 0.5 - 1.5
  languageMode: 'vi' | 'en' | 'bilingual';
  bilingualOrder?: 'en_first' | 'vi_first';
  introFrameDataUrl?: string;
  outroFrameDataUrl?: string;
  watermarkText?: string;
}

function formatSrtTimestamp(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const hours = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function wrapSrtText(text: string, maxCharsPerLine: number): string {
  const clean = text.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length > maxCharsPerLine && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join('\n');
}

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

export async function verifyRenderedMp4(params: {
  videoUrl: string;
  expectedAspectRatio?: '16:9' | '9:16';
  expectedDurationSec?: number;
}): Promise<Mp4VerificationReport> {
  const rawName = decodeURIComponent(
    String(params.videoUrl || '')
      .replace('/api/media/', '')
      .split('?')[0],
  );
  const filePath = sanitizeFilename(rawName);
  const exists = Boolean(filePath && fs.existsSync(filePath));

  if (!exists || !filePath) {
    return {
      videoUrl: params.videoUrl,
      fileName: rawName,
      exists: false,
      playable: false,
      downloadable: false,
      fileSizeBytes: 0,
      videoCodec: 'none',
      audioCodec: 'none',
      isH264Aac: false,
      width: 0,
      height: 0,
      fps: 0,
      aspectRatioActual: 'unknown',
      aspectRatioMatch: false,
      durationSec: 0,
      videoDurationSec: 0,
      audioDurationSec: 0,
      avDriftSec: 0,
      avSynced: false,
      expectedDurationSec: params.expectedDurationSec,
      durationMatch: false,
      hasAudioStream: false,
      hasVideoStream: false,
      summary: 'Không tìm thấy tệp MP4 trên máy chủ.',
    };
  }

  const stat = fs.statSync(filePath);
  const fileSizeBytes = stat.size;

  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 15_000 },
  );

  const parsed = JSON.parse(stdout || '{}') as {
    format?: { duration?: string; size?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      duration?: string;
    }>;
  };

  const streams = parsed.streams || [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');

  const hasVideoStream = Boolean(vStream);
  const hasAudioStream = Boolean(aStream);
  const videoCodec = vStream?.codec_name || 'none';
  const audioCodec = aStream?.codec_name || 'none';
  const isH264Aac = videoCodec === 'h264' && audioCodec === 'aac';

  const width = Number(vStream?.width || 0);
  const height = Number(vStream?.height || 0);
  let fps = 0;
  if (vStream?.r_frame_rate && vStream.r_frame_rate.includes('/')) {
    const [num, den] = vStream.r_frame_rate.split('/').map(Number);
    if (den > 0) fps = Math.round((num / den) * 10) / 10;
  }

  const ratio = height > 0 ? width / height : 0;
  const aspectRatioActual =
    Math.abs(ratio - 16 / 9) < 0.05
      ? '16:9'
      : Math.abs(ratio - 9 / 16) < 0.05
        ? '9:16'
        : width > 0 && height > 0
          ? `${width}:${height}`
          : 'unknown';

  const aspectRatioMatch = params.expectedAspectRatio
    ? aspectRatioActual === params.expectedAspectRatio
    : aspectRatioActual === '16:9' || aspectRatioActual === '9:16';

  const durationSec = Math.round(Number(parsed.format?.duration || 0) * 100) / 100;
  const videoDurationSec = Math.round(Number(vStream?.duration || durationSec) * 100) / 100;
  const audioDurationSec = Math.round(Number(aStream?.duration || durationSec) * 100) / 100;
  const avDriftSec = Math.round(Math.abs(videoDurationSec - audioDurationSec) * 100) / 100;
  const avSynced = hasVideoStream && hasAudioStream && avDriftSec <= 0.35;

  const durationMatch =
    typeof params.expectedDurationSec === 'number' && params.expectedDurationSec > 0
      ? Math.abs(durationSec - params.expectedDurationSec) <= 0.7
      : durationSec > 0;

  const playable = exists && fileSizeBytes > 1024 && isH264Aac && durationSec > 0;
  const downloadable = exists && fileSizeBytes > 1024;

  const issues: string[] = [];
  if (!isH264Aac) issues.push(`codec ${videoCodec}/${audioCodec} chưa chuẩn H.264/AAC`);
  if (!avSynced) issues.push(`độ lệch A/V ${avDriftSec}s`);
  if (!aspectRatioMatch) issues.push(`tỷ lệ khung hình ${aspectRatioActual}`);
  if (!durationMatch) issues.push(`thời lượng thực ${durationSec}s`);

  const summary =
    issues.length === 0
      ? `MP4 đạt chuẩn H.264/AAC · ${width}×${height} (${aspectRatioActual}) · ${fps}fps · ${durationSec}s · Lệch A/V ${avDriftSec}s · Sẵn sàng phát & tải xuống.`
      : `Cảnh báo kiểm tra MP4: ${issues.join(', ')}.`;

  return {
    videoUrl: params.videoUrl,
    fileName: rawName,
    exists,
    playable,
    downloadable,
    fileSizeBytes,
    videoCodec,
    audioCodec,
    isH264Aac,
    width,
    height,
    fps,
    aspectRatioActual,
    aspectRatioMatch,
    durationSec,
    videoDurationSec,
    audioDurationSec,
    avDriftSec,
    avSynced,
    expectedDurationSec: params.expectedDurationSec,
    durationMatch,
    hasAudioStream,
    hasVideoStream,
    summary,
  };
}

function getZoompanFilter(
  effect: string,
  width: number,
  height: number,
  fps: number,
  totalFrames: number,
): string {
  const size = `${width}x${height}`;
  // Scale source up slightly for smooth subpixel Ken Burns motion
  const sw = Math.round(width * 1.4);
  const sh = Math.round(height * 1.4);
  switch (effect) {
    case 'zoom_out':
      return `scale=${sw}:${sh},zoompan=z='max(1.0,1.14-0.14*(on/${totalFrames}))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${size}:fps=${fps}`;
    case 'pan_left':
      return `scale=${sw}:${sh},zoompan=z='1.10':x='(iw-iw/zoom)*(1-on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${size}:fps=${fps}`;
    case 'pan_right':
      return `scale=${sw}:${sh},zoompan=z='1.10':x='(iw-iw/zoom)*(on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${size}:fps=${fps}`;
    case 'zoom_in':
    default:
      return `scale=${sw}:${sh},zoompan=z='min(1.14,1.0+0.14*(on/${totalFrames}))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${size}:fps=${fps}`;
  }
}

function getBgmExpression(theme: string | undefined): string {
  if (theme === 'bright_discovery') {
    return '0.16*sin(2*PI*293.66*t)+0.13*sin(2*PI*369.99*t)+0.11*sin(2*PI*440.00*t)+0.09*sin(2*PI*554.37*t)';
  }
  if (theme === 'minimal_piano') {
    return '0.18*sin(2*PI*220.00*t)*exp(-0.2*mod(t,2))+0.14*sin(2*PI*329.63*t)';
  }
  return '0.18*sin(2*PI*261.63*t)+0.14*sin(2*PI*329.63*t)+0.12*sin(2*PI*392.00*t)+0.10*sin(2*PI*493.88*t)';
}

export async function renderProjectMp4(
  req: EditorRenderRequest,
  onProgress?: (label: string) => void,
): Promise<{
  videoUrl: string;
  durationSec: number;
  renderMode: 'veo_ai' | 'hybrid' | 'animated_video';
  resolution: string;
  verification: Mp4VerificationReport;
}> {
  if (!req.scenes || req.scenes.length === 0) {
    throw new Error('Chưa có cảnh nào để kết xuất video.');
  }

  const is1080 = req.resolution === '1080p';
  const width = req.aspectRatio === '9:16' ? (is1080 ? 1080 : 720) : is1080 ? 1920 : 1280;
  const height = req.aspectRatio === '9:16' ? (is1080 ? 1920 : 1280) : is1080 ? 1080 : 720;
  const fps = 24;

  const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const jobDir = path.resolve(MEDIA_DIR, jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  const sceneClips: string[] = [];
  const srtEntries: string[] = [];
  let cursorTime = 0;
  let veoCount = 0;
  let animatedCount = 0;

  const voiceVol = Math.max(0.4, Math.min(1.6, Number(req.voiceVolume) || 1.0));
  const bgmVol = Math.max(0.02, Math.min(0.25, Number(req.bgmVolume) || 0.06));

  try {
    // Optional 3s Intro card
    if (req.introFrameDataUrl && req.introFrameDataUrl.startsWith('data:image/png;base64,')) {
      const introImg = path.resolve(jobDir, 'intro.png');
      const introClip = path.resolve(jobDir, 'intro.mp4');
      fs.writeFileSync(
        introImg,
        Buffer.from(req.introFrameDataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'),
      );
      const dur = 3;
      const zp = getZoompanFilter('zoom_in', width, height, fps, dur * fps);
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loop',
          '1',
          '-i',
          introImg,
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-filter_complex',
          `[0:v]${zp},fade=t=in:st=0:d=0.6,format=yuv420p[v]`,
          '-map',
          '[v]',
          '-map',
          '1:a',
          '-t',
          String(dur),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          introClip,
        ],
        { timeout: 60_000 },
      );
      sceneClips.push(introClip);
      cursorTime += dur;
    }

    // Main scenes
    for (let i = 0; i < req.scenes.length; i++) {
      onProgress?.(`Đang kết xuất cảnh ${i + 1}/${req.scenes.length}...`);
      const scene = req.scenes[i];
      const dur = Math.max(2.5, Math.min(45, Number(scene.durationSec) || 6));
      const totalFrames = Math.round(dur * fps);
      const clipPath = path.resolve(jobDir, `scene_${i}.mp4`);

      let audioFilePath: string | null = null;
      if (scene.audioUrl && scene.audioUrl.startsWith('/api/media/')) {
        const resolved = sanitizeFilename(scene.audioUrl.replace('/api/media/', ''));
        if (resolved && fs.existsSync(resolved)) audioFilePath = resolved;
      }

      let veoFilePath: string | null = null;
      if (scene.veoVideoUrl && scene.veoVideoUrl.startsWith('/api/media/')) {
        const resolved = sanitizeFilename(scene.veoVideoUrl.replace('/api/media/', ''));
        if (resolved && fs.existsSync(resolved)) veoFilePath = resolved;
      }

      const effects: Array<'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right'> = [
        'zoom_in',
        'pan_right',
        'zoom_out',
        'pan_left',
      ];
      const effect = scene.motionEffect || effects[i % effects.length];

      if (veoFilePath) {
        veoCount++;
        const args = ['-y', '-i', veoFilePath];
        if (audioFilePath) {
          args.push(
            '-i',
            audioFilePath,
            '-filter_complex',
            `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},tpad=stop_mode=clone:stop_duration=30,fps=${fps},setpts=PTS-STARTPTS[v];[1:a]volume=${voiceVol},aresample=44100,aformat=channel_layouts=stereo,atrim=0:${dur},asetpts=PTS-STARTPTS,apad=whole_dur=${dur}[a]`,
            '-map',
            '[v]',
            '-map',
            '[a]',
          );
        } else {
          args.push(
            '-f',
            'lavfi',
            '-i',
            'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-filter_complex',
            `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},tpad=stop_mode=clone:stop_duration=30,fps=${fps},setpts=PTS-STARTPTS[v]`,
            '-map',
            '[v]',
            '-map',
            '1:a',
          );
        }
        args.push(
          '-t',
          String(dur),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          clipPath,
        );
        await execFileAsync('ffmpeg', args, { timeout: 60_000 });
      } else {
        animatedCount++;
        const match = scene.frameDataUrl.match(/^data:image\/png;base64,(.+)$/);
        if (!match) {
          throw new Error(`Khung hình cảnh ${i + 1} không hợp lệ.`);
        }
        const imgPath = path.resolve(jobDir, `frame_${i}.png`);
        fs.writeFileSync(imgPath, Buffer.from(match[1], 'base64'));

        const zp = getZoompanFilter(effect, width, height, fps, totalFrames);
        const args = ['-y', '-loop', '1', '-i', imgPath];
        if (audioFilePath) {
          args.push(
            '-i',
            audioFilePath,
            '-filter_complex',
            `[0:v]${zp},format=yuv420p[v];[1:a]volume=${voiceVol},aresample=44100,aformat=channel_layouts=stereo,atrim=0:${dur},asetpts=PTS-STARTPTS,apad=whole_dur=${dur}[a]`,
            '-map',
            '[v]',
            '-map',
            '[a]',
          );
        } else {
          args.push(
            '-f',
            'lavfi',
            '-i',
            'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-filter_complex',
            `[0:v]${zp},format=yuv420p[v]`,
            '-map',
            '[v]',
            '-map',
            '1:a',
          );
        }
        args.push(
          '-t',
          String(dur),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          clipPath,
        );
        await execFileAsync('ffmpeg', args, { timeout: 60_000 });
      }

      sceneClips.push(clipPath);

      const startTime = formatSrtTimestamp(cursorTime + 0.15);
      const endTime = formatSrtTimestamp(cursorTime + dur - 0.15);
      const maxChars = req.aspectRatio === '9:16' ? 32 : 54;
      const viWrapped = wrapSrtText(scene.subtitleVi || '', maxChars);
      const enWrapped = wrapSrtText(scene.subtitleEn || '', maxChars);
      const line =
        req.languageMode === 'bilingual' && enWrapped
          ? req.bilingualOrder === 'vi_first'
            ? `${viWrapped}\n${enWrapped}`
            : `${enWrapped}\n${viWrapped}`
          : req.languageMode === 'en' && enWrapped
            ? enWrapped
            : viWrapped;

      if (line.trim()) {
        srtEntries.push(`${srtEntries.length + 1}\n${startTime} --> ${endTime}\n${line.trim()}\n`);
      }

      cursorTime += dur;
    }

    // Optional 3s Outro card
    if (req.outroFrameDataUrl && req.outroFrameDataUrl.startsWith('data:image/png;base64,')) {
      const outroImg = path.resolve(jobDir, 'outro.png');
      const outroClip = path.resolve(jobDir, 'outro.mp4');
      fs.writeFileSync(
        outroImg,
        Buffer.from(req.outroFrameDataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'),
      );
      const dur = 3;
      const zp = getZoompanFilter('zoom_out', width, height, fps, dur * fps);
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loop',
          '1',
          '-i',
          outroImg,
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-filter_complex',
          `[0:v]${zp},fade=t=out:st=2.2:d=0.8,format=yuv420p[v]`,
          '-map',
          '[v]',
          '-map',
          '1:a',
          '-t',
          String(dur),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          outroClip,
        ],
        { timeout: 60_000 },
      );
      sceneClips.push(outroClip);
      cursorTime += dur;
    }

    // Concat all clips
    onProgress?.('Đang nối các cảnh và đồng bộ dòng thời gian...');
    const concatListPath = path.resolve(jobDir, 'concat.txt');
    fs.writeFileSync(
      concatListPath,
      sceneClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
    );

    const rawMergedPath = path.resolve(jobDir, 'merged.mp4');
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-ar',
        '44100',
        '-ac',
        '2',
        rawMergedPath,
      ],
      { timeout: 120_000 },
    );

    const finalFileName = `video_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`;
    const finalOutputPath = path.resolve(MEDIA_DIR, finalFileName);

    const srtPath = path.resolve(jobDir, 'subtitles.srt');
    const hasSubtitles = req.includeSubtitles && srtEntries.length > 0;
    if (hasSubtitles) {
      fs.writeFileSync(srtPath, srtEntries.join('\n'), 'utf-8');
    }

    const watermark = (req.watermarkText || '').replace(/[':]/g, '').trim().slice(0, 40);
    const hasWatermark = watermark.length > 0;

    if (req.includeMusic || hasSubtitles || hasWatermark) {
      onProgress?.('Đang ghép phụ đề, nhạc nền và đóng gói MP4...');
      const args = ['-y', '-i', rawMergedPath];
      const filterParts: string[] = [];
      let vLabel = '0:v';

      if (hasSubtitles) {
        const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
        const fontSize = req.aspectRatio === '9:16' ? 15 : 18;
        filterParts.push(
          `[${vLabel}]subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=${fontSize},PrimaryColour=&H00FFFFFF,BackColour=&H990F172A,BorderStyle=4,Outline=1,Shadow=0,MarginV=24'[vsub]`,
        );
        vLabel = 'vsub';
      }

      if (hasWatermark) {
        filterParts.push(
          `[${vLabel}]drawtext=text='${watermark}':x=w-tw-24:y=24:fontsize=18:fontcolor=white@0.65:box=1:boxcolor=black@0.35:boxborderw=6[vwm]`,
        );
        vLabel = 'vwm';
      }

      if (req.includeMusic) {
        const fadeOutStart = Math.max(1, cursorTime - 2.2);
        args.push(
          '-f',
          'lavfi',
          '-i',
          `aevalsrc='${getBgmExpression(req.musicTheme)}':s=44100:d=${cursorTime}`,
        );
        filterParts.push(
          `[1:a]lowpass=f=680,afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOutStart.toFixed(1)}:d=2.0,volume=${bgmVol}[bgm];[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        );
      }

      if (filterParts.length > 0) {
        args.push('-filter_complex', filterParts.join(';'));
      }
      args.push('-map', vLabel === '0:v' ? '0:v' : `[${vLabel}]`);
      args.push('-map', req.includeMusic ? '[aout]' : '0:a');
      args.push(
        '-c:v',
        'libx264',
        '-profile:v',
        'main',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        finalOutputPath,
      );
      await execFileAsync('ffmpeg', args, { timeout: 150_000 });
    } else {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', rawMergedPath, '-c', 'copy', '-movflags', '+faststart', finalOutputPath],
        { timeout: 60_000 },
      );
    }

    onProgress?.('Đang kiểm tra H.264/AAC & đồng bộ âm thanh bằng ffprobe...');
    const expectedDurationSec = Math.round(cursorTime * 10) / 10;
    const videoUrl = `/api/media/${finalFileName}`;
    const verification = await verifyRenderedMp4({
      videoUrl,
      expectedAspectRatio: req.aspectRatio,
      expectedDurationSec,
    });

    const renderMode =
      veoCount > 0 && animatedCount === 0
        ? 'veo_ai'
        : veoCount > 0
          ? 'hybrid'
          : 'animated_video';

    return {
      videoUrl,
      durationSec: verification.durationSec || expectedDurationSec,
      renderMode,
      resolution: `${width}x${height}`,
      verification,
    };
  } finally {
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}
