export interface RenderedMathSvg {
  svgMarkup: string;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  cleanedLatex: string;
}

export function cleanLatexFormula(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .trim();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildFallbackMathSvg(
  rawLatex: string,
  options?: { color?: string; targetHeightPx?: number; maxWidthPx?: number },
): RenderedMathSvg {
  const cleaned = cleanLatexFormula(rawLatex);
  const color = options?.color || '#93c5fd';
  const targetHeightPx = options?.targetHeightPx ?? 42;
  const maxWidthPx = options?.maxWidthPx ?? 960;

  if (!cleaned) {
    return { svgMarkup: '', dataUrl: '', widthPx: 0, heightPx: 0, cleanedLatex: '' };
  }

  const estWidth = Math.min(maxWidthPx, Math.max(140, cleaned.length * 16));
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${estWidth}" height="${targetHeightPx}" viewBox="0 0 ${estWidth} ${targetHeightPx}"><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="${color}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="600">${escapeXml(cleaned)}</text></svg>`;
  return {
    svgMarkup,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    widthPx: estWidth,
    heightPx: targetHeightPx,
    cleanedLatex: cleaned,
  };
}

const mathSvgCache = new Map<string, RenderedMathSvg>();

export async function renderLatexToSvgAsync(
  rawLatex: string,
  options?: {
    color?: string;
    displayMode?: boolean;
    targetHeightPx?: number;
    maxWidthPx?: number;
  },
): Promise<RenderedMathSvg> {
  const cleaned = cleanLatexFormula(rawLatex);
  if (!cleaned) {
    return { svgMarkup: '', dataUrl: '', widthPx: 0, heightPx: 0, cleanedLatex: '' };
  }

  const color = options?.color || '#93c5fd';
  const displayMode = options?.displayMode ?? true;
  const targetHeightPx = options?.targetHeightPx ?? 42;
  const maxWidthPx = options?.maxWidthPx ?? 960;
  const cacheKey = `${cleaned}|${color}|${displayMode}|${targetHeightPx}|${maxWidthPx}`;

  const cached = mathSvgCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch('/api/math/svg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latex: cleaned,
        color,
        displayMode,
        targetHeightPx,
        maxWidthPx,
      }),
    });
    if (!res.ok) {
      return buildFallbackMathSvg(cleaned, options);
    }
    const data = (await res.json()) as RenderedMathSvg;
    if (data?.dataUrl) {
      mathSvgCache.set(cacheKey, data);
      return data;
    }
  } catch {
    // fallback below
  }

  return buildFallbackMathSvg(cleaned, options);
}
