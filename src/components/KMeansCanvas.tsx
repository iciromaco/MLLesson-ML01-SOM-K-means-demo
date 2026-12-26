import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLUSTER_PALETTE,
  Centroid,
  Point2D,
  clamp01,
  computeVoronoiPolygons,
} from '../lib/kmeans';

export type CanvasTool = 'add' | 'move' | 'erase';

interface KMeansCanvasProps {
  points: Point2D[];
  centroids: Centroid[];
  tool: CanvasTool;
  showVoronoi: boolean;
  showLinks: boolean;
  showTrails: boolean;
  showGrid: boolean;
  onAddPoint: (x: number, y: number) => void;
  onEraseNear: (x: number, y: number, radius: number) => void;
  onDragCentroid: (centroidId: number, x: number, y: number) => void;
}

const PAD = { left: 40, right: 16, top: 16, bottom: 30 };

export const KMeansCanvas: React.FC<KMeansCanvasProps> = ({
  points,
  centroids,
  tool,
  showVoronoi,
  showLinks,
  showTrails,
  showGrid,
  onAddPoint,
  onEraseNear,
  onDragCentroid,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 760, height: 540 });
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCentroidId, setHoveredCentroidId] = useState<number | null>(null);
  const [draggingCentroidId, setDraggingCentroidId] = useState<number | null>(null);

  const isPointerDownRef = useRef(false);
  const lastSprayRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Smooth visual interpolation for centroids when stepping
  const animRef = useRef<{
    startTime: number;
    duration: number;
    from: Array<{ x: number; y: number }>;
    to: Array<{ x: number; y: number }>;
    active: boolean;
  }>({
    startTime: 0,
    duration: 240,
    from: [],
    to: [],
    active: false,
  });

  const displayCentroidsRef = useRef<Array<{ x: number; y: number }>>([]);

  // Observe container resize for sharp High-DPI rendering
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Trigger smooth centroid glide animation when centroids prop updates
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const prevDisplay = displayCentroidsRef.current;
    const sameLength = prevDisplay.length === centroids.length;

    if (
      draggingCentroidId !== null ||
      prefersReduced ||
      !sameLength ||
      centroids.length === 0
    ) {
      displayCentroidsRef.current = centroids.map((c) => ({ x: c.x, y: c.y }));
      animRef.current.active = false;
      return;
    }

    const moved = centroids.some(
      (c, i) =>
        Math.hypot(c.x - prevDisplay[i].x, c.y - prevDisplay[i].y) > 1e-4
    );

    if (!moved) {
      displayCentroidsRef.current = centroids.map((c) => ({ x: c.x, y: c.y }));
      animRef.current.active = false;
      return;
    }

    animRef.current = {
      startTime: performance.now(),
      duration: 220,
      from: prevDisplay.map((p) => ({ ...p })),
      to: centroids.map((c) => ({ x: c.x, y: c.y })),
      active: true,
    };
  }, [centroids, draggingCentroidId]);

  // Coordinate conversions: math [0, 1] x [0, 1] (y up) <-> canvas pixels
  const plotWidth = Math.max(10, size.width - PAD.left - PAD.right);
  const plotHeight = Math.max(10, size.height - PAD.top - PAD.bottom);

  const toCanvasX = useCallback(
    (x: number) => PAD.left + x * plotWidth,
    [plotWidth]
  );
  const toCanvasY = useCallback(
    (y: number) => PAD.top + (1 - y) * plotHeight,
    [plotHeight]
  );

  const toDataCoords = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const x = (px - PAD.left) / plotWidth;
      const y = 1 - (py - PAD.top) / plotHeight;
      return {
        x: clamp01(x, 0.015),
        y: clamp01(y, 0.015),
        rawX: x,
        rawY: y,
        px,
        py,
      };
    },
    [plotWidth, plotHeight]
  );

  const findHitCentroid = useCallback(
    (px: number, py: number, thresholdPx = 22): number | null => {
      let bestId: number | null = null;
      let bestDist = thresholdPx;
      for (const c of centroids) {
        const cx = toCanvasX(c.x);
        const cy = toCanvasY(c.y);
        const d = Math.hypot(px - cx, py - cy);
        if (d < bestDist) {
          bestDist = d;
          bestId = c.id;
        }
      }
      return bestId;
    },
    [centroids, toCanvasX, toCanvasY]
  );

  // Main render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const drawFrame = (now: number) => {
      let visualCentroids: Array<{ x: number; y: number }>;

      if (animRef.current.active) {
        const elapsed = now - animRef.current.startTime;
        const rawT = Math.min(1, elapsed / animRef.current.duration);
        // Smooth ease-out cubic
        const t = 1 - Math.pow(1 - rawT, 3);
        visualCentroids = animRef.current.to.map((target, i) => {
          const start = animRef.current.from[i] ?? target;
          return {
            x: start.x + (target.x - start.x) * t,
            y: start.y + (target.y - start.y) * t,
          };
        });
        displayCentroidsRef.current = visualCentroids;
        if (rawT >= 1) {
          animRef.current.active = false;
        }
      } else {
        visualCentroids =
          displayCentroidsRef.current.length === centroids.length
            ? displayCentroidsRef.current
            : centroids.map((c) => ({ x: c.x, y: c.y }));
      }

      const dpr = window.devicePixelRatio || 1;
      if (
        canvas.width !== Math.round(size.width * dpr) ||
        canvas.height !== Math.round(size.height * dpr)
      ) {
        canvas.width = Math.round(size.width * dpr);
        canvas.height = Math.round(size.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Clear background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size.width, size.height);

      // Clip interior plot area for Voronoi & overlays
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD.left, PAD.top, plotWidth, plotHeight);
      ctx.clip();

      // Plot interior background
      ctx.fillStyle = '#FAFBFD';
      ctx.fillRect(PAD.left, PAD.top, plotWidth, plotHeight);

      // 1. Voronoi regions & bisector boundaries
      if (showVoronoi && visualCentroids.length > 0) {
        const polys = computeVoronoiPolygons(visualCentroids);
        polys.forEach((poly, idx) => {
          if (poly.length < 3) return;
          const style = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
          ctx.beginPath();
          poly.forEach((pt, pIdx) => {
            const cx = toCanvasX(pt.x);
            const cy = toCanvasY(pt.y);
            if (pIdx === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.closePath();
          ctx.fillStyle = style.fillRgba;
          ctx.fill();
        });

        // Subtle crisp Voronoi boundaries
        ctx.save();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        polys.forEach((poly) => {
          if (poly.length < 3) return;
          ctx.beginPath();
          poly.forEach((pt, pIdx) => {
            const cx = toCanvasX(pt.x);
            const cy = toCanvasY(pt.y);
            if (pIdx === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.closePath();
          ctx.stroke();
        });
        ctx.restore();
      }

      // 2. Coordinate Grid inside plot
      if (showGrid) {
        ctx.save();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 5; i++) {
          const val = i * 0.2;
          const gx = Math.round(toCanvasX(val)) + 0.5;
          const gy = Math.round(toCanvasY(val)) + 0.5;

          ctx.beginPath();
          ctx.moveTo(gx, PAD.top);
          ctx.lineTo(gx, PAD.top + plotHeight);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(PAD.left, gy);
          ctx.lineTo(PAD.left + plotWidth, gy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Assignment lines (point -> centroid)
      if (showLinks && visualCentroids.length > 0) {
        ctx.save();
        ctx.lineWidth = 1;
        for (const p of points) {
          if (p.cluster < 0 || p.cluster >= visualCentroids.length) continue;
          const c = visualCentroids[p.cluster];
          const style = CLUSTER_PALETTE[p.cluster % CLUSTER_PALETTE.length];
          ctx.strokeStyle = style.lineRgba;
          ctx.beginPath();
          ctx.moveTo(toCanvasX(p.x), toCanvasY(p.y));
          ctx.lineTo(toCanvasX(c.x), toCanvasY(c.y));
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Data points
      for (const p of points) {
        const px = toCanvasX(p.x);
        const py = toCanvasY(p.y);
        const isAssigned = p.cluster >= 0 && p.cluster < CLUSTER_PALETTE.length;
        const fill = isAssigned ? CLUSTER_PALETTE[p.cluster].hex : '#64748B';

        ctx.beginPath();
        ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.lineWidth = 1.25;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      }

      // 5. Centroid movement trails
      if (showTrails && centroids.length > 0) {
        centroids.forEach((c, idx) => {
          if (c.history.length < 2) return;
          const style = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
          const currentPos = visualCentroids[idx] ?? { x: c.x, y: c.y };

          ctx.save();
          ctx.strokeStyle = style.hex;
          ctx.lineWidth = 1.75;
          ctx.setLineDash([3, 3]);
          ctx.globalAlpha = 0.72;

          ctx.beginPath();
          c.history.forEach((h, hIdx) => {
            const isLast = hIdx === c.history.length - 1;
            const hx = toCanvasX(isLast ? currentPos.x : h.x);
            const hy = toCanvasY(isLast ? currentPos.y : h.y);
            if (hIdx === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          });
          ctx.stroke();

          // Small markers at past positions
          ctx.setLineDash([]);
          c.history.slice(0, -1).forEach((h, hIdx) => {
            const hx = toCanvasX(h.x);
            const hy = toCanvasY(h.y);
            ctx.beginPath();
            ctx.arc(hx, hy, hIdx === 0 ? 3.2 : 2.2, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = style.hex;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          });
          ctx.restore();
        });
      }

      // 6. Centroid markers (distinct white-haloed diamonds with explicit C1..C8 labels)
      centroids.forEach((c, idx) => {
        const pos = visualCentroids[idx] ?? { x: c.x, y: c.y };
        const cx = toCanvasX(pos.x);
        const cy = toCanvasY(pos.y);
        const style = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
        const isActive =
          draggingCentroidId === c.id || hoveredCentroidId === c.id;
        const r = isActive ? 13 : 11;

        ctx.save();

        // Subtle focus ring when hovered/dragged
        if (isActive) {
          ctx.beginPath();
          ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = style.fillRgba;
          ctx.fill();
          ctx.strokeStyle = style.hex;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Crisp outer shadow & white halo
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;

        // Diamond / rotated square silhouette distinguishes centroids from circular points
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r, cy);
        ctx.closePath();
        ctx.fillStyle = style.hex;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Inner label (C1..C8) for dual-coded color-blind legibility
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(style.label, cx, cy + 0.5);

        ctx.restore();
      });

      ctx.restore(); // End clip

      // Plot frame border
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        PAD.left + 0.5,
        PAD.top + 0.5,
        plotWidth - 1,
        plotHeight - 1
      );

      // Axis ticks & numeric labels
      ctx.fillStyle = '#64748B';
      ctx.font = '400 11px "IBM Plex Mono", monospace';

      // X-axis labels
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let i = 0; i <= 5; i++) {
        const val = i * 0.2;
        const x = toCanvasX(val);
        ctx.fillText(val.toFixed(1), x, PAD.top + plotHeight + 8);
      }

      // Y-axis labels
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= 5; i++) {
        const val = i * 0.2;
        const y = toCanvasY(val);
        ctx.fillText(val.toFixed(1), PAD.left - 8, y);
      }

      ctx.restore();

      if (animRef.current.active) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    size,
    points,
    centroids,
    showVoronoi,
    showLinks,
    showTrails,
    showGrid,
    plotWidth,
    plotHeight,
    toCanvasX,
    toCanvasY,
    hoveredCentroidId,
    draggingCentroidId,
  ]);

  // Pointer interaction handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = toDataCoords(e.clientX, e.clientY);
    if (!coords) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;

    // Allow grabbing a centroid directly in 'move' mode OR if clicking right on a centroid in 'add' mode
    const hitId = findHitCentroid(coords.px, coords.py, tool === 'move' ? 30 : 18);
    if (hitId !== null && tool !== 'erase') {
      setDraggingCentroidId(hitId);
      onDragCentroid(hitId, coords.x, coords.y);
      return;
    }

    if (tool === 'move' && centroids.length > 0) {
      // Snap nearest centroid to clicked location in move mode
      let nearestId = centroids[0].id;
      let nearestDist = Infinity;
      for (const c of centroids) {
        const d = Math.hypot(c.x - coords.x, c.y - coords.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestId = c.id;
        }
      }
      setDraggingCentroidId(nearestId);
      onDragCentroid(nearestId, coords.x, coords.y);
      return;
    }

    if (tool === 'add') {
      if (
        coords.rawX >= 0 &&
        coords.rawX <= 1 &&
        coords.rawY >= 0 &&
        coords.rawY <= 1
      ) {
        onAddPoint(coords.x, coords.y);
        lastSprayRef.current = { x: coords.x, y: coords.y, time: performance.now() };
      }
    } else if (tool === 'erase') {
      onEraseNear(coords.x, coords.y, 0.045);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = toDataCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (
      coords.rawX >= 0 &&
      coords.rawX <= 1 &&
      coords.rawY >= 0 &&
      coords.rawY <= 1
    ) {
      setHoverCoord({ x: coords.x, y: coords.y });
    } else {
      setHoverCoord(null);
    }

    if (draggingCentroidId !== null) {
      onDragCentroid(draggingCentroidId, coords.x, coords.y);
      return;
    }

    const hitId = findHitCentroid(coords.px, coords.py, tool === 'move' ? 28 : 18);
    setHoveredCentroidId(hitId);

    if (!isPointerDownRef.current) return;

    if (tool === 'add') {
      const now = performance.now();
      const last = lastSprayRef.current;
      const movedEnough =
        !last ||
        Math.hypot(coords.x - last.x, coords.y - last.y) > 0.025 ||
        now - last.time > 90;
      if (
        movedEnough &&
        coords.rawX >= 0 &&
        coords.rawX <= 1 &&
        coords.rawY >= 0 &&
        coords.rawY <= 1
      ) {
        // Slight jitter when dragging so dragged strokes create natural mini-clusters
        const jx = clamp01(coords.x + (Math.random() - 0.5) * 0.015, 0.02);
        const jy = clamp01(coords.y + (Math.random() - 0.5) * 0.015, 0.02);
        onAddPoint(jx, jy);
        lastSprayRef.current = { x: coords.x, y: coords.y, time: now };
      }
    } else if (tool === 'erase') {
      onEraseNear(coords.x, coords.y, 0.045);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isPointerDownRef.current = false;
    lastSprayRef.current = null;
    if (draggingCentroidId !== null) {
      setDraggingCentroidId(null);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave = () => {
    setHoverCoord(null);
    setHoveredCentroidId(null);
    isPointerDownRef.current = false;
    lastSprayRef.current = null;
  };

  const cursorClass =
    draggingCentroidId !== null
      ? 'cursor-grabbing'
      : hoveredCentroidId !== null && tool !== 'erase'
        ? 'cursor-grab'
        : tool === 'add'
          ? 'cursor-crosshair'
          : tool === 'erase'
            ? 'cursor-cell'
            : 'cursor-move';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[420px] sm:h-[490px] lg:h-[540px] bg-white rounded-lg border border-slate-200 overflow-hidden select-none touch-none"
    >
      <canvas
        ref={canvasRef}
        className={`block w-full h-full ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        aria-label="k-meansクラスタリングの2次元インタラクティブキャンバス"
      />

      {/* Empty canvas guidance */}
      {points.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="bg-white/95 border border-slate-200 rounded-lg px-5 py-3.5 text-center shadow-sm max-w-xs">
            <p className="text-sm font-semibold text-slate-800">
              キャンバスをクリック・ドラッグして点を配置
            </p>
            <p className="mt-1 text-xs text-slate-500">
              または右パネルからプリセットデータを選択してください
            </p>
          </div>
        </div>
      )}

      {/* Subtle coordinate readout */}
      <div className="pointer-events-none absolute bottom-9 right-5 bg-white/90 border border-slate-200/80 rounded px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-600">
        {hoverCoord
          ? `x: ${hoverCoord.x.toFixed(2)}, y: ${hoverCoord.y.toFixed(2)}`
          : `N = ${points.length} · K = ${centroids.length}`}
      </div>
    </div>
  );
};
