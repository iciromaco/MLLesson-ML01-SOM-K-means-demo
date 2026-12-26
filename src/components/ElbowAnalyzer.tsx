import React from 'react';
import { RefreshCw } from 'lucide-react';
import { ElbowPoint } from '../lib/kmeans';

interface ElbowAnalyzerProps {
  results: ElbowPoint[];
  suggestedK: number | null;
  activeK: number;
  pointCount: number;
  onCompute: () => void;
  onSelectK: (k: number) => void;
}

export const ElbowAnalyzer: React.FC<ElbowAnalyzerProps> = ({
  results,
  suggestedK,
  activeK,
  pointCount,
  onCompute,
  onSelectK,
}) => {
  const width = 460;
  const height = 220;
  const pad = { left: 52, right: 20, top: 20, bottom: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxSse = results.length > 0 ? Math.max(...results.map((r) => r.sse), 0.001) : 1;
  const maxK = results.length > 0 ? results[results.length - 1].k : 8;

  const getSseX = (k: number) =>
    pad.left + ((k - 1) / Math.max(1, maxK - 1)) * plotW;
  const getSseY = (sse: number) =>
    pad.top + (1 - sse / (maxSse * 1.08)) * plotH;

  const silPoints = results.filter((r) => r.silhouette !== null);
  const bestSilPoint = silPoints.reduce<ElbowPoint | null>((best, curr) => {
    if (!best) return curr;
    return (curr.silhouette ?? -2) > (best.silhouette ?? -2) ? curr : best;
  }, null);

  return (
    <section
      id="elbow-analysis"
      className="scroll-mt-20 pt-12 pb-12 border-t border-slate-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            最適なクラスター数の探索 · ローカル一括計算
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            エルボー法とシルエット係数の比較
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            現在のキャンバス上のデータ（{pointCount}点）に対して K = 1 〜 8 の k-means++
            をローカルで複数回実行し、誤差平方和（SSE）の減少率と分離度（シルエット係数）を算出します。グラフ上の点をクリックすると、その K をメインキャンバスに即座に適用できます。
          </p>
        </div>
        <button
          type="button"
          onClick={onCompute}
          disabled={pointCount < 3}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          現在のデータで再計算
        </button>
      </div>

      {results.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm text-slate-600">
            エルボー法を実行するには、キャンバス上に3点以上のデータが必要です。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Elbow Method (SSE vs K) */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  エルボー曲線（SSE vs. K）
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  傾きが急に緩やかになる「肘（エルボー）」の位置が目安
                </p>
              </div>
              {suggestedK !== null && (
                <div className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap shrink-0">
                  エルボー候補: <span className="font-semibold text-blue-600">K = {suggestedK}</span>
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto block"
              role="img"
              aria-label="Kに対するSSEのエルボー曲線"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                const y = pad.top + r * plotH;
                const val = (1 - r) * maxSse * 1.08;
                return (
                  <g key={r}>
                    <line
                      x1={pad.left}
                      x2={pad.left + plotW}
                      y1={y}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth={1}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {val.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Reference chord from K=1 to maxK */}
              {results.length >= 3 && (
                <line
                  x1={getSseX(results[0].k)}
                  y1={getSseY(results[0].sse)}
                  x2={getSseX(results[results.length - 1].k)}
                  y2={getSseY(results[results.length - 1].sse)}
                  stroke="#CBD5E1"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
              )}

              {/* SSE polyline */}
              <polyline
                fill="none"
                stroke="#0F172A"
                strokeWidth={2}
                strokeLinejoin="round"
                points={results
                  .map((r) => `${getSseX(r.k).toFixed(1)},${getSseY(r.sse).toFixed(1)}`)
                  .join(' ')}
              />

              {/* Interactive nodes */}
              {results.map((r) => {
                const cx = getSseX(r.k);
                const cy = getSseY(r.sse);
                const isSelected = r.k === activeK;
                const isSuggested = r.k === suggestedK;
                const canApply = r.k >= 2;
                return (
                  <g
                    key={r.k}
                    onClick={() => canApply && onSelectK(r.k)}
                    className={canApply ? 'cursor-pointer' : 'cursor-default'}
                  >
                    <circle cx={cx} cy={cy} r={14} fill="transparent" />
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={8}
                        fill="rgba(37, 99, 235, 0.14)"
                        stroke="#2563EB"
                        strokeWidth={1.5}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected || isSuggested ? 4.8 : 3.6}
                      fill={isSelected ? '#2563EB' : isSuggested ? '#EA580C' : '#FFFFFF'}
                      stroke={isSelected ? '#2563EB' : isSuggested ? '#EA580C' : '#0F172A'}
                      strokeWidth={2}
                    />
                    <text
                      x={cx}
                      y={height - 14}
                      textAnchor="middle"
                      className={`font-mono text-[11px] ${
                        isSelected
                          ? 'fill-blue-600 font-semibold'
                          : 'fill-slate-500'
                      }`}
                    >
                      {r.k}
                    </text>
                  </g>
                );
              })}

              <text
                x={pad.left + plotW / 2}
                y={height - 1}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                クラスター数 K（K = 2〜8 をクリックして適用）
              </text>
            </svg>
          </div>

          {/* Chart 2: Silhouette Score vs K */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  シルエット係数（分離度）
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  1.0 に近いほどクラスター内部が密で他群から分離
                </p>
              </div>
              {bestSilPoint && bestSilPoint.silhouette !== null && (
                <div className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap shrink-0">
                  最大値: <span className="font-semibold text-emerald-700">K = {bestSilPoint.k} ({bestSilPoint.silhouette.toFixed(2)})</span>
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto block"
              role="img"
              aria-label="Kに対するシルエット係数の棒グラフ"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((val) => {
                const y = pad.top + (1 - val) * plotH;
                return (
                  <g key={val}>
                    <line
                      x1={pad.left}
                      x2={pad.left + plotW}
                      y1={y}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth={1}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {val.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {silPoints.map((r, idx) => {
                const score = Math.max(0, r.silhouette ?? 0);
                const slotW = plotW / Math.max(1, silPoints.length);
                const barW = Math.min(34, slotW * 0.54);
                const bx = pad.left + idx * slotW + (slotW - barW) / 2;
                const bh = score * plotH;
                const by = pad.top + plotH - bh;
                const isSelected = r.k === activeK;
                const isBest = bestSilPoint?.k === r.k;

                return (
                  <g
                    key={r.k}
                    onClick={() => onSelectK(r.k)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={bx}
                      y={by}
                      width={barW}
                      height={Math.max(2, bh)}
                      rx={3}
                      fill={
                        isSelected
                          ? '#2563EB'
                          : isBest
                            ? '#059669'
                            : '#CBD5E1'
                      }
                      className="transition-opacity hover:opacity-85"
                    />
                    <text
                      x={bx + barW / 2}
                      y={by - 6}
                      textAnchor="middle"
                      className={`font-mono text-[10px] ${
                        isSelected
                          ? 'fill-blue-700 font-semibold'
                          : isBest
                            ? 'fill-emerald-700 font-semibold'
                            : 'fill-slate-500'
                      }`}
                    >
                      {(r.silhouette ?? 0).toFixed(2)}
                    </text>
                    <text
                      x={bx + barW / 2}
                      y={height - 14}
                      textAnchor="middle"
                      className={`font-mono text-[11px] ${
                        isSelected
                          ? 'fill-blue-600 font-semibold'
                          : 'fill-slate-500'
                      }`}
                    >
                      K={r.k}
                    </text>
                  </g>
                );
              })}

              <text
                x={pad.left + plotW / 2}
                y={height - 1}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                バーをクリックして該当する K をシミュレーションに適用
              </text>
            </svg>
          </div>
        </div>
      )}
    </section>
  );
};
