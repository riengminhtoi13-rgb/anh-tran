import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const texInput = new TeX({ packages: AllPackages });
const svgOutput = new SVG({ fontCache: 'none' });
const mathDocument = mathjax.document('', {
  InputJax: texInput,
  OutputJax: svgOutput,
});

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

export function renderLatexToSvgServer(
  rawLatex: string,
  options?: {
    color?: string;
    displayMode?: boolean;
    targetHeightPx?: number;
    maxWidthPx?: number;
  },
): RenderedMathSvg {
  const cleaned = cleanLatexFormula(rawLatex);
  const color = options?.color || '#93c5fd';
  const targetHeightPx = Math.max(16, Math.min(140, options?.targetHeightPx ?? 42));
  const maxWidthPx = Math.max(120, Math.min(1800, options?.maxWidthPx ?? 960));

  if (!cleaned) {
    return {
      svgMarkup: '',
      dataUrl: '',
      widthPx: 0,
      heightPx: 0,
      cleanedLatex: '',
    };
  }

  try {
    const node = mathDocument.convert(cleaned, {
      display: options?.displayMode ?? true,
    });
    let svgMarkup = adaptor.innerHTML(node);

    const vbMatch = svgMarkup.match(/viewBox="([^"]+)"/i);
    let widthPx = targetHeightPx * 4;
    let heightPx = targetHeightPx;

    if (vbMatch) {
      const parts = vbMatch[1].trim().split(/\s+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        const ratio = parts[2] / parts[3];
        heightPx = targetHeightPx;
        widthPx = Math.round(heightPx * ratio);
        if (widthPx > maxWidthPx) {
          widthPx = maxWidthPx;
          heightPx = Math.max(18, Math.round(widthPx / ratio));
        }
      }
    }

    svgMarkup = svgMarkup
      .replace(/width="[^"]*"/i, `width="${widthPx}"`)
      .replace(/height="[^"]*"/i, `height="${heightPx}"`)
      .replace(/style="[^"]*"/i, '')
      .replace(/currentColor/g, color)
      .replace('<g ', `<g fill="${color}" stroke="${color}" `);

    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
    return {
      svgMarkup,
      dataUrl,
      widthPx,
      heightPx,
      cleanedLatex: cleaned,
    };
  } catch {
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
}
