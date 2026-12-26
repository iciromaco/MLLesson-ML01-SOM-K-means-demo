export interface Point2D {
  id: number;
  x: number; // Normalized [0, 1]
  y: number; // Normalized [0, 1]
  cluster: number; // -1 if unassigned, otherwise 0..K-1
}

export interface Centroid {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  history: Array<{ x: number; y: number }>;
}

export type DatasetPreset =
  | 'blobs'
  | 'anisotropic'
  | 'moons'
  | 'rings'
  | 'uniform'
  | 'empty';

export type InitMethod = 'kmeans++' | 'random';

export type AlgorithmPhase =
  | 'idle'
  | 'initialized'
  | 'assigned'
  | 'updated'
  | 'converged';

export interface ClusterStat {
  id: number;
  label: string;
  count: number;
  x: number;
  y: number;
  sse: number;
  color: string;
  textClass: string;
}

export interface IterationRecord {
  iteration: number;
  sse: number;
  reassigned: number;
  maxShift: number;
}

export interface ElbowPoint {
  k: number;
  sse: number;
  silhouette: number | null;
}

export interface ClusterStyle {
  id: number;
  label: string;
  name: string;
  hex: string;
  textClass: string;
  fillRgba: string;
  lineRgba: string;
}

export const CLUSTER_PALETTE: ClusterStyle[] = [
  {
    id: 0,
    label: 'C1',
    name: 'コバルト',
    hex: '#2563EB',
    textClass: 'text-blue-600',
    fillRgba: 'rgba(37, 99, 235, 0.085)',
    lineRgba: 'rgba(37, 99, 235, 0.28)',
  },
  {
    id: 1,
    label: 'C2',
    name: 'バーミリオン',
    hex: '#EA580C',
    textClass: 'text-orange-600',
    fillRgba: 'rgba(234, 88, 12, 0.085)',
    lineRgba: 'rgba(234, 88, 12, 0.28)',
  },
  {
    id: 2,
    label: 'C3',
    name: 'エメラルド',
    hex: '#059669',
    textClass: 'text-emerald-600',
    fillRgba: 'rgba(5, 150, 105, 0.085)',
    lineRgba: 'rgba(5, 150, 105, 0.28)',
  },
  {
    id: 3,
    label: 'C4',
    name: 'バイオレット',
    hex: '#7C3AED',
    textClass: 'text-violet-600',
    fillRgba: 'rgba(124, 58, 237, 0.085)',
    lineRgba: 'rgba(124, 58, 237, 0.28)',
  },
  {
    id: 4,
    label: 'C5',
    name: 'クリムゾン',
    hex: '#DB2777',
    textClass: 'text-pink-600',
    fillRgba: 'rgba(219, 39, 119, 0.085)',
    lineRgba: 'rgba(219, 39, 119, 0.28)',
  },
  {
    id: 5,
    label: 'C6',
    name: 'ティール',
    hex: '#0891B2',
    textClass: 'text-cyan-700',
    fillRgba: 'rgba(8, 145, 178, 0.085)',
    lineRgba: 'rgba(8, 145, 178, 0.28)',
  },
  {
    id: 6,
    label: 'C7',
    name: 'アンバー',
    hex: '#CA8A04',
    textClass: 'text-amber-700',
    fillRgba: 'rgba(202, 138, 4, 0.085)',
    lineRgba: 'rgba(202, 138, 4, 0.28)',
  },
  {
    id: 7,
    label: 'C8',
    name: 'スレート',
    hex: '#475569',
    textClass: 'text-slate-600',
    fillRgba: 'rgba(71, 85, 105, 0.085)',
    lineRgba: 'rgba(71, 85, 105, 0.28)',
  },
];

export const DATASET_OPTIONS: Array<{
  id: DatasetPreset;
  label: string;
  shortDesc: string;
}> = [
  { id: 'blobs', label: '塊（ガウス）', shortDesc: '4つの明確な塊。k-means法が最も得意とする構造' },
  { id: 'anisotropic', label: '密度・広がり差', shortDesc: '楕円形や密度の異なる3群。境界の偏りを観察' },
  { id: 'moons', label: '三日月（2群）', shortDesc: '非線形な三日月形。直線境界（ボロノイ）の限界を確認' },
  { id: 'rings', label: '同心円', shortDesc: '内外の二重リング。距離ベースの分割の弱点を体験' },
  { id: 'uniform', label: '一様ランダム', shortDesc: '自然な塊がない分布。ボロノイ分割の挙動を確認' },
  { id: 'empty', label: '空キャンバス', shortDesc: 'クリックやドラッグで自由に点を配置して実験' },
];

