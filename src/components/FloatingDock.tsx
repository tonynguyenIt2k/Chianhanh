import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

export type DockTone = 'rose' | 'amber' | 'teal' | 'violet';

export interface DockItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  badge?: number;
  tone?: DockTone;
  onClick: () => void;
}

interface Props {
  items: DockItem[];
  ariaLabel?: string;
  className?: string;
}

const DROPLET_BG_CLASSES: Record<DockTone, string> = {
  rose: 'bg-rose-400/20 dark:bg-rose-400/28',
  amber: 'bg-amber-400/22 dark:bg-amber-400/28',
  teal: 'bg-teal-400/20 dark:bg-teal-400/28',
  violet: 'bg-violet-400/20 dark:bg-violet-400/28',
};

const ACTIVE_TEXT_CLASSES: Record<DockTone, string> = {
  rose: 'text-rose-600 dark:text-rose-200',
  amber: 'text-amber-700 dark:text-amber-200',
  teal: 'text-teal-700 dark:text-teal-200',
  violet: 'text-violet-700 dark:text-violet-200',
};

// Module-level memory so the glass droplet glides continuously even when swapping between Bạn & Nhóm screens
let lastKnownDroplet: { left: number; width: number; itemCount: number } | null = null;

/**
 * Builds a capsule (pill) signed-distance-field optical refraction displacement map
 * encoded into R (dx) and G (dy) channels (128 = zero displacement) so real page content
 * behind the dock bends, compresses, and disperses chromatically around the curved glass rim.
 */
function buildCapsuleRefractionMap(width: number, height: number): string {
  const w = Math.max(40, Math.round(width));
  const h = Math.max(24, Math.round(height));
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;

  const radius = h / 2;
  const bezel = radius * 0.58;
  const halfW = w / 2;
  const halfH = h / 2;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5;
      const cx = Math.min(Math.max(px, radius), w - radius);
      const cy = halfH;

      const vx = px - cx;
      const vy = py - cy;
      const dist = Math.hypot(vx, vy);
      const distFromEdge = Math.max(0, radius - dist);

      let dx = 0;
      let dy = 0;

      if (distFromEdge < bezel && dist > 0.001) {
        const nx = vx / dist;
        const ny = vy / dist;
        const t = 1 - distFromEdge / bezel;
        const mag = Math.pow(t, 1.85);
        dx = -nx * mag;
        dy = -ny * mag;
      } else {
        const relX = (px - halfW) / Math.max(1, halfW);
        const relY = (py - halfH) / Math.max(1, halfH);
        dx = -relX * 0.07;
        dy = -relY * 0.09;
      }

      const idx = (y * w + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(128 + dx * 127)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dy * 127)));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

