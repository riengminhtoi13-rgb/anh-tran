import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { cleanLatexFormula, renderLatexToSvgAsync, type RenderedMathSvg } from '../lib/mathSvg';

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
  engine?: 'katex' | 'svg';
  svgColor?: string;
  svgHeightPx?: number;
}

export function MathFormula({
  latex,
  displayMode = false,
  className = '',
  engine = 'katex',
  svgColor = '#0f172a',
  svgHeightPx = 30,
}: MathFormulaProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [svgResult, setSvgResult] = useState<RenderedMathSvg | null>(null);

  useEffect(() => {
    if (engine !== 'svg') return;
    let active = true;
    renderLatexToSvgAsync(latex, {
      color: svgColor,
      displayMode,
      targetHeightPx: svgHeightPx,
      maxWidthPx: 680,
    }).then((res) => {
      if (active) setSvgResult(res);
    });
    return () => {
      active = false;
    };
  }, [engine, latex, svgColor, displayMode, svgHeightPx]);

  useEffect(() => {
    if (engine === 'svg' && svgResult?.dataUrl) return;
    const el = containerRef.current;
    if (!el) return;
    const cleaned = cleanLatexFormula(latex);
    if (!cleaned) {
      el.textContent = '';
      return;
    }
    try {
      katex.render(cleaned, el, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      el.textContent = cleaned;
    }
  }, [latex, displayMode, engine, svgResult]);

  if (engine === 'svg' && svgResult?.dataUrl) {
    return (
      <img
        src={svgResult.dataUrl}
        alt={svgResult.cleanedLatex}
        className={`inline-block align-middle max-w-full h-auto ${className}`}
        style={{ height: `${svgResult.heightPx}px` }}
      />
    );
  }

  return <span ref={containerRef} className={`inline-block align-middle ${className}`} />;
}