export function clamp01(val: number, margin = 0.03): number {
  return Math.max(margin, Math.min(1 - margin, val));
}

function gaussianRandom(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function sqDist(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.sqrt(sqDist(ax, ay, bx, by));
}

export function generateDataset(preset: DatasetPreset, count: number): Point2D[] {
  if (preset === 'empty') {
    return [];
  }

  const points: Point2D[] = [];
  let nextId = 1;

  if (preset === 'blobs') {
    const centers = [
      { x: 0.26 + (Math.random() - 0.5) * 0.07, y: 0.28 + (Math.random() - 0.5) * 0.07, sx: 0.068, sy: 0.068 },
      { x: 0.74 + (Math.random() - 0.5) * 0.07, y: 0.26 + (Math.random() - 0.5) * 0.07, sx: 0.072, sy: 0.065 },
      { x: 0.28 + (Math.random() - 0.5) * 0.07, y: 0.74 + (Math.random() - 0.5) * 0.07, sx: 0.065, sy: 0.072 },
      { x: 0.72 + (Math.random() - 0.5) * 0.07, y: 0.72 + (Math.random() - 0.5) * 0.07, sx: 0.075, sy: 0.068 },
    ];
    for (let i = 0; i < count; i++) {
      const c = centers[i % centers.length];
      points.push({
        id: nextId++,
        x: clamp01(c.x + gaussianRandom() * c.sx),
        y: clamp01(c.y + gaussianRandom() * c.sy),
        cluster: -1,
      });
    }
  } else if (preset === 'anisotropic') {
    // 1 dense compact cluster, 1 elongated diagonal cluster, 1 wide sparse cluster
    const compactCount = Math.floor(count * 0.35);
    const diagCount = Math.floor(count * 0.4);
    const wideCount = count - compactCount - diagCount;

    for (let i = 0; i < compactCount; i++) {
      points.push({
        id: nextId++,
        x: clamp01(0.22 + gaussianRandom() * 0.04),
        y: clamp01(0.3 + gaussianRandom() * 0.04),
        cluster: -1,
      });
    }
    for (let i = 0; i < diagCount; i++) {
      const u = gaussianRandom() * 0.14;
      const v = gaussianRandom() * 0.025;
      const angle = -Math.PI / 5;
      const rx = u * Math.cos(angle) - v * Math.sin(angle);
      const ry = u * Math.sin(angle) + v * Math.cos(angle);
      points.push({
        id: nextId++,
        x: clamp01(0.56 + rx),
        y: clamp01(0.66 + ry),
        cluster: -1,
      });
    }
    for (let i = 0; i < wideCount; i++) {
      points.push({
        id: nextId++,
        x: clamp01(0.76 + gaussianRandom() * 0.095),
        y: clamp01(0.28 + gaussianRandom() * 0.095),
        cluster: -1,
      });
    }
  } else if (preset === 'moons') {
    const half = Math.floor(count / 2);
    for (let i = 0; i < half; i++) {
      const t = Math.random() * Math.PI;
      const noiseX = gaussianRandom() * 0.028;
      const noiseY = gaussianRandom() * 0.028;
      const x = 0.38 + Math.cos(t) * 0.24 + noiseX;
      const y = 0.56 - Math.sin(t) * 0.24 + noiseY;
      points.push({ id: nextId++, x: clamp01(x), y: clamp01(y), cluster: -1 });
    }
    for (let i = half; i < count; i++) {
      const t = Math.random() * Math.PI;
      const noiseX = gaussianRandom() * 0.028;
      const noiseY = gaussianRandom() * 0.028;
      const x = 0.62 - Math.cos(t) * 0.24 + noiseX;
      const y = 0.44 + Math.sin(t) * 0.24 + noiseY;
      points.push({ id: nextId++, x: clamp01(x), y: clamp01(y), cluster: -1 });
    }
  } else if (preset === 'rings') {
    const innerCount = Math.floor(count * 0.38);
    for (let i = 0; i < innerCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 0.13 + gaussianRandom() * 0.022;
      points.push({
        id: nextId++,
        x: clamp01(0.5 + Math.cos(angle) * r),
        y: clamp01(0.5 + Math.sin(angle) * r),
        cluster: -1,
      });
    }
    for (let i = innerCount; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 0.34 + gaussianRandom() * 0.026;
      points.push({
        id: nextId++,
        x: clamp01(0.5 + Math.cos(angle) * r),
        y: clamp01(0.5 + Math.sin(angle) * r),
        cluster: -1,
      });
    }
  } else {
    // uniform
    for (let i = 0; i < count; i++) {
      points.push({
        id: nextId++,
        x: 0.06 + Math.random() * 0.88,
        y: 0.06 + Math.random() * 0.88,
        cluster: -1,
      });
    }
  }

  return points;
}

export function initializeCentroids(
  points: Point2D[],
  k: number,
  method: InitMethod
): Centroid[] {
  const centroids: Centroid[] = [];

  if (points.length === 0) {
    // Place centroids in a clean balanced ring on an empty canvas
    for (let i = 0; i < k; i++) {
      const angle = (i / k) * Math.PI * 2 - Math.PI / 2;
      const x = clamp01(0.5 + Math.cos(angle) * 0.24);
      const y = clamp01(0.5 + Math.sin(angle) * 0.24);
      centroids.push({
        id: i,
        x,
        y,
        prevX: x,
        prevY: y,
        history: [{ x, y }],
      });
    }
    return centroids;
  }

  const effectiveK = Math.min(k, Math.max(1, points.length));

  if (method === 'random') {
    // Forgy initialization: sample distinct points randomly
    const indices = new Set<number>();
    while (indices.size < effectiveK) {
      indices.add(Math.floor(Math.random() * points.length));
    }
    let idx = 0;
    for (const pIdx of indices) {
      const p = points[pIdx];
      centroids.push({
        id: idx++,
        x: p.x,
        y: p.y,
        prevX: p.x,
        prevY: p.y,
        history: [{ x: p.x, y: p.y }],
      });
    }
  } else {
    // k-means++ probabilistic D^2 seeding
    const chosenIndices = new Set<number>();
    const firstIdx = Math.floor(Math.random() * points.length);
    chosenIndices.add(firstIdx);
    const first = points[firstIdx];
    centroids.push({
      id: 0,
      x: first.x,
      y: first.y,
      prevX: first.x,
      prevY: first.y,
      history: [{ x: first.x, y: first.y }],
    });

    while (centroids.length < effectiveK) {
      const distances = new Float64Array(points.length);
      let sumD2 = 0;

      for (let i = 0; i < points.length; i++) {
        if (chosenIndices.has(i)) {
          distances[i] = 0;
          continue;
        }
        let minD2 = Infinity;
        for (const c of centroids) {
          const d2 = sqDist(points[i].x, points[i].y, c.x, c.y);
          if (d2 < minD2) minD2 = d2;
        }
        distances[i] = minD2;
        sumD2 += minD2;
      }

      let pickedIdx = -1;
      if (sumD2 <= 1e-12) {
        // Fallback if points overlap identically
        for (let i = 0; i < points.length; i++) {
          if (!chosenIndices.has(i)) {
            pickedIdx = i;
            break;
          }
        }
      } else {
        let r = Math.random() * sumD2;
        for (let i = 0; i < points.length; i++) {
          r -= distances[i];
          if (r <= 0 && !chosenIndices.has(i)) {
            pickedIdx = i;
            break;
          }
        }
        if (pickedIdx === -1) {
          for (let i = points.length - 1; i >= 0; i--) {
            if (!chosenIndices.has(i)) {
              pickedIdx = i;
              break;
            }
          }
        }
      }

      if (pickedIdx === -1) break;
      chosenIndices.add(pickedIdx);
      const p = points[pickedIdx];
      centroids.push({
        id: centroids.length,
        x: p.x,
        y: p.y,
        prevX: p.x,
        prevY: p.y,
        history: [{ x: p.x, y: p.y }],
      });
    }
  }

  // If user requested more K than points, fill remainder symmetrically
  while (centroids.length < k) {
    const id = centroids.length;
    const x = 0.15 + Math.random() * 0.7;
    const y = 0.15 + Math.random() * 0.7;
    centroids.push({
      id,
      x,
      y,
      prevX: x,
      prevY: y,
      history: [{ x, y }],
    });
  }

  return centroids;
}

export function assignPointsToCentroids(
  points: Point2D[],
  centroids: Centroid[]
): {
  points: Point2D[];
  reassignedCount: number;
  sse: number;
} {
  if (centroids.length === 0) {
    return {
      points: points.map((p) => ({ ...p, cluster: -1 })),
      reassignedCount: 0,
      sse: 0,
    };
  }

  let reassignedCount = 0;
  let sse = 0;

  const updatedPoints = points.map((p) => {
    let bestCluster = 0;
    let bestDist2 = Infinity;

    for (let i = 0; i < centroids.length; i++) {
      const d2 = sqDist(p.x, p.y, centroids[i].x, centroids[i].y);
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestCluster = i;
      }
    }

    if (p.cluster !== bestCluster) {
      reassignedCount++;
    }
    sse += bestDist2;

    return {
      ...p,
      cluster: bestCluster,
    };
  });

  return {
    points: updatedPoints,
    reassignedCount,
    sse,
  };
}