export function FloatingDock({ items, ariaLabel = 'Điều hướng nhanh', className = '' }: Props) {
  const rawId = useId();
  const filterId = `liquid-glass-lens-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const navRef = useRef<HTMLElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((i) => i.active);
    return idx >= 0 ? idx : 0;
  }, [items]);

  // Measured slot bounds for every button inside <nav>
  const [slots, setSlots] = useState<Array<{ left: number; width: number }>>([]);

  // Current animated droplet position (initialized from previous dock when switching Bạn <-> Nhóm)
  const [droplet, setDroplet] = useState<{ left: number; width: number; ready: boolean }>(() =>
    lastKnownDroplet && lastKnownDroplet.itemCount === items.length
      ? { left: lastKnownDroplet.left, width: lastKnownDroplet.width, ready: true }
      : { left: 6, width: 0, ready: false }
  );
  const [animateDroplet, setAnimateDroplet] = useState(
    Boolean(lastKnownDroplet && lastKnownDroplet.itemCount === items.length)
  );

  // Interactive finger/mouse glide state ("lướt qua lướt lại như iOS")
  const [isDragging, setIsDragging] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number>(activeIndex);
  const [dragStretch, setDragStretch] = useState<number>(1);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    lastClientX: number;
    pressedIndex: number;
    didDrag: boolean;
    navLeft: number;
    navWidth: number;
    pointerOffsetInDroplet: number;
  } | null>(null);

  const measureLayout = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const rect = navEl.getBoundingClientRect();
    const nextW = Math.round(rect.width);
    const nextH = Math.round(rect.height);
    if (nextW > 0 && nextH > 0) {
      setSize((prev) =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    }

    const nextSlots = items.map((_, idx) => {
      const btn = buttonRefs.current[idx];
      if (!btn) return { left: 6, width: 72 };
      return { left: btn.offsetLeft, width: btn.offsetWidth };
    });
    setSlots(nextSlots);
  }, [items]);

  useLayoutEffect(() => {
    measureLayout();
  }, [measureLayout]);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measureLayout);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [measureLayout]);

  // Snap / glide droplet smoothly to active tab whenever activeIndex or layout updates (and not dragging)
  useEffect(() => {
    if (isDragging) return;
    if (snapBackTimerRef.current !== null) {
      window.clearTimeout(snapBackTimerRef.current);
      snapBackTimerRef.current = null;
    }
    const target = slots[activeIndex];
    if (!target || target.width <= 0) return;

    setHoverIndex(activeIndex);

    // If this dock mounted with a cached position from the previous screen, let frame 0 paint old pos then spring to new pos!
    const rafId = window.requestAnimationFrame(() => {
      setAnimateDroplet(true);
      setDroplet({ left: target.left, width: target.width, ready: true });
      lastKnownDroplet = { left: target.left, width: target.width, itemCount: items.length };
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeIndex, slots, isDragging, items.length]);

  const dispMapUrl = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return '';
    return buildCapsuleRefractionMap(size.width, size.height);
  }, [size.width, size.height]);

  const findSlotIndexAtX = useCallback(
    (localX: number) => {
      if (slots.length === 0) return activeIndex;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < slots.length; i++) {
        const center = slots[i].left + slots[i].width / 2;
        const dist = Math.abs(localX - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [slots, activeIndex]
  );

  const snapBackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (snapBackTimerRef.current !== null) {
        window.clearTimeout(snapBackTimerRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const navEl = navRef.current;
    if (!navEl || slots.length === 0) return;

    if (snapBackTimerRef.current !== null) {
      window.clearTimeout(snapBackTimerRef.current);
      snapBackTimerRef.current = null;
    }

    const rect = navEl.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const pressedIdx = findSlotIndexAtX(localX);
    const activeSlot = slots[activeIndex] || slots[pressedIdx];

    // If user starts pressing right on the active droplet, keep their finger offset; otherwise center droplet on finger when dragging
    const onActiveDroplet =
      localX >= activeSlot.left && localX <= activeSlot.left + activeSlot.width;

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      lastClientX: e.clientX,
      pressedIndex: pressedIdx,
      didDrag: false,
      navLeft: rect.left,
      navWidth: rect.width,
      pointerOffsetInDroplet: onActiveDroplet
        ? localX - activeSlot.left
        : activeSlot.width / 2,
    };

    try {
      navEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture not supported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || slots.length === 0) return;

    const dxTotal = Math.abs(e.clientX - drag.startClientX);
    const dxStep = e.clientX - drag.lastClientX;
    drag.lastClientX = e.clientX;

    if (!drag.didDrag && dxTotal >= 4) {
      drag.didDrag = true;
      setIsDragging(true);
      setAnimateDroplet(false);
    }

    if (!drag.didDrag) return;

    const localX = e.clientX - drag.navLeft;
    const targetIdx = findSlotIndexAtX(localX);
    setHoverIndex(targetIdx);

    const targetSlot = slots[targetIdx];
    const minLeft = slots[0].left;
    const maxLeft = slots[slots.length - 1].left + slots[slots.length - 1].width - targetSlot.width;

    let desiredLeft = localX - drag.pointerOffsetInDroplet;
    // Soft iOS-style rubber-band resistance past the left/right edges
    if (desiredLeft < minLeft) {
      desiredLeft = minLeft - Math.pow(minLeft - desiredLeft, 0.65) * 0.45;
    } else if (desiredLeft > maxLeft) {
      desiredLeft = maxLeft + Math.pow(desiredLeft - maxLeft, 0.65) * 0.45;
    }

    // Subtle liquid stretch proportional to glide velocity
    const velocityStretch = Math.min(1.13, 1.05 + Math.abs(dxStep) * 0.008);
    setDragStretch(velocityStretch);
    setDroplet({ left: desiredLeft, width: targetSlot.width, ready: true });
    lastKnownDroplet = { left: desiredLeft, width: targetSlot.width, itemCount: items.length };
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    try {
      navRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const wasDragging = drag.didDrag;
    setIsDragging(false);
    setDragStretch(1);
    setAnimateDroplet(true);

    if (cancelled) {
      const currentSlot = slots[activeIndex];
      if (currentSlot) {
        setHoverIndex(activeIndex);
        setDroplet({ left: currentSlot.left, width: currentSlot.width, ready: true });
      }
      return;
    }

    const chosenIdx = wasDragging
      ? findSlotIndexAtX(e.clientX - drag.navLeft)
      : drag.pressedIndex;
    const chosenSlot = slots[chosenIdx];
    const chosenItem = items[chosenIdx];

    if (chosenSlot) {
      setHoverIndex(chosenIdx);
      setDroplet({ left: chosenSlot.left, width: chosenSlot.width, ready: true });
      lastKnownDroplet = {
        left: chosenSlot.left,
        width: chosenSlot.width,
        itemCount: items.length,
      };
    }

    if (chosenItem) {
      chosenItem.onClick();
    }

    // If this dock stays mounted and the chosen button was an action (not a tab switch), spring the droplet back smoothly
    const currentActiveSlot = slots[activeIndex];
    if (currentActiveSlot && chosenIdx !== activeIndex) {
      snapBackTimerRef.current = window.setTimeout(() => {
        snapBackTimerRef.current = null;
        if (dragRef.current) return;
        setHoverIndex(activeIndex);
        setAnimateDroplet(true);
        setDroplet({ left: currentActiveSlot.left, width: currentActiveSlot.width, ready: true });
        lastKnownDroplet = {
          left: currentActiveSlot.left,
          width: currentActiveSlot.width,
          itemCount: items.length,
        };
      }, 220);
    }
  };

  if (items.length === 0) return null;

  const isCompact = items.length >= 5;
  const visualIndex = isDragging ? hoverIndex : activeIndex;
  const activeTone: DockTone = items[visualIndex]?.tone || items[activeIndex]?.tone || 'rose';

  return (
    <div
      className={`fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.25rem)] pointer-events-none ${className}`}
    >
      {/* Hidden SVG Optical Refraction Filter (Displacement Map + RGB Chromatic Dispersion) */}
      {dispMapUrl && size.width > 0 && size.height > 0 && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="pointer-events-none absolute top-0 left-0"
        >
          <defs>
            <filter
              id={filterId}
              x="0"
              y="0"
              width={size.width}
              height={size.height}
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={dispMapUrl}
                x="0"
                y="0"
                width={size.width}
                height={size.height}
                preserveAspectRatio="none"
                result="dispMap"
              />

              {/* Red channel: strongest edge bend */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale="36"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispR"
              />
              <feColorMatrix
                in="dispR"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="redOnly"
              />

              {/* Green channel: middle edge bend */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale="28"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispG"
              />
              <feColorMatrix
                in="dispG"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="greenOnly"
              />

              {/* Blue channel: softer edge bend (creates real prismatic chromatic aberration!) */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale="20"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispB"
              />
              <feColorMatrix
                in="dispB"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="blueOnly"
              />

              <feBlend in="redOnly" in2="greenOnly" mode="screen" result="rg" />
              <feBlend in="rg" in2="blueOnly" mode="screen" result="refracted" />
              <feColorMatrix in="refracted" type="saturate" values="1.25" />
            </filter>
          </defs>
        </svg>
      )}

      <nav
        ref={navRef}
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        className="pointer-events-auto liquid-glass-dock flex items-center gap-0.5 sm:gap-1 p-1.5 select-none touch-none"
      >
        {/* Layer 1: Soft optical blur */}
        <span aria-hidden="true" className="liquid-glass-blur" />

        {/* Layer 2: Real curved-glass optical refraction & chromatic dispersion */}
        {dispMapUrl && size.width > 0 && size.height > 0 && (
          <span
            aria-hidden="true"
            className="liquid-glass-lens"
            style={{
              backdropFilter: `url(#${filterId})`,
              WebkitBackdropFilter: `url(#${filterId})`,
            }}
          />
        )}

        {/* Layer 3: Curved glass specular catchlights & prismatic rim */}
        <span aria-hidden="true" className="liquid-glass-specular" />
        <span aria-hidden="true" className="liquid-glass-refract-ring" />

        {/* Layer 4: Sliding iOS 26 Liquid Glass Droplet Indicator */}
        {droplet.ready && droplet.width > 0 && (
          <span
            aria-hidden="true"
            className={`liquid-glass-droplet ${DROPLET_BG_CLASSES[activeTone]} ${
              isDragging ? 'liquid-glass-droplet-dragging' : ''
            }`}
            style={{
              width: `${droplet.width}px`,
              transform: `translate3d(${droplet.left}px, 0, 0) scale(${
                isDragging ? `${dragStretch}, 1.07` : '1, 1'
              })`,
              transition:
                animateDroplet && !isDragging
                  ? 'transform 420ms cubic-bezier(0.32, 1.28, 0.42, 1), width 360ms cubic-bezier(0.32, 1.28, 0.42, 1), background-color 240ms ease, box-shadow 240ms ease'
                  : 'background-color 180ms ease, box-shadow 180ms ease',
            }}
          />
        )}

        {items.map((item, idx) => {
          const Icon = item.icon;
          const tone = item.tone || 'rose';
          const isHighlighted = isDragging ? hoverIndex === idx : Boolean(item.active);

          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              onClick={(e) => {
                // Pointer events handle mouse/touch; keep keyboard Enter/Space support cleanly
                if (e.detail === 0) {
                  item.onClick();
                }
              }}
              aria-current={item.active ? 'page' : undefined}
              className={`relative z-10 flex flex-col items-center justify-center rounded-full transition-all duration-200 ${
                isCompact
                  ? 'px-2.5 sm:px-3.5 py-2 min-w-[60px] sm:min-w-[70px] gap-0.5'
                  : 'px-4 sm:px-5 py-2 min-w-[78px] sm:min-w-[88px] gap-1'
              } ${
                isHighlighted
                  ? `${ACTIVE_TEXT_CLASSES[tone]} ${isDragging ? 'scale-105' : ''}`
                  : 'text-[#3A2D46] dark:text-[#DDD2EA] hover:text-[#2D2235] dark:hover:text-[#FFF8FB]'
              }`}
            >
              <span className="relative flex items-center justify-center pointer-events-none">
                <Icon
                  className={`${isCompact ? 'w-[19px] h-[19px]' : 'w-5 h-5'} drop-shadow-[0_1px_2px_rgba(255,255,255,0.75)] dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]`}
                />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono font-bold flex items-center justify-center shadow-xs">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span
                className={`font-display font-bold leading-none tracking-tight whitespace-nowrap pointer-events-none [text-shadow:0_1px_4px_rgba(255,255,255,0.9)] dark:[text-shadow:0_1px_6px_rgba(0,0,0,0.75)] ${
                  isCompact ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
