import { useMemo, useState } from 'react';
import { RotateCw, SlidersHorizontal } from 'lucide-react';
import type { MathVisualType } from '../types/studio';
import { MathFormula } from './MathFormula';

interface MathVisualizerProps {
  visualType: MathVisualType;
  formula?: string;
  onScreenText?: string;
  compact?: boolean;
}

const VISUAL_LABELS: Record<MathVisualType, string> = {
  square_root: 'Căn bậc hai & Hình vuông',
  function_graph: 'Hàm số & Hệ trục tọa độ',
  circle_geometry: 'Đường tròn & Dây cung',
  trig_right_triangle: 'Hệ thức lượng & Tỉ số lượng giác',
  cube_root: 'Căn bậc ba & Khối lập phương',
  space_3d: 'Hình học không gian 3D',
  formula_steps: 'Biến đổi công thức từng bước',
};

export function MathVisualizer({
  visualType,
  formula,
  onScreenText,
  compact = false,
}: MathVisualizerProps) {
  const [activeType, setActiveType] = useState<MathVisualType>(visualType);
  // Parameters for interactive math sandboxes
  const [squareArea, setSquareArea] = useState<number>(9);
  const [slopeA, setSlopeA] = useState<number>(1.5);
  const [interceptB, setInterceptB] = useState<number>(1);
  const [chordOffset, setChordOffset] = useState<number>(45);
  const [trigAngle, setTrigAngle] = useState<number>(35);
  const [cubeVolume, setCubeVolume] = useState<number>(27);
  const [rotYaw, setRotYaw] = useState<number>(0.55);
  const [rotPitch, setRotPitch] = useState<number>(0.42);
  const [shape3d, setShape3d] = useState<'cube' | 'pyramid' | 'prism'>('cube');
  const [stepHighlight, setStepHighlight] = useState<number>(0);

  // Sync incoming visualType prop when user selects another scene
  const effectiveType = visualType;
  const currentType = compact ? effectiveType : activeType;

  const sideLength = Math.sqrt(squareArea);
  const cubeSide = Math.cbrt(cubeVolume);
  const trigRad = (trigAngle * Math.PI) / 180;
  const sinVal = Math.sin(trigRad);
  const cosVal = Math.cos(trigRad);
  const tanVal = Math.tan(trigRad);

  // 3D projection helper
  const projected3D = useMemo(() => {
    const project = (x: number, y: number, z: number) => {
      const cosY = Math.cos(rotYaw);
      const sinY = Math.sin(rotYaw);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosP = Math.cos(rotPitch);
      const sinP = Math.sin(rotPitch);
      const y2 = y * cosP - z1 * sinP;
      const z2 = y * sinP + z1 * cosP;

      const scale = 190 / (4.2 + z2 * 0.4);
      return { x: 180 + x1 * scale, y: 120 - y2 * scale };
    };

    if (shape3d === 'pyramid') {
      const pts = [
        project(-1, -0.8, -1),
        project(1, -0.8, -1),
        project(1, -0.8, 1),
        project(-1, -0.8, 1),
        project(0, 1.25, 0),
      ];
      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [0, 4], [1, 4], [2, 4], [3, 4],
      ];
      return { pts, edges, labels: ['A', 'B', 'C', 'D', 'S'] };
    }

    if (shape3d === 'prism') {
      const pts = [
        project(-1, -0.85, -0.7),
        project(1, -0.85, -0.7),
        project(0, -0.85, 1.0),
        project(-1, 0.95, -0.7),
        project(1, 0.95, -0.7),
        project(0, 0.95, 1.0),
      ];
      const edges = [
        [0, 1], [1, 2], [2, 0],
        [3, 4], [4, 5], [5, 3],
        [0, 3], [1, 4], [2, 5],
      ];
      return { pts, edges, labels: ['A', 'B', 'C', "A'", "B'", "C'"] };
    }

    const pts = [
      project(-0.9, -0.9, -0.9),
      project(0.9, -0.9, -0.9),
      project(0.9, 0.9, -0.9),
      project(-0.9, 0.9, -0.9),
      project(-0.9, -0.9, 0.9),
      project(0.9, -0.9, 0.9),
      project(0.9, 0.9, 0.9),
      project(-0.9, 0.9, 0.9),
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    return { pts, edges, labels: ['A', 'B', 'C', 'D', "A'", "B'", "C'", "D'"] };
  }, [rotYaw, rotPitch, shape3d]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <SlidersHorizontal className="w-4 h-4 text-blue-600 shrink-0" />
          <span>Mô phỏng Toán học trực quan: {VISUAL_LABELS[currentType]}</span>
        </div>
        {!compact && (
          <select
            value={currentType}
            onChange={(e) => setActiveType(e.target.value as MathVisualType)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            aria-label="Chọn mô hình toán học"
          >
            {Object.entries(VISUAL_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* SVG Stage */}
        <div className="lg:col-span-7 bg-slate-950 rounded-lg p-3 flex items-center justify-center border border-slate-800">
          {currentType === 'square_root' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              <defs>
                <pattern id="mathGridSq" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="360" height="240" fill="url(#mathGridSq)" />
              {(() => {
                const pxSide = Math.max(36, Math.min(165, sideLength * 32));
                const startX = 180 - pxSide / 2;
                const startY = 120 - pxSide / 2;
                return (
                  <g>
                    <rect
                      x={startX}
                      y={startY}
                      width={pxSide}
                      height={pxSide}
                      fill="rgba(37, 99, 235, 0.28)"
                      stroke="#60a5fa"
                      strokeWidth="2.5"
                      rx="3"
                    />
                    <text
                      x={180}
                      y={124}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="14"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      S = {squareArea}
                    </text>
                    <text
                      x={180}
                      y={startY - 8}
                      textAnchor="middle"
                      fill="#93c5fd"
                      fontSize="12"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      a = √{squareArea} ≈ {sideLength.toFixed(2)}
                    </text>
                  </g>
                );
              })()}
            </svg>
          )}

          {currentType === 'function_graph' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              <defs>
                <pattern id="coordGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="360" height="240" fill="url(#coordGrid)" />
              {/* Axes */}
              <line x1="20" y1="120" x2="340" y2="120" stroke="#64748b" strokeWidth="1.5" />
              <line x1="180" y1="16" x2="180" y2="224" stroke="#64748b" strokeWidth="1.5" />
              <text x="336" y="114" fill="#94a3b8" fontSize="11">x</text>
              <text x="188" y="24" fill="#94a3b8" fontSize="11">y</text>
              <text x="186" y="134" fill="#94a3b8" fontSize="10">O</text>
              {(() => {
                const x1 = -6;
                const x2 = 6;
                const y1 = slopeA * x1 + interceptB;
                const y2 = slopeA * x2 + interceptB;
                const toSvgX = (x: number) => 180 + x * 24;
                const toSvgY = (y: number) => 120 - y * 24;
                return (
                  <g>
                    <line
                      x1={toSvgX(x1)}
                      y1={toSvgY(y1)}
                      x2={toSvgX(x2)}
                      y2={toSvgY(y2)}
                      stroke="#38bdf8"
                      strokeWidth="2.8"
                    />
                    <circle cx={toSvgX(0)} cy={toSvgY(interceptB)} r="5" fill="#a78bfa" />
                    <circle cx={toSvgX(1)} cy={toSvgY(slopeA + interceptB)} r="5" fill="#60a5fa" />
                    <text
                      x="24"
                      y="28"
                      fill="#e2e8f0"
                      fontSize="12"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      y = {slopeA.toFixed(1)}x {interceptB >= 0 ? '+' : '-'} {Math.abs(interceptB).toFixed(1)}
                    </text>
                  </g>
                );
              })()}
            </svg>
          )}

          {currentType === 'circle_geometry' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              <circle cx="180" cy="120" r="85" fill="rgba(79,70,229,0.12)" stroke="#60a5fa" strokeWidth="2.5" />
              {/* Diameter AB */}
              <line x1="95" y1="120" x2="265" y2="120" stroke="#94a3b8" strokeDasharray="5 4" strokeWidth="1.5" />
              <circle cx="95" cy="120" r="3.5" fill="#94a3b8" />
              <circle cx="265" cy="120" r="3.5" fill="#94a3b8" />
              <text x="82" y="124" fill="#cbd5e1" fontSize="11">A</text>
              <text x="271" y="124" fill="#cbd5e1" fontSize="11">B</text>
              {/* Chord CD */}
              {(() => {
                const d = chordOffset;
                const halfChord = Math.sqrt(Math.max(0, 85 * 85 - d * d));
                const yChord = 120 - d;
                return (
                  <g>
                    <line
                      x1={180 - halfChord}
                      y1={yChord}
                      x2={180 + halfChord}
                      y2={yChord}
                      stroke="#a78bfa"
                      strokeWidth="2.8"
                    />
                    <line x1="180" y1="120" x2="180" y2={yChord} stroke="#38bdf8" strokeWidth="1.8" />
                    <line x1="180" y1="120" x2={180 + halfChord} y2={yChord} stroke="#fbbf24" strokeWidth="1.6" />
                    <circle cx={180 - halfChord} cy={yChord} r="4" fill="#c4b5fd" />
                    <circle cx={180 + halfChord} cy={yChord} r="4" fill="#c4b5fd" />
                    <circle cx="180" cy={yChord} r="3.5" fill="#38bdf8" />
                    <text x={180 - halfChord - 12} y={yChord - 6} fill="#e9d5ff" fontSize="11">C</text>
                    <text x={180 + halfChord + 6} y={yChord - 6} fill="#e9d5ff" fontSize="11">D</text>
                    <text x="186" y={yChord - 6} fill="#7dd3fc" fontSize="11">H</text>
                    <text x="225" y={(120 + yChord) / 2 + 4} fill="#fde68a" fontSize="11">R</text>
                  </g>
                );
              })()}
              <circle cx="180" cy="120" r="4.5" fill="#f8fafc" />
              <text x="186" y="135" fill="#f8fafc" fontSize="11">O</text>
            </svg>
          )}

          {currentType === 'trig_right_triangle' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              {(() => {
                const hyp = 190;
                const adj = hyp * cosVal;
                const opp = hyp * sinVal;
                const ax = 75;
                const ay = 195;
                const bx = ax + adj;
                const by = ay;
                const cx = ax;
                const cy = ay - opp;
                return (
                  <g>
                    <polygon
                      points={`${ax},${ay} ${bx},${by} ${cx},${cy}`}
                      fill="rgba(59,130,246,0.18)"
                      stroke="#60a5fa"
                      strokeWidth="2.5"
                    />
                    <rect x={ax} y={ay - 14} width="14" height="14" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
                    <line x1={ax} y1={ay} x2={cx} y2={cy} stroke="#a78bfa" strokeWidth="3.2" />
                    <line x1={bx} y1={by} x2={cx} y2={cy} stroke="#38bdf8" strokeWidth="2.8" />
                    <text x={ax - 16} y={ay + 4} fill="#f8fafc" fontSize="12">A</text>
                    <text x={bx + 8} y={by + 4} fill="#f8fafc" fontSize="12">B</text>
                    <text x={cx - 16} y={cy} fill="#f8fafc" fontSize="12">C</text>
                    <text x={bx - 38} y={by - 10} fill="#fde68a" fontSize="11">α={trigAngle}°</text>
                    <text x={ax - 44} y={(ay + cy) / 2} fill="#c4b5fd" fontSize="11">Đối</text>
                    <text x={(ax + bx) / 2 - 10} y={ay + 18} fill="#93c5fd" fontSize="11">Kề</text>
                    <text x={(bx + cx) / 2 + 10} y={(by + cy) / 2} fill="#7dd3fc" fontSize="11">Huyền</text>
                  </g>
                );
              })()}
            </svg>
          )}

          {currentType === 'cube_root' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              {(() => {
                const s = Math.max(38, Math.min(96, cubeSide * 22));
                const dx = s * 0.55;
                const dy = s * 0.35;
                const ox = 150 - s / 2;
                const oy = 140 - s / 2;
                return (
                  <g>
                    <polygon
                      points={`${ox},${oy} ${ox + s},${oy} ${ox + s + dx},${oy - dy} ${ox + dx},${oy - dy}`}
                      fill="rgba(96,165,250,0.35)"
                      stroke="#93c5fd"
                      strokeWidth="2"
                    />
                    <polygon
                      points={`${ox + s},${oy} ${ox + s + dx},${oy - dy} ${ox + s + dx},${oy + s - dy} ${ox + s},${oy + s}`}
                      fill="rgba(79,70,229,0.35)"
                      stroke="#818cf8"
                      strokeWidth="2"
                    />
                    <rect
                      x={ox}
                      y={oy}
                      width={s}
                      height={s}
                      fill="rgba(37,99,235,0.28)"
                      stroke="#60a5fa"
                      strokeWidth="2"
                    />
                    <text x="180" y="218" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontFamily="JetBrains Mono, monospace">
                      V = {cubeVolume} ⇒ a = ∛{cubeVolume} ≈ {cubeSide.toFixed(2)}
                    </text>
                  </g>
                );
              })()}
            </svg>
          )}

          {currentType === 'space_3d' && (
            <svg viewBox="0 0 360 240" className="w-full max-w-[360px] h-auto">
              {projected3D.edges.map(([i, j], idx) => (
                <line
                  key={idx}
                  x1={projected3D.pts[i].x}
                  y1={projected3D.pts[i].y}
                  x2={projected3D.pts[j].x}
                  y2={projected3D.pts[j].y}
                  stroke="#60a5fa"
                  strokeWidth="2.2"
                />
              ))}
              {projected3D.pts.map((p, idx) => (
                <g key={idx}>
                  <circle cx={p.x} cy={p.y} r="4" fill="#a78bfa" />
                  <text x={p.x + 7} y={p.y - 6} fill="#e2e8f0" fontSize="11">
                    {projected3D.labels[idx]}
                  </text>
                </g>
              ))}
            </svg>
          )}

          {currentType === 'formula_steps' && (
            <div className="w-full p-4 space-y-2.5 text-left">
              {[
                { label: 'Bước 1 · Dữ kiện đã cho', tex: formula || 'a^2 + b^2 = c^2' },
                { label: 'Bước 2 · Biến đổi tương đương', tex: 'x \\ge 0,\\; x^2 = a \\iff x = \\sqrt{a}' },
                { label: 'Bước 3 · Kết luận chuẩn xác', tex: onScreenText || 'Áp dụng đúng điều kiện xác định' },
              ].map((step, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStepHighlight(idx)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                    stepHighlight === idx
                      ? 'bg-blue-600/20 border-blue-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] text-blue-300 mb-1">{step.label}</div>
                  {idx < 2 ? (
                    <MathFormula latex={step.tex} className="text-sm text-white" />
                  ) : (
                    <div className="text-sm font-medium text-white">{step.tex}</div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Parameter Deck */}
        <div className="lg:col-span-5 space-y-3">
          {formula && (
            <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-lg">
              <div className="text-xs font-medium text-indigo-700 mb-1">Công thức hiển thị chuẩn xác</div>
              <div className="text-slate-900 overflow-x-auto py-1">
                <MathFormula latex={formula} displayMode />
              </div>
            </div>
          )}

          {currentType === 'square_root' && (
            <div className="space-y-2">
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Diện tích hình vuông (S)</span>
                <span className="font-mono-math tabular-nums text-blue-700">S = {squareArea}</span>
              </label>
              <input
                type="range"
                min={1}
                max={25}
                step={1}
                value={squareArea}
                onChange={(e) => setSquareArea(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <p className="text-xs text-slate-600 tabular-nums">
                Cạnh hình vuông: a = √{squareArea} ≈ {sideLength.toFixed(3)}
              </p>
            </div>
          )}

          {currentType === 'function_graph' && (
            <div className="space-y-2.5">
              <div>
                <label className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Hệ số góc (a)</span>
                  <span className="font-mono-math tabular-nums text-blue-700">a = {slopeA.toFixed(1)}</span>
                </label>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.5}
                  value={slopeA}
                  onChange={(e) => setSlopeA(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Tung độ gốc (b)</span>
                  <span className="font-mono-math tabular-nums text-violet-700">b = {interceptB.toFixed(1)}</span>
                </label>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.5}
                  value={interceptB}
                  onChange={(e) => setInterceptB(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
            </div>
          )}

          {currentType === 'circle_geometry' && (
            <div className="space-y-2">
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Khoảng cách tâm đến dây (OH)</span>
                <span className="font-mono-math tabular-nums text-blue-700">{chordOffset} px</span>
              </label>
              <input
                type="range"
                min={0}
                max={78}
                step={1}
                value={chordOffset}
                onChange={(e) => setChordOffset(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <p className="text-xs text-slate-600">
                Khi dây tiến về tâm (OH → 0), dây cung tiến tới đường kính (2R).
              </p>
            </div>
          )}

          {currentType === 'trig_right_triangle' && (
            <div className="space-y-2">
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Góc nhọn α</span>
                <span className="font-mono-math tabular-nums text-blue-700">{trigAngle}°</span>
              </label>
              <input
                type="range"
                min={15}
                max={75}
                step={1}
                value={trigAngle}
                onChange={(e) => setTrigAngle(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <div className="grid grid-cols-3 gap-2 text-xs font-mono-math tabular-nums bg-slate-50 p-2 rounded-lg border border-slate-200">
                <div>sin: {sinVal.toFixed(2)}</div>
                <div>cos: {cosVal.toFixed(2)}</div>
                <div>tan: {tanVal.toFixed(2)}</div>
              </div>
            </div>
          )}

          {currentType === 'cube_root' && (
            <div className="space-y-2">
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Thể tích khối lập phương (V)</span>
                <span className="font-mono-math tabular-nums text-blue-700">V = {cubeVolume}</span>
              </label>
              <input
                type="range"
                min={1}
                max={64}
                step={1}
                value={cubeVolume}
                onChange={(e) => setCubeVolume(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <p className="text-xs text-slate-600 tabular-nums">
                Cạnh khối lập phương: a = ∛{cubeVolume} ≈ {cubeSide.toFixed(2)}
              </p>
            </div>
          )}

          {currentType === 'space_3d' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5">
                {(['cube', 'pyramid', 'prism'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShape3d(s)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      shape3d === s
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {s === 'cube' ? 'Lập phương' : s === 'pyramid' ? 'Hình chóp' : 'Lăng trụ'}
                  </button>
                ))}
              </div>
              <div>
                <label className="flex justify-between text-xs font-medium text-slate-700">
                  <span className="inline-flex items-center gap-1">
                    <RotateCw className="w-3.5 h-3.5" /> Xoay ngang 3D
                  </span>
                  <span className="font-mono-math tabular-nums">{Math.round((rotYaw * 180) / Math.PI)}°</span>
                </label>
                <input
                  type="range"
                  min={-3.14}
                  max={3.14}
                  step={0.05}
                  value={rotYaw}
                  onChange={(e) => setRotYaw(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Góc nghiêng 3D</span>
                  <span className="font-mono-math tabular-nums">{Math.round((rotPitch * 180) / Math.PI)}°</span>
                </label>
                <input
                  type="range"
                  min={-1.2}
                  max={1.2}
                  step={0.05}
                  value={rotPitch}
                  onChange={(e) => setRotPitch(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
            </div>
          )}

          {currentType === 'formula_steps' && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Nhấn vào từng bước bên trái để làm nổi bật dữ kiện quan trọng và các bước biến đổi công thức chính xác.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