export function updateCentroidPositions(
  points: Point2D[],
  centroids: Centroid[]
): {
  centroids: Centroid[];
  maxShift: number;
  sse: number;
} {
  const sumsX = new Float64Array(centroids.length);
  const sumsY = new Float64Array(centroids.length);
  const counts = new Int32Array(centroids.length);

  for (const p of points) {
    if (p.cluster >= 0 && p.cluster < centroids.length) {
      sumsX[p.cluster] += p.x;
      sumsY[p.cluster] += p.y;
      counts[p.cluster]++;
    }
  }

  let maxShift = 0;

  const nextCentroids = centroids.map((c, idx) => {
    const count = counts[idx];
    if (count === 0) {
      return {
        ...c,
        prevX: c.x,
        prevY: c.y,
      };
    }

    const nextX = sumsX[idx] / count;
    const nextY = sumsY[idx] / count;
    const shift = dist(c.x, c.y, nextX, nextY);
    if (shift > maxShift) {
      maxShift = shift;
    }

    return {
      ...c,
      prevX: c.x,
      prevY: c.y,
      x: nextX,
      y: nextY,
      history: [...c.history, { x: nextX, y: nextY }],
    };
  });

  // Compute updated SSE after centroid movement
  let sse = 0;
  for (const p of points) {
    if (p.cluster >= 0 && p.cluster < nextCentroids.length) {
      const c = nextCentroids[p.cluster];
      sse += sqDist(p.x, p.y, c.x, c.y);
    }
  }

  return {
    centroids: nextCentroids,
    maxShift,
    sse,
  };
}

