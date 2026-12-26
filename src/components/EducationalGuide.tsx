import React from 'react';
import { AlgorithmPhase, DatasetPreset } from '../lib/kmeans';

const STAGES: Array<{
  num: string;
  key: AlgorithmPhase[];
  title: string;
  formula: string;
  summary: string;
}> = [
  {
    num: '01',
    key: ['idle', 'initialized'],
    title: '重心の初期化',
    formula: 'μ₁, μ₂, ..., μₖ ∈ ℝ²',
    summary:
      'K 個の初期重心を選びます。k-means++ では既存の重心から遠い点ほど高確率で選ばれるため、偏った初期配置による局所最適解を避けやすくなります。',
  },
  {
    num: '02',
    key: ['assigned'],
    title: '割当ステップ（E-step）',
    formula: 'cᵢ = argminₖ ‖xᵢ − μₖ‖²',
    summary:
      'すべてのデータ点 xᵢ をユークリッド距離が最も近い重心 μₖ のクラスターに割り当てます。空間の分割境界は重心間の垂直二等分線（ボロノイ図）になります。',
  },
  {
    num: '03',
    key: ['updated'],
    title: '更新ステップ（M-step）',
    formula: 'μₖ = (1 / |Cₖ|) ∑ xᵢ',
    summary:
      '各クラスターに属する全データ点の平均座標を計算し、重心 μₖ をその位置へ移動します。この更新によりクラスター内誤差平方和（SSE）は必ず減少（または維持）します。',
  },
  {
    num: '04',
    key: ['converged'],
    title: '収束判定',
    formula: 'maxₖ ‖μₖ⁽ᵗ⁾ − μₖ⁽ᵗ⁻¹⁾‖ < ε',
    summary:
      '割当が1点も変化しなくなり、重心の移動量がしきい値 ε 未満になった時点でアルゴリズムは終了します。',
  },
];

export const StepGuideSection: React.FC<{ phase: AlgorithmPhase }> = ({
  phase,
}) => {
  return (
    <section
      id="step-guide"
      className="scroll-mt-20 pt-12 pb-12 border-t border-slate-200"
    >
      <div className="max-w-2xl mb-8">
        <p className="text-xs font-medium text-slate-500 mb-1.5">
          反復最適化の仕組み · 現在のステップと連動
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
          k-means法の4ステップ
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          k-means法は「最も近い重心への割当」と「平均座標への重心移動」を交互に繰り返すことで、目的関数である誤差平方和（SSE）を最小化します。
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {STAGES.map((stage) => {
          const isCurrent = stage.key.includes(phase);
          return (
            <div
              key={stage.num}
              className={`rounded-lg p-5 transition-colors border ${
                isCurrent
                  ? 'bg-white border-blue-600 shadow-sm'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isCurrent ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  {stage.num}
                </span>
                {isCurrent && (
                  <span className="text-xs font-medium text-blue-600">
                    現在のフェーズ
                  </span>
                )}
              </div>
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                {stage.title}
              </h3>
              <div className="font-mono text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded px-2.5 py-2 mb-3 overflow-x-auto whitespace-nowrap">
                {stage.formula}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {stage.summary}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const AlgorithmNotesSection: React.FC<{
  onTryPreset: (preset: DatasetPreset, recommendedK: number) => void;
}> = ({ onTryPreset }) => {
  return (
    <section
      id="algorithm-notes"
      className="scroll-mt-20 pt-12 pb-16 border-t border-slate-200"
    >
      <div className="max-w-2xl mb-8">
        <p className="text-xs font-medium text-slate-500 mb-1.5">
          実践的な特性と限界
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
          実験で確認できる3つのポイント
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 mb-2">
              01. 初期値依存と k-means++
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              ランダム初期化では複数の重心が同じ塊に固まり、不自然な分割（局所最適解）に陥ることがあります。「ランダム」と「k-means++」を切り替えて再初期化を繰り返し、最終的な SSE の安定性を比べてみてください。
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onTryPreset('blobs', 4)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              塊（4群）データで試す →
            </button>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 mb-2">
              02. 凸領域（ボロノイ）の制約
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              k-means法の境界は常に直線（ボロノイ多角形）になるため、三日月形や同心円のように曲がりくねった非線形構造は正しく分離できません。境界線表示をオンにすると、なぜ分離できないかが直感的に分かります。
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-4">
            <button
              type="button"
              onClick={() => onTryPreset('moons', 2)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              三日月で試す →
            </button>
            <button
              type="button"
              onClick={() => onTryPreset('rings', 2)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              同心円で試す →
            </button>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 mb-2">
              03. クラスターサイズと分散の仮定
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              標準的な k-means法は「各クラスターが似た半径の球状である」ことを暗黙に仮定します。広がりや密度が大きく異なるデータでは、大きい塊の端が隣の小さなクラスターに奪われる現象を観察できます。
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onTryPreset('anisotropic', 3)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
            >
              密度・広がり差データで試す →
            </button>
          </div>
        </article>
      </div>
    </section>
  );
};
