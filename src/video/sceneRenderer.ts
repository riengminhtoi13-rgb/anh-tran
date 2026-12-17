import {
  DEFAULT_CLASSROOM_BACKDROP,
  VISUAL_STYLE_META,
  type AICharacter,
  type AspectRatio,
  type MathVisualType,
  type SceneItem,
} from '../types/studio';
import { renderLatexToSvgAsync } from '../lib/mathSvg';
import { STUDIO_LOGO_PATH, TEACHER_SIGNATURE } from '../components/StudioLogo';

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMathDiagramOnCanvas(
  ctx: CanvasRenderingContext2D,
  type: MathVisualType,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.strokeStyle = '#60a5fa';
  ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
  ctx.lineWidth = 3;

  if (type === 'square_root') {
    const s = Math.min(w, h) * 0.48;
    ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('S = a²  ⇒  a = √S', cx, cy + 8);
  } else if (type === 'function_graph') {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 28, cy);
    ctx.lineTo(x + w - 28, cy);
    ctx.moveTo(cx, y + 24);
    ctx.lineTo(cx, y + h - 24);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy + 70);
    ctx.lineTo(cx + 120, cy - 80);
    ctx.stroke();

    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.arc(cx, cy - 5, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'circle_geometry') {
    const r = Math.min(w, h) * 0.33;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.strokeStyle = '#a78bfa';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy - r * 0.65);
    ctx.lineTo(cx + r * 0.72, cy - r * 0.65);
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();
  } else if (type === 'trig_right_triangle') {
    const ax = cx - 105;
    const ay = cy + 65;
    const bx = cx + 105;
    const by = cy + 65;
    const topX = cx - 105;
    const topY = cy - 70;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(topX, topY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeRect(ax, ay - 20, 20, 20);
  } else {
    const s = Math.min(w, h) * 0.35;
    const ox = cx - s / 2 - 16;
    const oy = cy - s / 2 + 14;
    const dx = s * 0.45;
    const dy = s * 0.32;
    ctx.strokeRect(ox, oy, s, s);
    ctx.strokeRect(ox + dx, oy - dy, s, s);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + dx, oy - dy);
    ctx.moveTo(ox + s, oy);
    ctx.lineTo(ox + s + dx, oy - dy);
    ctx.moveTo(ox, oy + s);
    ctx.lineTo(ox + dx, oy + s - dy);
    ctx.moveTo(ox + s, oy + s);
    ctx.lineTo(ox + s + dx, oy + s - dy);
    ctx.stroke();
  }

  ctx.restore();
}