export function computeClusterStats(
  points: Point2D[],
  centroids: Centroid[]
): ClusterStat[] {
  return centroids.map((c, idx) => {
    let count = 0;
    let sse = 0;
    for (const p of points) {
      if (p.cluster === idx) {
        count++;
        sse += sqDist(p.x, p.y, c.x, c.y);
      }
    }
    const style = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
    return {
      id: idx,
      label: style.label,
      count,
      x: c.x,
      y: c.y,
      sse,
      color: style.hex,
      textClass: style.textClass,
    };
  });
}

export function computeSilhouetteScore(
  points: Point2D[],
  k: number
): number | null {
  if (k < 2 || points.length < 3) return null;

  // Verify at least 2 clusters have points
  const clusterCounts = new Int32Array(k);
  for (const p of points) {
    if (p.cluster >= 0 && p.cluster < k) {
      clusterCounts[p.cluster]++;
    }
  }
  let nonEmpty = 0;
  for (let i = 0; i < k; i++) {
    if (clusterCounts[i] > 0) nonEmpty++;
  }
  if (nonEmpty < 2) return null;

  // Compute exact silhouette for up to 360 points (takes <2ms)
  const sample =
    points.length > 360
      ? points.filter((_, idx) => idx % Math.ceil(points.length / 360) === 0)
      : points;

  const n = sample.length;
  let totalS = 0;
  let validCount = 0;

  for (let i = 0; i < n; i++) {
    const pi = sample[i];
    if (pi.cluster < 0 || pi.cluster >= k) continue;

    const clusterDistSum = new Float64Array(k);
    const clusterMemberCount = new Int32Array(k);

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const pj = sample[j];
      if (pj.cluster < 0 || pj.cluster >= k) continue;
      const d = dist(pi.x, pi.y, pj.x, pj.y);
      clusterDistSum[pj.cluster] += d;
      clusterMemberCount[pj.cluster]++;
    }

    const ownCount = clusterMemberCount[pi.cluster];
    if (ownCount === 0) {
      // Singleton cluster contributes 0 by convention
      validCount++;
      continue;
    }
    const a = clusterDistSum[pi.cluster] / ownCount;

    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === pi.cluster || clusterMemberCount[c] === 0) continue;
      const avgD = clusterDistSum[c] / clusterMemberCount[c];
      if (avgD < b) b = avgD;
    }

    if (!Number.isFinite(b)) continue;
    const denom = Math.max(a, b);
    const s = denom > 1e-12 ? (b - a) / denom : 0;
    totalS += s;
    validCount++;
  }

  return validCount > 0 ? totalS / validCount : null;
}

