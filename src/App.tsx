import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  FastForward,
  Move,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  StepForward,
  Upload,
} from 'lucide-react';
import { CanvasTool, KMeansCanvas } from './components/KMeansCanvas';
import { SseChart } from './components/SseChart';
import { ElbowAnalyzer } from './components/ElbowAnalyzer';
import {
  AlgorithmNotesSection,
  StepGuideSection,
} from './components/EducationalGuide';
import {
  AlgorithmPhase,
  Centroid,
  DATASET_OPTIONS,
  DatasetPreset,
  ElbowPoint,
  InitMethod,
  IterationRecord,
  Point2D,
  assignPointsToCentroids,
  computeClusterStats,
  computeSilhouetteScore,
  exportPointsToCSV,
  generateDataset,
  initializeCentroids,
  parseCSVPoints,
  runElbowAnalysis,
  updateCentroidPositions,
} from './lib/kmeans';
import { buildStandaloneHtml } from './lib/standaloneHtml';

const PHASE_COPY: Record<
  AlgorithmPhase,
  { label: string; description: string }
> = {
  idle: {
    label: '待機中',
    description: 'データ点を配置するか「次のステップ」で重心を初期化してください。',
  },
  initialized: {
    label: 'ステップ 1 · 初期化完了',
    description:
      '初期重心が配置されました。「次のステップ」を押すと各データ点が最も近い重心に割り当てられます。',
  },
  assigned: {
    label: 'ステップ 2 · 割当完了（E-step）',
    description:
      '各点が最も近い重心に割り当てられました。次のステップで各クラスターの平均座標へ重心を移動します。',
  },
  updated: {
    label: 'ステップ 3 · 重心更新（M-step）',
    description:
      '重心が各クラスターの平均位置へ移動しました。次のステップで新しい重心に対して再度割当を行います。',
  },
  converged: {
    label: 'ステップ 4 · 収束完了',
    description:
      'すべての割当が安定し、重心の移動量がしきい値未満になりました。局所最適解に到達しています。',
  },
};