export async function renderIntroOrOutroFrame(params: {
  kind: 'intro' | 'outro';
  title: string;
  subtitle: string;
  aspectRatio: AspectRatio;
  resolution: '720p' | '1080p';
}): Promise<string> {
  const is1080 = params.resolution === '1080p';
  const width = params.aspectRatio === '9:16' ? (is1080 ? 1080 : 720) : is1080 ? 1920 : 1280;
  const height = params.aspectRatio === '9:16' ? (is1080 ? 1920 : 1280) : is1080 ? 1080 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e3a8a');
  grad.addColorStop(1, '#4c1d95');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric ring accent
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, Math.min(width, height) * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  const scale = width / 1280;
  const logoImg = await loadImageElement(STUDIO_LOGO_PATH);
  if (logoImg) {
    const r = Math.round(62 * scale);
    const lx = width / 2;
    const ly = height / 2 - Math.round(145 * scale);
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fafafa';
    ctx.fill();
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.stroke();
    ctx.clip();
    const drawSize = r * 4.2;
    ctx.drawImage(logoImg, lx - drawSize / 2, ly - drawSize / 2 - r * 0.04, drawSize, drawSize);
    ctx.restore();
  }

  ctx.fillStyle = '#93c5fd';
  ctx.font = `600 ${Math.round(24 * scale)}px "Be Vietnam Pro", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(
    params.kind === 'intro' ? 'AI MATH VIDEO STUDIO PRO' : 'TỔNG KẾT BÀI HỌC',
    width / 2,
    height / 2 - Math.round(44 * scale),
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(44 * scale)}px "Outfit", "Be Vietnam Pro", sans-serif`;
  const lines = wrapLines(ctx, params.title, width * 0.78);
  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, width / 2, height / 2 + Math.round(18 * scale) + idx * Math.round(54 * scale));
  });

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 ${Math.round(22 * scale)}px "Be Vietnam Pro", sans-serif`;
  ctx.fillText(params.subtitle, width / 2, height / 2 + Math.round(142 * scale));

  ctx.fillStyle = '#bfdbfe';
  ctx.font = `italic 600 ${Math.round(20 * scale)}px "Be Vietnam Pro", sans-serif`;
  ctx.fillText(TEACHER_SIGNATURE, width / 2, height / 2 + Math.round(184 * scale));

  return canvas.toDataURL('image/png');
}

export async function renderSceneFrameDataUrl(params: {
  scene: SceneItem;
  aspectRatio: AspectRatio;
  resolution?: '720p' | '1080p';
  mainCharacter?: AICharacter;
  sideCharacter?: AICharacter;
  lessonTitle: string;
}): Promise<string> {
  const is1080 = params.resolution === '1080p';
  const width = params.aspectRatio === '9:16' ? (is1080 ? 1080 : 720) : is1080 ? 1920 : 1280;
  const height = params.aspectRatio === '9:16' ? (is1080 ? 1920 : 1280) : is1080 ? 1080 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base coordinate system is 1280x720 or 720x1280; scale cleanly for 1080p
  const baseW = params.aspectRatio === '9:16' ? 720 : 1280;
  const scaleFactor = width / baseW;
  ctx.scale(scaleFactor, scaleFactor);

  const vw = baseW;
  const vh = params.aspectRatio === '9:16' ? 1280 : 720;

  const isMotionGraphic = params.scene.visualStyle === 'STYLE_C_MOTION_GRAPHICS';
  const isComic = params.scene.visualStyle === 'STYLE_B_COMIC_ANIMATION';
  const isCinematic = params.scene.visualStyle === 'STYLE_F_CINEMATIC_STORY';

  // 1. Background according to Mixed Visual Style
  if (isMotionGraphic) {
    const grad = ctx.createLinearGradient(0, 0, vw, vh);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < vw; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, vh);
      ctx.stroke();
    }
    for (let gy = 0; gy < vh; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(vw, gy);
      ctx.stroke();
    }
  } else {
    const bgImg = await loadImageElement(params.scene.imageUrl || DEFAULT_CLASSROOM_BACKDROP);
    if (bgImg) {
      const s = Math.max(vw / bgImg.width, vh / bgImg.height);
      const dw = bgImg.width * s;
      const dh = bgImg.height * s;
      ctx.drawImage(bgImg, (vw - dw) / 2, (vh - dh) / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, vw, vh);
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(1, '#312e81');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);
    }

    const scrim = ctx.createLinearGradient(0, 0, 0, vh);
    scrim.addColorStop(0, 'rgba(15, 23, 42, 0.62)');
    scrim.addColorStop(0.5, 'rgba(15, 23, 42, 0.34)');
    scrim.addColorStop(1, 'rgba(15, 23, 42, 0.80)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, vw, vh);
  }

  // Cinematic letterbox bars for Style F
  if (isCinematic && params.aspectRatio === '16:9') {
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, vw, 34);
    ctx.fillRect(0, vh - 34, vw, 34);
  }

  // Comic border frame for Style B
  if (isComic) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, vw - 36, vh - 36);
  }

  // 2. Header context
  const styleShort = VISUAL_STYLE_META[params.scene.visualStyle]?.short || 'Studio';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = '600 22px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(params.lessonTitle, 44, isCinematic ? 68 : 52);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 17px "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    `${params.scene.stage} · ${params.scene.title} · ${styleShort}`,
    44,
    isCinematic ? 94 : 80,
  );

  // 3. Character + Math Graphics Composition
  const charAvatar = await loadImageElement(params.mainCharacter?.avatarUrl || '');
  const sideAvatar = await loadImageElement(params.sideCharacter?.avatarUrl || '');

  if (params.aspectRatio === '16:9') {
    if (charAvatar) {
      ctx.save();
      drawRoundedRect(ctx, 44, 126, 290, 340, 22);
      ctx.clip();
      const s = Math.max(290 / charAvatar.width, 340 / charAvatar.height);
      ctx.drawImage(
        charAvatar,
        44 + (290 - charAvatar.width * s) / 2,
        126,
        charAvatar.width * s,
        charAvatar.height * s,
      );
      ctx.restore();
      ctx.strokeStyle = params.mainCharacter?.signatureColor || 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 44, 126, 290, 340, 22);
      ctx.stroke();
    }

    if (sideAvatar) {
      ctx.save();
      drawRoundedRect(ctx, 255, 356, 112, 112, 18);
      ctx.clip();
      ctx.drawImage(sideAvatar, 255, 356, 112, 112);
      ctx.restore();
      ctx.strokeStyle = params.sideCharacter?.signatureColor || 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 255, 356, 112, 112, 18);
      ctx.stroke();
    }

    drawMathDiagramOnCanvas(ctx, params.scene.mathVisualType, 392, 126, 844, 340);

    // Comic speech bubble OR standard Formula & Caption panel
    drawRoundedRect(ctx, 44, 494, vw - 88, 168, isComic ? 28 : 20);
    ctx.fillStyle = isComic ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.90)';
    ctx.fill();
    ctx.strokeStyle = isComic ? '#0f172a' : 'rgba(129, 140, 248, 0.55)';
    ctx.lineWidth = isComic ? 3 : 1.5;
    ctx.stroke();

    if (params.scene.mathFormula) {
      const svgMath = await renderLatexToSvgAsync(params.scene.mathFormula, {
        color: isComic ? '#1d4ed8' : '#93c5fd',
        displayMode: true,
        targetHeightPx: 44,
        maxWidthPx: vw - 160,
      });
      const mathImg = await loadImageElement(svgMath.dataUrl);
      if (mathImg) {
        ctx.drawImage(
          mathImg,
          vw / 2 - svgMath.widthPx / 2,
          508 + (48 - svgMath.heightPx) / 2,
          svgMath.widthPx,
          svgMath.heightPx,
        );
      }
    }

    if (params.scene.onScreenText) {
      ctx.fillStyle = isComic ? '#0f172a' : '#ffffff';
      ctx.font = '600 24px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      const lines = wrapLines(ctx, params.scene.onScreenText, vw - 160);
      lines.slice(0, 2).forEach((line, idx) => {
        ctx.fillText(line, vw / 2, 592 + idx * 34);
      });
    }
  } else {
    if (charAvatar) {
      ctx.save();
      drawRoundedRect(ctx, 44, 120, 220, 220, 22);
      ctx.clip();
      ctx.drawImage(charAvatar, 44, 120, 220, 220);
      ctx.restore();
    }
    if (sideAvatar) {
      ctx.save();
      drawRoundedRect(ctx, 286, 150, 140, 140, 18);
      ctx.clip();
      ctx.drawImage(sideAvatar, 286, 150, 140, 140);
      ctx.restore();
    }

    drawMathDiagramOnCanvas(ctx, params.scene.mathVisualType, 44, 376, vw - 88, 380);

    drawRoundedRect(ctx, 44, 792, vw - 88, 280, 20);
    ctx.fillStyle = isComic ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.90)';
    ctx.fill();
    ctx.strokeStyle = isComic ? '#0f172a' : 'rgba(129, 140, 248, 0.55)';
    ctx.lineWidth = isComic ? 3 : 1.5;
    ctx.stroke();

    if (params.scene.mathFormula) {
      const svgMath = await renderLatexToSvgAsync(params.scene.mathFormula, {
        color: isComic ? '#1d4ed8' : '#93c5fd',
        displayMode: true,
        targetHeightPx: 42,
        maxWidthPx: vw - 140,
      });
      const mathImg = await loadImageElement(svgMath.dataUrl);
      if (mathImg) {
        ctx.drawImage(
          mathImg,
          vw / 2 - svgMath.widthPx / 2,
          816 + (52 - svgMath.heightPx) / 2,
          svgMath.widthPx,
          svgMath.heightPx,
        );
      }
    }

    if (params.scene.onScreenText) {
      ctx.fillStyle = isComic ? '#0f172a' : '#ffffff';
      ctx.font = '600 26px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      const lines = wrapLines(ctx, params.scene.onScreenText, vw - 140);
      lines.slice(0, 4).forEach((line, idx) => {
        ctx.fillText(line, vw / 2, 922 + idx * 38);
      });
    }
  }

  return canvas.toDataURL('image/png');
}
