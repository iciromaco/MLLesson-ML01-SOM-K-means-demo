import React from 'react';
import { IterationRecord } from '../lib/kmeans';

interface SseChartProps {
  history: IterationRecord[];
}

export const SseChart: React.FC<SseChartProps> = ({ history }) => {
  const width = 340;
  const height = 132;
  const pad = { left: 42, right: 14, top: 14, bottom: 24 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  if (history.length === 0) {
    return (
      <div className="h-[132px] flex items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
        <p className="text-xs text-slate-500">
          ステップを実行すると、反復ごとの誤差平方和（SSE）の推移がここに描画されます
        </p>
      </div>
    );
  }

  const maxIter = Math.max(1, history[history.length - 1].iteration);
  const sseValues = history.map((h) => h.sse);
  const maxSse = Math.max(...sseValues, 0.001);
  const minSse = Math.min(...sseValues);
  const yMax = maxSse * 1.08;
  const yMin = Math.max(0, minSse * 0.85);
  const ySpan = Math.max(yMax - yMin, 1e-4);

  const getX = (iter: number) =>
    history.length === 1
      ? pad.left + plotW * 0.5
      : pad.left + ((iter - history[0].iteration) / Math.max(1, maxIter - history[0].iteration)) * plotW;

  const getY = (sse: number) =>
    pad.top + (1 - (sse - yMin) / ySpan) * plotH;

  const polylinePoints = history
    .map((h) => `${getX(h.iteration).toFixed(1)},${getY(h.sse).toFixed(1)}`)
    .join(' ');

  const latest = history[history.length - 1];
  const areaPoints =
    history.length > 1
      ? `${getX(history[0].iteration).toFixed(1)},${(pad.top + plotH).toFixed(1)} ${polylinePoints} ${getX(latest.iteration).toFixed(1)},${(pad.top + plotH).toFixed(1)}`
      : '';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-[132px] block"
      role="img"
      aria-label="反復回数に対する誤差平方和SSEの推移グラフ"
    >
      {/* Horizontal gridlines */}
      {[0, 0.5, 1].map((ratio) => {
        const y = pad.top + ratio * plotH;
        const val = yMax - ratio * ySpan;
        return (
          <g key={ratio}>
            <line
              x1={pad.left}
              x2={pad.left + plotW}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeWidth={1}
            />
            <text
              x={pad.left - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 font-mono text-[9.5px]"
            >
              {val.toFixed(2)}
            </text>
          </g>
        );
      })}

      {/* Area fill under curve */}
      {areaPoints && (
        <polygon points={areaPoints} fill="rgba(37, 99, 235, 0.08)" />
      )}

      {/* Curve */}
      {history.length > 1 && (
        <polyline
          fill="none"
          stroke="#2563EB"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polylinePoints}
        />
      )}

      {/* Nodes */}
      {history.map((h, idx) => {
        const cx = getX(h.iteration);
        const cy = getY(h.sse);
        const isLast = idx === history.length - 1;
        return (
          <circle
            key={`${h.iteration}-${idx}`}
            cx={cx}
            cy={cy}
            r={isLast ? 3.8 : 2.4}
            fill={isLast ? '#2563EB' : '#FFFFFF'}
            stroke="#2563EB"
            strokeWidth={1.6}
          />
        );
      })}

      {/* X-axis tick labels */}
      <text
        x={pad.left}
        y={height - 6}
        textAnchor="start"
        className="fill-slate-400 font-mono text-[9.5px]"
      >
        反復 {history[0].iteration}
      </text>
      {history.length > 1 && (
        <text
          x={pad.left + plotW}
          y={height - 6}
          textAnchor="end"
          className="fill-slate-500 font-mono text-[9.5px]"
        >
          反復 {latest.iteration}
        </text>
      )}
    </svg>
  );
};