/**
 * Exact 2D Voronoi cell computation via Sutherland-Hodgman half-plane clipping
 * inside the unit square [0, 1] x [0, 1]. Extremely fast for K <= 12 and
 * renders razor-sharp boundaries at any display pixel density.
 */
export function computeVoronoiPolygons(
  centroids: Array<{ x: number; y: number }>
): Array<Array<{ x: number; y: number }>> {
  const n = centroids.length;
  if (n === 0) return [];

  const unitSquare: Array<{ x: number; y: number }> = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];

  return centroids.map((ci, i) => {
    let poly = unitSquare;

    for (let j = 0; j < n; j++) {
      if (i === j || poly.length === 0) continue;
      const cj = centroids[j];
      const dx = cj.x - ci.x;
      const dy = cj.y - ci.y;
      if (dx * dx + dy * dy < 1e-12) continue;

      const mx = (ci.x + cj.x) * 0.5;
      const my = (ci.y + cj.y) * 0.5;

      // Half-plane condition: (p - m) · (cj - ci) <= 0  (closer to ci than cj)
      const isInside = (p: { x: number; y: number }) =>
        (p.x - mx) * dx + (p.y - my) * dy <= 1e-9;

      const nextPoly: Array<{ x: number; y: number }> = [];
      for (let e = 0; e < poly.length; e++) {
        const curr = poly[e];
        const prev = poly[(e + poly.length - 1) % poly.length];
        const currIn = isInside(curr);
        const prevIn = isInside(prev);

        if (currIn !== prevIn) {
          const prevVal = (prev.x - mx) * dx + (prev.y - my) * dy;
          const currVal = (curr.x - mx) * dx + (curr.y - my) * dy;
          const t = prevVal / (prevVal - currVal);
          nextPoly.push({
            x: prev.x + t * (curr.x - prev.x),
            y: prev.y + t * (curr.y - prev.y),
          });
        }
        if (currIn) {
          nextPoly.push(curr);
        }
      }
      poly = nextPoly;
    }

    return poly;
  });
}

/**
 * Runs complete local k-means++ optimization across K = 1..maxK (best of `trials` runs)
 * to produce the Elbow (SSE vs K) and Silhouette analysis curves.
 */