export default function App() {
  const [preset, setPreset] = useState<DatasetPreset>('blobs');
  const [k, setK] = useState<number>(4);
  const [pointCount, setPointCount] = useState<number>(180);
  const [initMethod, setInitMethod] = useState<InitMethod>('kmeans++');
  const [speedMs, setSpeedMs] = useState<number>(480);

  const [points, setPoints] = useState<Point2D[]>(() =>
    generateDataset('blobs', 180)
  );
  const [centroids, setCentroids] = useState<Centroid[]>(() => []);
  const [phase, setPhase] = useState<AlgorithmPhase>('initialized');
  const [iteration, setIteration] = useState<number>(0);
  const [reassignedCount, setReassignedCount] = useState<number>(0);
  const [maxShift, setMaxShift] = useState<number>(0);
  const [currentSse, setCurrentSse] = useState<number | null>(null);
  const [history, setHistory] = useState<IterationRecord[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Canvas tool & visualization overlays
  const [tool, setTool] = useState<CanvasTool>('add');
  const [showVoronoi, setShowVoronoi] = useState<boolean>(true);
  const [showLinks, setShowLinks] = useState<boolean>(false);
  const [showTrails, setShowTrails] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);

  // Elbow analysis state
  const [elbowResults, setElbowResults] = useState<ElbowPoint[]>([]);
  const [suggestedK, setSuggestedK] = useState<number | null>(null);

  // Inline CSV feedback (never using window.alert)
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextPointIdRef = useRef<number>(1000);

  // Initialize centroids & elbow analysis on first mount
  useEffect(() => {
    const initialCentroids = initializeCentroids(points, 4, 'kmeans++');
    setCentroids(initialCentroids);
    const analysis = runElbowAnalysis(points, 8, 5);
    setElbowResults(analysis.results);
    setSuggestedK(analysis.suggestedK);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetClusteringState = useCallback(
    (
      nextPoints: Point2D[],
      nextK: number,
      nextMethod: InitMethod,
      recomputeElbow = false
    ) => {
      setIsPlaying(false);
      const cleanPoints = nextPoints.map((p) => ({ ...p, cluster: -1 }));
      const seededCentroids = initializeCentroids(cleanPoints, nextK, nextMethod);
      setPoints(cleanPoints);
      setCentroids(seededCentroids);
      setPhase(cleanPoints.length === 0 ? 'idle' : 'initialized');
      setIteration(0);
      setReassignedCount(0);
      setMaxShift(0);
      setCurrentSse(null);
      setHistory([]);

      if (recomputeElbow) {
        const analysis = runElbowAnalysis(cleanPoints, 8, 5);
        setElbowResults(analysis.results);
        setSuggestedK(analysis.suggestedK);
      }
    },
    []
  );

  const handleRegenerateData = useCallback(() => {
    setCsvFeedback(null);
    const nextPoints = generateDataset(preset, pointCount);
    nextPointIdRef.current = nextPoints.length + 100;
    resetClusteringState(nextPoints, k, initMethod, true);
  }, [preset, pointCount, k, initMethod, resetClusteringState]);

  const handlePresetChange = useCallback(
    (nextPreset: DatasetPreset, overrideK?: number) => {
      setCsvFeedback(null);
      const targetK = overrideK ?? k;
      setPreset(nextPreset);
      if (overrideK !== undefined) setK(overrideK);
      const nextPoints = generateDataset(nextPreset, pointCount);
      nextPointIdRef.current = nextPoints.length + 100;
      resetClusteringState(nextPoints, targetK, initMethod, true);
    },
    [k, pointCount, initMethod, resetClusteringState]
  );

  const handleKChange = useCallback(
    (nextK: number) => {
      setK(nextK);
      resetClusteringState(points, nextK, initMethod, false);
    },
    [points, initMethod, resetClusteringState]
  );

  const handlePointCountChange = useCallback(
    (nextCount: number) => {
      setPointCount(nextCount);
      if (preset === 'empty') return;
      const nextPoints = generateDataset(preset, nextCount);
      nextPointIdRef.current = nextPoints.length + 100;
      resetClusteringState(nextPoints, k, initMethod, true);
    },
    [preset, k, initMethod, resetClusteringState]
  );

  const handleInitMethodChange = useCallback(
    (nextMethod: InitMethod) => {
      setInitMethod(nextMethod);
      resetClusteringState(points, k, nextMethod, false);
    },
    [points, k, resetClusteringState]
  );

  const handleReseedCentroids = useCallback(() => {
    resetClusteringState(points, k, initMethod, false);
  }, [points, k, initMethod, resetClusteringState]);

  // Execute one fine-grained step (alternating E-step assignment and M-step update)
  const handleStep = useCallback(() => {
    if (points.length === 0) {
      setIsPlaying(false);
      return;
    }

    if (centroids.length === 0 || phase === 'idle') {
      const seeded = initializeCentroids(points, k, initMethod);
      setCentroids(seeded);
      setPhase('initialized');
      return;
    }

    if (phase === 'converged') {
      setIsPlaying(false);
      return;
    }

    if (phase === 'initialized' || phase === 'updated') {
      // E-step: Assign each point to nearest centroid
      const assigned = assignPointsToCentroids(points, centroids);
      setPoints(assigned.points);
      setReassignedCount(assigned.reassignedCount);
      setCurrentSse(assigned.sse);

      if (iteration > 0 && assigned.reassignedCount === 0 && maxShift < 1e-4) {
        setPhase('converged');
        setIsPlaying(false);
      } else {
        setPhase('assigned');
      }
      return;
    }

    if (phase === 'assigned') {
      // M-step: Move each centroid to the mean of its assigned points
      const updated = updateCentroidPositions(points, centroids);
      const nextIter = iteration + 1;

      setCentroids(updated.centroids);
      setMaxShift(updated.maxShift);
      setCurrentSse(updated.sse);
      setIteration(nextIter);
      setHistory((prev) => [
        ...prev,
        {
          iteration: nextIter,
          sse: updated.sse,
          reassigned: reassignedCount,
          maxShift: updated.maxShift,
        },
      ]);

      if (updated.maxShift < 1e-4 && reassignedCount === 0) {
        setPhase('converged');
        setIsPlaying(false);
      } else {
        setPhase('updated');
      }
    }
  }, [points, centroids, phase, k, initMethod, iteration, maxShift, reassignedCount]);

  // Run instantaneously to convergence while preserving full trail & SSE history
  const handleRunToConvergence = useCallback(() => {
    if (points.length === 0) return;
    setIsPlaying(false);

    let currCentroids =
      centroids.length > 0
        ? centroids
        : initializeCentroids(points, k, initMethod);
    let currPoints = points;
    let currIter = iteration;
    let currHistory = [...history];
    let lastReassigned = reassignedCount;
    let lastMaxShift = maxShift;
    let lastSse = currentSse ?? 0;

    // If currently mid-iteration (assigned), complete the M-step first
    if (phase === 'assigned') {
      const updated = updateCentroidPositions(currPoints, currCentroids);
      currCentroids = updated.centroids;
      currIter += 1;
      lastMaxShift = updated.maxShift;
      lastSse = updated.sse;
      currHistory.push({
        iteration: currIter,
        sse: updated.sse,
        reassigned: lastReassigned,
        maxShift: updated.maxShift,
      });
    }

    for (let step = 0; step < 80; step++) {
      const assigned = assignPointsToCentroids(currPoints, currCentroids);
      currPoints = assigned.points;
      lastReassigned = assigned.reassignedCount;
      lastSse = assigned.sse;

      if (currIter > 0 && lastReassigned === 0 && lastMaxShift < 1e-4) {
        break;
      }

      const updated = updateCentroidPositions(currPoints, currCentroids);
      currCentroids = updated.centroids;
      currIter += 1;
      lastMaxShift = updated.maxShift;
      lastSse = updated.sse;

      currHistory.push({
        iteration: currIter,
        sse: updated.sse,
        reassigned: lastReassigned,
        maxShift: updated.maxShift,
      });

      if (lastMaxShift < 1e-4 && lastReassigned === 0) {
        break;
      }
    }

    setPoints(currPoints);
    setCentroids(currCentroids);
    setIteration(currIter);
    setHistory(currHistory);
    setReassignedCount(lastReassigned);
    setMaxShift(lastMaxShift);
    setCurrentSse(lastSse);
    setPhase('converged');
  }, [
    points,
    centroids,
    k,
    initMethod,
    iteration,
    history,
    reassignedCount,
    maxShift,
    currentSse,
    phase,
  ]);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying) return;
    if (phase === 'converged' || points.length === 0) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      handleStep();
    }, speedMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, phase, points.length, speedMs, handleStep]);

  // Interactive canvas callbacks
  const handleAddPoint = useCallback(
    (x: number, y: number) => {
      setIsPlaying(false);
      setCsvFeedback(null);
      const id = nextPointIdRef.current++;

      setPoints((prev) => {
        const shouldAssign = phase !== 'idle' && phase !== 'initialized' && centroids.length > 0;
        let cluster = -1;
        if (shouldAssign) {
          let bestDist = Infinity;
          centroids.forEach((c, idx) => {
            const d = (x - c.x) ** 2 + (y - c.y) ** 2;
            if (d < bestDist) {
              bestDist = d;
              cluster = idx;
            }
          });
        }
        return [...prev, { id, x, y, cluster }];
      });

      if (phase === 'converged') {
        setPhase('assigned');
      } else if (phase === 'idle') {
        setPhase('initialized');
      }
    },
    [phase, centroids]
  );

  const handleEraseNear = useCallback((x: number, y: number, radius: number) => {
    setIsPlaying(false);
    const r2 = radius * radius;
    setPoints((prev) =>
      prev.filter((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > r2)
    );
    setPhase((prev) => (prev === 'converged' ? 'assigned' : prev));
  }, []);

  const handleDragCentroid = useCallback(
    (centroidId: number, x: number, y: number) => {
      setIsPlaying(false);
      setCentroids((prevCentroids) => {
        const nextCentroids = prevCentroids.map((c) =>
          c.id === centroidId
            ? {
                ...c,
                prevX: x,
                prevY: y,
                x,
                y,
                history: [{ x, y }],
              }
            : c
        );

        setPoints((prevPoints) => {
          if (prevPoints.length === 0) return prevPoints;
          const assigned = assignPointsToCentroids(prevPoints, nextCentroids);
          setCurrentSse(assigned.sse);
          setReassignedCount(assigned.reassignedCount);
          return assigned.points;
        });

        return nextCentroids;
      });
      setPhase('assigned');
    },
    []
  );

  // Local CSV Export & Import
  const handleExportCSV = useCallback(() => {
    if (points.length === 0) return;
    const csv = exportPointsToCSV(points);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kmeans-k${k}-n${points.length}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setCsvFeedback(`${points.length}点のデータをCSV出力しました`);
  }, [points, k]);

  const handleDownloadStandaloneHtml = useCallback(() => {
    const html = buildStandaloneHtml({
      points,
      k,
      pointCount,
      preset,
      initMethod,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kmeans-lab.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setCsvFeedback(
      '単一HTMLファイル（kmeans-lab.html）を保存しました。ファイルをダブルクリックすればオフラインでそのまま実行できます。'
    );
  }, [points, k, pointCount, preset, initMethod]);

  const handleImportCSV = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseCSVPoints(text);
        if (parsed.length < 2) {
          setCsvFeedback(
            '有効な2次元数値列（x, y）が見つかりませんでした。2列以上の数値CSVを選択してください。'
          );
          return;
        }
        nextPointIdRef.current = parsed.length + 100;
        setPreset('empty');
        setPointCount(Math.min(350, Math.max(30, parsed.length)));
        resetClusteringState(parsed, k, initMethod, true);
        setCsvFeedback(`ローカルCSVから ${parsed.length} 点を読み込みました`);
      };
      reader.readAsText(file);
    },
    [k, initMethod, resetClusteringState]
  );

  const handleComputeElbow = useCallback(() => {
    const analysis = runElbowAnalysis(points, 8, 5);
    setElbowResults(analysis.results);
    setSuggestedK(analysis.suggestedK);
  }, [points]);

  const handleSelectKFromElbow = useCallback(
    (selectedK: number) => {
      setK(selectedK);
      resetClusteringState(points, selectedK, initMethod, false);
      const el = document.getElementById('simulation');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [points, initMethod, resetClusteringState]
  );

  const handleTryPresetFromGuide = useCallback(
    (targetPreset: DatasetPreset, recommendedK: number) => {
      handlePresetChange(targetPreset, recommendedK);
      const el = document.getElementById('simulation');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [handlePresetChange]
  );

  // Derived metrics
  const clusterStats = useMemo(
    () => computeClusterStats(points, centroids),
    [points, centroids]
  );

  const silhouetteScore = useMemo(() => {
    if (phase === 'idle' || phase === 'initialized') return null;
    return computeSilhouetteScore(points, centroids.length);
  }, [points, centroids.length, phase]);

  const phaseInfo = PHASE_COPY[phase];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar: Strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          <a
            href="#simulation"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            K-Means Lab
          </a>

          <nav
            aria-label="メインナビゲーション"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#simulation"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              シミュレーション
            </a>
            <a
              href="#step-guide"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ステップ解説
            </a>
            <a
              href="#elbow-analysis"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              エルボー法分析
            </a>
            <a
              href="#algorithm-notes"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              アルゴリズム概要
            </a>
          </nav>

          <button
            type="button"
            onClick={handleDownloadStandaloneHtml}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="w-3.5 h-3.5" />
            単一HTMLを保存
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact Header Intro */}
        <section id="simulation" className="scroll-mt-20 pt-6 pb-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                k-means法クラスタリング・シミュレーション
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                ブラウザ上で完結するローカル実行デモ · 点の追加・重心の直接ドラッグ・ステップ実行に対応
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
              <span>N = {points.length}</span>
              <span aria-hidden="true">·</span>
              <span>K = {k}</span>
              <span aria-hidden="true">·</span>
              <span>{initMethod}</span>
            </div>
          </div>

          {/* Two-Zone Sandbox Layout (65% Stage / 35% Control Deck) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT ZONE: Interactive Stage */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              {/* Stage Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                {/* Interactive Canvas Tool Segmented Control */}
                <div
                  role="group"
                  aria-label="キャンバス操作ツール"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md"
                >
                  <button
                    type="button"
                    onClick={() => setTool('add')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      tool === 'add'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    点を追加
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool('move')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      tool === 'move'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    重心を移動
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool('erase')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      tool === 'erase'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    点を消去
                  </button>
                </div>

                {/* Display Overlays */}
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showVoronoi}
                      onChange={(e) => setShowVoronoi(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    ボロノイ領域
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showLinks}
                      onChange={(e) => setShowLinks(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    割当ライン
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showTrails}
                      onChange={(e) => setShowTrails(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    移動軌跡
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showGrid}
                      onChange={(e) => setShowGrid(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    グリッド
                  </label>
                </div>

                {/* Local CSV Actions */}
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleImportCSV}
                    className="hidden"
                    aria-label="CSVファイルを読み込む"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                    title="2列の数値CSV（x, y）をローカル読み込み"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    CSV読込
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    disabled={points.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                    title="現在の座標と割当結果をCSV保存"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV出力
                  </button>
                </div>
              </div>

              {csvFeedback && (
                <div className="flex items-center justify-between gap-4 px-4 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700">
                  <span>{csvFeedback}</span>
                  <button
                    type="button"
                    onClick={() => setCsvFeedback(null)}
                    className="text-slate-400 hover:text-slate-700 font-medium whitespace-nowrap"
                  >
                    閉じる
                  </button>
                </div>
              )}

              {/* Primary 2D Visualization Canvas */}
              <KMeansCanvas
                points={points}
                centroids={centroids}
                tool={tool}
                showVoronoi={showVoronoi}
                showLinks={showLinks}
                showTrails={showTrails}
                showGrid={showGrid}
                onAddPoint={handleAddPoint}
                onEraseNear={handleEraseNear}
                onDragCentroid={handleDragCentroid}
              />

              {/* Live Phase Context & Numeric Telemetry Strip */}
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-semibold text-blue-600">
                      {phaseInfo.label}
                    </div>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                      {phaseInfo.description}
                    </p>
                  </div>
                </div>

                {/* 4-column quantitative readout */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div>
                    <div className="text-xs text-slate-500">反復回数</div>
                    <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {iteration}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">誤差平方和（SSE）</div>
                    <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {currentSse !== null ? currentSse.toFixed(3) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">シルエット係数</div>
                    <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {silhouetteScore !== null ? silhouetteScore.toFixed(3) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">割当変更点数</div>
                    <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {phase === 'idle' || phase === 'initialized'
                        ? '—'
                        : reassignedCount}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT ZONE: Control & Concept Deck */}
            <aside className="lg:col-span-4 flex flex-col gap-5">
              {/* Playback Controls */}
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    実行コントロール
                  </h2>
                  <button
                    type="button"
                    onClick={handleReseedCentroids}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重心を再初期化
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleStep}
                    disabled={points.length === 0 || phase === 'converged'}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <StepForward className="w-4 h-4" />
                    次のステップ
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    disabled={points.length === 0 || phase === 'converged'}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                      isPlaying
                        ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                        : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        一時停止
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        自動再生
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRunToConvergence}
                  disabled={points.length === 0 || phase === 'converged'}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  収束まで一括実行
                </button>

                {/* Playback speed slider */}
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="speed-slider" className="text-slate-600 font-medium">
                      自動再生の間隔
                    </label>
                    <span className="font-mono tabular-nums text-slate-700">
                      {speedMs} ms / step
                    </span>
                  </div>
                  <input
                    id="speed-slider"
                    type="range"
                    min={150}
                    max={1100}
                    step={50}
                    value={speedMs}
                    onChange={(e) => setSpeedMs(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                </div>
              </div>

              {/* Parameters & Dataset Selection */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  パラメータ設定
                </h2>

                {/* K Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="k-slider" className="font-medium text-slate-700">
                      クラスター数（K）
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {k} クラスター
                    </span>
                  </div>
                  <input
                    id="k-slider"
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={k}
                    onChange={(e) => handleKChange(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1 px-0.5">
                    {[2, 3, 4, 5, 6, 7, 8].map((val) => (
                      <span key={val}>{val}</span>
                    ))}
                  </div>
                </div>

                {/* Point Count Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="n-slider" className="font-medium text-slate-700">
                      生成データ点数（N）
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pointCount} 点
                    </span>
                  </div>
                  <input
                    id="n-slider"
                    type="range"
                    min={30}
                    max={350}
                    step={10}
                    value={pointCount}
                    onChange={(e) => handlePointCountChange(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                </div>

                {/* Initialization Method Segmented Control */}
                <div>
                  <div className="text-xs font-medium text-slate-700 mb-2">
                    重心初期化アルゴリズム
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => handleInitMethodChange('kmeans++')}
                      className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        initMethod === 'kmeans++'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      k-means++
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInitMethodChange('random')}
                      className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        initMethod === 'random'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ランダム（Forgy）
                    </button>
                  </div>
                </div>

                {/* Dataset Presets */}
                <div className="pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="text-xs font-medium text-slate-700">
                      データセット分布
                    </div>
                    <button
                      type="button"
                      onClick={handleRegenerateData}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" />
                      データ再生成
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DATASET_OPTIONS.map((opt) => {
                      const active = preset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handlePresetChange(opt.id)}
                          className={`text-left px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap truncate ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                    {DATASET_OPTIONS.find((d) => d.id === preset)?.shortDesc}
                  </p>
                </div>
              </div>

              {/* Live SSE Convergence Curve */}
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    SSE 収束推移
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {history.length > 0
                      ? `最新 ${history[history.length - 1].sse.toFixed(3)}`
                      : '未実行'}
                  </span>
                </div>
                <SseChart history={history} />
              </div>

              {/* Cluster Breakdown Table */}
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    クラスター別統計
                  </h2>
                  <span className="text-xs text-slate-500">
                    重心座標と割当点数
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="text-left font-medium py-1.5 pr-2">ID</th>
                        <th className="text-right font-medium py-1.5 px-2">点数</th>
                        <th className="text-right font-medium py-1.5 px-2">重心 (x, y)</th>
                        <th className="text-right font-medium py-1.5 pl-2">群内SSE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {clusterStats.map((stat) => (
                        <tr key={stat.id}>
                          <td
                            className={`py-1.5 pr-2 font-semibold ${stat.textClass}`}
                          >
                            {stat.label}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-800">
                            {stat.count}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-600">
                            ({stat.x.toFixed(2)}, {stat.y.toFixed(2)})
                          </td>
                          <td className="py-1.5 pl-2 text-right text-slate-700">
                            {stat.sse.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* Below-the-fold Educational Modules (ordered to match top navigation) */}
        <StepGuideSection phase={phase} />

        <ElbowAnalyzer
          results={elbowResults}
          suggestedK={suggestedK}
          activeK={k}
          pointCount={points.length}
          onCompute={handleComputeElbow}
          onSelectK={handleSelectKFromElbow}
        />

        <AlgorithmNotesSection onTryPreset={handleTryPresetFromGuide} />
      </main>

      {/* Quiet minimal footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>K-Means Lab · ブラウザ内ローカル実行クラスタリングデモ</span>
          <span>外部通信なし · すべての計算とCSV処理はクライアント端末上で完結します</span>
        </div>
      </footer>
    </div>
  );
}
