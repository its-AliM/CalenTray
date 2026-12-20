import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

let sharedCtx: CanvasRenderingContext2D | null = null;
const offsetCache = new Map<string, number>();
let fontsListenerAttached = false;
const fontLoadedCallbacks = new Set<() => void>();

function getCanvasCtx(): CanvasRenderingContext2D | null {
  if (sharedCtx) return sharedCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  sharedCtx = canvas.getContext('2d');
  return sharedCtx;
}

function attachFontsListener(): void {
  if (fontsListenerAttached || typeof document === 'undefined' || !document.fonts) {
    return;
  }
  fontsListenerAttached = true;
  document.fonts.ready.then(() => {
    offsetCache.clear();
    fontLoadedCallbacks.forEach((cb) => cb());
  });
}

/**
 * Returns the vertical translateY delta (in CSS px) needed to align a glyph's
 * actual rendered ink bounding-box center with the font layout box center.
 * Uses a single shared offscreen canvas and memoized cache for O(1) repeats.
 */
export function getOpticalOffset(element: HTMLElement, textOverride?: string): number {
  const text = (textOverride ?? element.textContent ?? '').trim();
  if (!text) return 0;

  const style = getComputedStyle(element);
  const fontSpec = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const cacheKey = `${fontSpec}|${text}`;
  const cached = offsetCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const ctx = getCanvasCtx();
  if (!ctx) return 0;

  ctx.font = fontSpec;
  const metrics = ctx.measureText(text);

  if (
    typeof metrics.actualBoundingBoxAscent !== 'number' ||
    typeof metrics.actualBoundingBoxDescent !== 'number' ||
    typeof metrics.fontBoundingBoxAscent !== 'number' ||
    typeof metrics.fontBoundingBoxDescent !== 'number'
  ) {
    return 0;
  }

  // Measured upward from the alphabetic baseline:
  const inkCenter = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  const fontBoxCenter = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;

  // Positive translateY moves ink down when the ink sits higher than the font box center.
  const rawDelta = inkCenter - fontBoxCenter;
  const delta = Number.isFinite(rawDelta) ? Math.round(rawDelta * 4) / 4 : 0;

  // Cap cache size to prevent unbounded growth during rapid dynamic edits.
  if (offsetCache.size > 512) {
    offsetCache.clear();
  }
  offsetCache.set(cacheKey, delta);
  return delta;
}

interface OpticalNumProps {
  children: string | number;
  className?: string;
  style?: React.CSSProperties;
  /** Change this key if font/size/weight on an ancestor changes dynamically. */
  measureKey?: string | number;
}

export const OpticalNum: React.FC<OpticalNumProps> = ({
  children,
  className = '',
  style,
  measureKey,
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [dy, setDy] = useState(0);
  const [fontTick, setFontTick] = useState(0);
  const text = String(children);

  useEffect(() => {
    attachFontsListener();
    const bump = () => setFontTick((t) => t + 1);
    fontLoadedCallbacks.add(bump);
    return () => {
      fontLoadedCallbacks.delete(bump);
    };
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = getOpticalOffset(el, text);
    setDy((prev) => (prev === next ? prev : next));
  }, [text, measureKey, fontTick]);

  return (
    <span
      ref={ref}
      className={`inline-block leading-none ${className}`}
      style={{
        ...style,
        transform: dy !== 0 ? `translateY(${dy}px)` : undefined,
      }}
    >
      {text}
    </span>
  );
};