export function runElbowAnalysis(
  points: Point2D[],
  maxK = 8,
  trials = 5
): {
  results: ElbowPoint[];
  suggestedK: number | null;
} {
  if (points.length < 2) {
    return { results: [], suggestedK: null };
  }

  const limitK = Math.min(maxK, points.length);
  const results: ElbowPoint[] = [];

  for (let k = 1; k <= limitK; k++) {
    let bestSse = Infinity;
    let bestPoints: Point2D[] = points;

    const runs = k === 1 ? 1 : trials;
    for (let t = 0; t < runs; t++) {
      let centroids = initializeCentroids(points, k, 'kmeans++');
      let currentPoints = points.map((p) => ({ ...p, cluster: -1 }));
      let sse = Infinity;

      for (let iter = 0; iter < 50; iter++) {
        const assigned = assignPointsToCentroids(currentPoints, centroids);
        currentPoints = assigned.points;
        const updated = updateCentroidPositions(currentPoints, centroids);
        centroids = updated.centroids;
        sse = updated.sse;

        if (assigned.reassignedCount === 0 && updated.maxShift < 1e-4) {
          break;
        }
      }

      if (sse < bestSse) {
        bestSse = sse;
        bestPoints = currentPoints;
      }
    }

    const silhouette = k >= 2 ? computeSilhouetteScore(bestPoints, k) : null;
    results.push({ k, sse: bestSse, silhouette });
  }

  // Determine suggested elbow K via max distance from chord (K=1 .. K=limitK)
  let suggestedK: number | null = null;
  if (results.length >= 3) {
    const first = results[0];
    const last = results[results.length - 1];
    const kSpan = last.k - first.k || 1;
    const sseSpan = first.sse - last.sse || 1;

    let bestDist = -1;
    for (let i = 1; i < results.length - 1; i++) {
      const nx = (results[i].k - first.k) / kSpan;
      const ny = (results[i].sse - last.sse) / sseSpan;
      // Line from (0, 1) to (1, 0) is x + y - 1 = 0
      const perpDist = Math.abs(nx + ny - 1) / Math.SQRT2;
      if (perpDist > bestDist) {
        bestDist = perpDist;
        suggestedK = results[i].k;
      }
    }
  } else if (results.length === 2) {
    suggestedK = 2;
  }

  return { results, suggestedK };
}

export function exportPointsToCSV(points: Point2D[]): string {
  const header = 'id,x,y,cluster';
  const rows = points.map(
    (p) => `${p.id},${p.x.toFixed(5)},${p.y.toFixed(5)},${p.cluster >= 0 ? `C${p.cluster + 1}` : 'unassigned'}`
  );
  return [header, ...rows].join('\n');
}

export function parseCSVPoints(csvText: string): Point2D[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const raw: Array<{ x: number; y: number }> = [];

  for (const line of lines) {
    const parts = line.split(/[,\t;]+/).map((s) => s.trim());
    if (parts.length < 2) continue;

    // Try (x, y) first; if 3+ columns where col 0 looks like an integer ID and col 1,2 are numbers
    let x = Number(parts[0]);
    let y = Number(parts[1]);

    if (parts.length >= 3 && !Number.isNaN(Number(parts[1])) && !Number.isNaN(Number(parts[2]))) {
      // Check if header was id,x,y... or first col is sequential integer
      const p0 = Number(parts[0]);
      if (Number.isInteger(p0) && p0 >= 0 && Number.isFinite(Number(parts[2]))) {
        x = Number(parts[1]);
        y = Number(parts[2]);
      }
    }

    if (Number.isFinite(x) && Number.isFinite(y)) {
      raw.push({ x, y });
    }
  }

  if (raw.length === 0) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const r of raw) {
    if (r.x < minX) minX = r.x;
    if (r.x > maxX) maxX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.y > maxY) maxY = r.y;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const alreadyNormalized = minX >= 0 && maxX <= 1 && minY >= 0 && maxY <= 1 && (spanX > 0.1 || spanY > 0.1);

  return raw.slice(0, 600).map((r, i) => ({
    id: i + 1,
    x: alreadyNormalized
      ? clamp01(r.x, 0.02)
      : spanX > 1e-9
        ? 0.08 + ((r.x - minX) / spanX) * 0.84
        : 0.5,
    y: alreadyNormalized
      ? clamp01(r.y, 0.02)
      : spanY > 1e-9
        ? 0.08 + ((r.y - minY) / spanY) * 0.84
        : 0.5,
    cluster: -1,
  }));
}
