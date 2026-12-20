import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Droplet } from 'lucide-react';
import { hexToRgba, rgbaToHex, rgbToHex } from '../themes';

const HEX_ANY_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const QUICK_SWATCHES = [
  '#0F766E',
  '#2563EB',
  '#7C3AED',
  '#E11D48',
  '#D97706',
  '#111827',
  '#FFFFFF',
  '#00000000',
];

const CHECKER_BG: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(148,163,184,0.35) 25%, transparent 25%), ' +
    'linear-gradient(-45deg, rgba(148,163,184,0.35) 25%, transparent 25%), ' +
    'linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.35) 75%), ' +
    'linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.35) 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
};

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
        break;
      case gn:
        h = ((bn - rn) / d + 2) / 6;
        break;
      case bn:
        h = ((rn - gn) / d + 4) / 6;
        break;
    }
  }
  const s = max === 0 ? 0 : d / max;
  return { h: h * 360, s, v: max };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

export interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value.toUpperCase());
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const svRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const rgba = hexToRgba(HEX_ANY_RE.test(value) ? value : '#0F766E');
  const [hsv, setHsv] = useState(() => rgbToHsv(rgba.r, rgba.g, rgba.b));
  const [alpha, setAlpha] = useState(rgba.a);

  useEffect(() => {
    setText(value.toUpperCase());
    if (HEX_ANY_RE.test(value)) {
      const next = hexToRgba(value);
      setHsv((prev) => {
        const curRgb = hsvToRgb(prev.h, prev.s, prev.v);
        if (curRgb.r === next.r && curRgb.g === next.g && curRgb.b === next.b) {
          return prev;
        }
        // Keep hue stable when saturation or value drops to 0
        const computed = rgbToHsv(next.r, next.g, next.b);
        return {
          h: computed.s === 0 ? prev.h : computed.h,
          s: computed.s,
          v: computed.v,
        };
      });
      setAlpha(next.a);
    }
  }, [value]);

  const emitHsva = useCallback(
    (h: number, s: number, v: number, a: number) => {
      const rgb = hsvToRgb(h, s, v);
      const hex = rgbaToHex(rgb.r, rgb.g, rgb.b, a);
      setText(hex);
      onChange(hex);
    },
    [onChange],
  );

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popW = 228;
    const popH = 266;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.left;
    if (left + popW > vw - 10) left = vw - popW - 10;
    if (left < 10) left = 10;
    let top = rect.bottom + 6;
    if (top + popH > vh - 10) {
      top = Math.max(10, rect.top - popH - 6);
    }
    setPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        popoverRef.current?.contains(t) ||
        triggerRef.current?.contains(t)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const updateSvFromClient = (clientX: number, clientY: number) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    setHsv((prev) => {
      const next = { ...prev, s, v };
      emitHsva(next.h, next.s, next.v, alpha);
      return next;
    });
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    updateSvFromClient(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateSvFromClient(e.clientX, e.clientY);
  };

  const pureHueRgb = hsvToRgb(hsv.h, 1, 1);
  const pureHueHex = rgbToHex(pureHueRgb.r, pureHueRgb.g, pureHueRgb.b);
  const curRgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const curSolidHex = rgbToHex(curRgb.r, curRgb.g, curRgb.b);
  const alphaPct = Math.round(alpha * 100);
  const displayCssColor = `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a.toFixed(3)})`;

  return (
    <div>
      <label
        className="text-[10.5px] font-semibold block mb-1"
        style={{ color: 'var(--text-muted)' }}
      >
        {label}
      </label>
      <div
        className="h-[34px] flex items-center gap-1.5 px-2 rounded-[9px]"
        style={{
          background: 'var(--bg-elevated)',
          border: open ? '1px solid var(--accent-ring)' : '1px solid var(--border)',
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="انتخاب رنگ"
          className="relative w-7 h-6 rounded-[7px] overflow-hidden shrink-0 cursor-pointer box-border"
          style={{
            ...CHECKER_BG,
            border: '1px solid rgba(148, 163, 184, 0.55)',
          }}
        >
          <span
            className="absolute inset-0 block"
            style={{ background: displayCssColor }}
          />
        </button>
        <input
          type="text"
          dir="ltr"
          maxLength={9}
          value={text}
          onChange={(e) => {
            const raw = e.target.value.trim();
            setText(raw.toUpperCase());
            if (HEX_ANY_RE.test(raw)) {
              onChange(raw.toUpperCase());
            }
          }}
          onBlur={() => {
            if (!HEX_ANY_RE.test(text)) {
              setText(value.toUpperCase());
            }
          }}
          className="w-full bg-transparent text-[11px] font-mono outline-none"
          style={{ color: 'var(--text)' }}
        />
        {rgba.a < 0.995 && (
          <span
            className="text-[9.5px] ltr-num font-semibold shrink-0 px-1 py-0.5 rounded-[5px]"
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent-text)',
            }}
          >
            {Math.round(rgba.a * 100)}%
          </span>
        )}
      </div>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="fixed z-[9999] w-[228px] p-2.5 rounded-[14px] shadow-2xl space-y-2.5 animate-fade-slide select-none"
            style={{
              top: pos.top,
              left: pos.left,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            {/* 2D Saturation / Value Picker */}
            <div
              ref={svRef}
              onPointerDown={handleSvPointerDown}
              onPointerMove={handleSvPointerMove}
              className="relative w-full h-[116px] rounded-[9px] overflow-hidden cursor-crosshair touch-none"
              style={{
                backgroundColor: pureHueHex,
                backgroundImage:
                  'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #FFFFFF, rgba(255,255,255,0))',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <span
                className="pointer-events-none absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  background: curSolidHex,
                }}
              />
            </div>

            {/* Hue Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[9.5px]" style={{ color: 'var(--text-subtle)' }}>
                <span>طیف رنگ</span>
                <span className="ltr-num">{Math.round(hsv.h)}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={hsv.h}
                onChange={(e) => {
                  const h = Number(e.target.value);
                  setHsv((prev) => {
                    const next = { ...prev, h };
                    emitHsva(next.h, next.s, next.v, alpha);
                    return next;
                  });
                }}
                className="calentray-color-slider w-full h-3 rounded-full appearance-none cursor-pointer"
                style={{
                  background:
                    'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                }}
              />
            </div>

            {/* Alpha / Opacity Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[9.5px]" style={{ color: 'var(--text-subtle)' }}>
                <span className="flex items-center gap-1">
                  <Droplet className="w-2.5 h-2.5" />
                  شفافیت
                </span>
                <span className="ltr-num font-semibold" style={{ color: 'var(--accent-text)' }}>
                  {alphaPct}%
                </span>
              </div>
              <div
                className="relative h-3 rounded-full overflow-hidden"
                style={{
                  ...CHECKER_BG,
                  border: '1px solid rgba(148, 163, 184, 0.45)',
                }}
              >
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(to right, rgba(${curRgb.r},${curRgb.g},${curRgb.b},0), ${curSolidHex})`,
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={alphaPct}
                  onChange={(e) => {
                    const nextA = Number(e.target.value) / 100;
                    setAlpha(nextA);
                    emitHsva(hsv.h, hsv.s, hsv.v, nextA);
                  }}
                  className="calentray-color-slider relative z-10 w-full h-3 appearance-none bg-transparent cursor-pointer block"
                />
              </div>
            </div>

            {/* Quick Swatches (including transparent) */}
            <div className="grid grid-cols-8 gap-1 pt-0.5">
              {QUICK_SWATCHES.map((sw) => {
                const isTransparent = sw === '#00000000';
                const active = value.toUpperCase() === sw.toUpperCase();
                return (
                  <button
                    key={sw}
                    type="button"
                    title={isTransparent ? 'شفاف کامل' : sw}
                    onClick={() => {
                      const next = hexToRgba(sw);
                      setHsv(rgbToHsv(next.r, next.g, next.b));
                      setAlpha(next.a);
                      setText(sw.toUpperCase());
                      onChange(sw.toUpperCase());
                    }}
                    className="relative h-5 rounded-[6px] overflow-hidden cursor-pointer flex items-center justify-center box-border"
                    style={{
                      ...CHECKER_BG,
                      border: active
                        ? '1.5px solid var(--accent-text)'
                        : '1px solid rgba(148, 163, 184, 0.45)',
                    }}
                  >
                    <span
                      className="absolute inset-0"
                      style={{ background: isTransparent ? 'transparent' : sw }}
                    />
                    {isTransparent && (
                      <span className="relative z-10 w-full h-[1.5px] bg-rose-500 rotate-45 block" />
                    )}
                    {active && !isTransparent && (
                      <Check
                        className="relative z-10 w-3 h-3 drop-shadow"
                        style={{
                          color:
                            sw.toUpperCase() === '#FFFFFF' ? '#0F172A' : '#FFFFFF',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
