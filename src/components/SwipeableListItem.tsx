import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export type SwipeActionTone = 'rose' | 'amber' | 'teal' | 'violet' | 'slate';

export interface SwipeAction {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: SwipeActionTone;
  disabled?: boolean;
  onClick: () => void;
}

interface Props {
  children: React.ReactNode;
  actions: SwipeAction[];
  onClick?: () => void;
  variant?: 'card' | 'row';
  selected?: boolean;
  fullSwipeToDelete?: boolean;
  className?: string;
  contentClassName?: string;
}

const ACTION_BG: Record<SwipeActionTone, string> = {
  rose: 'bg-rose-500 hover:bg-rose-600 active:bg-rose-700 text-white',
  amber: 'bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white',
  teal: 'bg-teal-500 hover:bg-teal-600 active:bg-teal-700 text-white',
  violet: 'bg-violet-500 hover:bg-violet-600 active:bg-violet-700 text-white',
  slate: 'bg-[#201A29] hover:bg-[#3B2E4E] dark:bg-[#3A2D4A] dark:hover:bg-[#493A5E] text-white',
};

const ACTION_WIDTH = 70;

// Coordinate open rows globally so swiping one item open closes any previously opened item (iOS behavior)
const openRowListeners = new Set<(openedId: string | null) => void>();

function notifyRowOpened(id: string | null) {
  for (const listener of openRowListeners) {
    listener(id);
  }
}

export function SwipeableListItem({
  children,
  actions,
  onClick,
  variant = 'card',
  selected = false,
  fullSwipeToDelete = true,
  className = '',
  contentClassName = '',
}: Props) {
  const rowId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [fullSwipeArmed, setFullSwipeArmed] = useState(false);

  const totalActionWidth = actions.length * ACTION_WIDTH;
  const hasActions = actions.length > 0;
  const destructiveAction = fullSwipeToDelete
    ? [...actions].reverse().find((a) => a.tone === 'rose' && !a.disabled)
    : undefined;

  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffset: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    cardWidth: number;
    armedHapticPlayed: boolean;
    locked: 'none' | 'horizontal' | 'vertical';
    moved: boolean;
  } | null>(null);

  const suppressClickRef = useRef(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onOtherOpen = (openedId: string | null) => {
      if (openedId !== rowId) {
        setOffsetX(0);
        setFullSwipeArmed(false);
      }
    };
    openRowListeners.add(onOtherOpen);
    return () => {
      openRowListeners.delete(onOtherOpen);
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [rowId]);

  // Reset if actions disappear
  useEffect(() => {
    if (!hasActions && offsetX !== 0) {
      setOffsetX(0);
      setFullSwipeArmed(false);
    }
  }, [hasActions, offsetX]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasActions) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ignore pointer starts inside interactive controls inside the content (like inputs/switches/buttons)
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-swipe="true"]')) return;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: offsetX,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      cardWidth: containerRef.current?.offsetWidth ?? 0,
      armedHapticPlayed: false,
      locked: 'none',
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.locked === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.locked = 'horizontal';
        g.moved = true;
        setIsDragging(true);
        notifyRowOpened(rowId);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      } else {
        g.locked = 'vertical';
        return;
      }
    }

    if (g.locked !== 'horizontal') return;

    const now = performance.now();
    const dt = Math.max(1, now - g.lastTime);
    const instantV = (e.clientX - g.lastX) / dt;
    g.velocityX = g.velocityX * 0.4 + instantV * 0.6;
    g.lastX = e.clientX;
    g.lastTime = now;

    let next = g.startOffset + dx;
    const canFullSwipe = Boolean(destructiveAction) && g.cardWidth > 0;
    const fullSwipeThreshold = canFullSwipe
      ? Math.max(totalActionWidth + 64, g.cardWidth * 0.56)
      : Infinity;

    if (next > 0) {
      next = Math.pow(next, 0.55) * 0.6;
    } else if (canFullSwipe) {
      if (next < -g.cardWidth) {
        next = -g.cardWidth;
      }
    } else if (next < -totalActionWidth) {
      const over = -totalActionWidth - next;
      next = -totalActionWidth - Math.pow(over, 0.65) * 0.45;
    }

    if (canFullSwipe) {
      const armed = next <= -fullSwipeThreshold;
      if (armed && !g.armedHapticPlayed) {
        g.armedHapticPlayed = true;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(16);
          } catch {
            // ignore
          }
        }
      } else if (!armed && g.armedHapticPlayed) {
        g.armedHapticPlayed = false;
      }
      setFullSwipeArmed(armed);
    }

    setOffsetX(next);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    setIsDragging(false);

    if (g.locked !== 'horizontal') return;

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 120);

    if (cancelled) {
      setOffsetX(0);
      setFullSwipeArmed(false);
      return;
    }

    const canFullSwipe = Boolean(destructiveAction) && g.cardWidth > 0;
    const fullSwipeThreshold = canFullSwipe
      ? Math.max(totalActionWidth + 64, g.cardWidth * 0.56)
      : Infinity;
    const triggeredFullSwipe =
      canFullSwipe &&
      destructiveAction &&
      (offsetX <= -fullSwipeThreshold ||
        (offsetX <= -g.cardWidth * 0.4 && g.velocityX < -1.1));

    if (triggeredFullSwipe && destructiveAction) {
      setFullSwipeArmed(true);
      setOffsetX(-g.cardWidth);
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      window.setTimeout(() => {
        destructiveAction.onClick();
      }, 150);
      // Restore cleanly in case a confirmation dialog is cancelled
      resetTimerRef.current = window.setTimeout(() => {
        setOffsetX(0);
        setFullSwipeArmed(false);
      }, 380);
      return;
    }

    setFullSwipeArmed(false);
    const shouldOpen =
      g.velocityX < -0.35 ||
      (g.velocityX <= 0.25 && offsetX < -totalActionWidth * 0.36);

    if (shouldOpen) {
      setOffsetX(-totalActionWidth);
      notifyRowOpened(rowId);
    } else {
      setOffsetX(0);
    }
  };

  const handleSurfaceClick = () => {
    if (suppressClickRef.current) return;
    if (offsetX < -4) {
      setOffsetX(0);
      setFullSwipeArmed(false);
      return;
    }
    onClick?.();
  };

  const isOpen = offsetX <= -totalActionWidth * 0.5;
  const DestructiveIcon = destructiveAction?.icon;

  const wrapperClasses =
    variant === 'card'
      ? `relative overflow-hidden rounded-3xl border transition-colors cute-card group/swipe ${
          selected
            ? 'border-rose-400 dark:border-rose-400/80 ring-2 ring-rose-400/20'
            : 'border-rose-100/90 dark:border-[#332842] hover:border-rose-200 dark:hover:border-[#493A5E]'
        } ${className}`
      : `relative overflow-hidden group/swipe ${className}`;

  const surfaceClasses =
    variant === 'card'
      ? `relative z-10 bg-white dark:bg-[#201A29] ${onClick ? 'cursor-pointer' : ''} ${contentClassName}`
      : `relative z-10 bg-white dark:bg-[#201A29] ${
          onClick ? 'cursor-pointer hover:bg-[#FFF9F5] dark:hover:bg-[#261F33]' : ''
        } ${contentClassName}`;

  return (
    <div ref={containerRef} className={wrapperClasses}>
      {/* Full-width destructive rose backdrop when dragging past the action tray */}
      {destructiveAction && offsetX < -totalActionWidth * 0.8 && (
        <div
          className="absolute inset-0 z-0 bg-rose-500 flex items-center justify-end pr-6 text-white"
          aria-hidden={!fullSwipeArmed}
        >
          {fullSwipeArmed && DestructiveIcon && (
            <div className="inline-flex items-center gap-2 font-display font-bold text-sm">
              <DestructiveIcon className="w-4 h-4 shrink-0" />
              <span>Thả để xóa</span>
            </div>
          )}
        </div>
      )}

      {/* Right-aligned Swipe Action Tray */}
      {hasActions && !fullSwipeArmed && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch z-0"
          style={{ width: `${totalActionWidth}px` }}
          aria-hidden={!isOpen}
        >
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                disabled={action.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setOffsetX(0);
                  setFullSwipeArmed(false);
                  action.onClick();
                }}
                style={{ width: `${ACTION_WIDTH}px` }}
                className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-display font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${ACTION_BG[action.tone]}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="leading-none truncate max-w-[62px]">{action.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Draggable Foreground Content Surface */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        onClick={handleSurfaceClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSurfaceClick();
                }
              }
            : undefined
        }
        className={`${surfaceClasses} touch-pan-y select-none`}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}

        {/* Subtle desktop-only quick trigger to slide actions open with 1 click on mouse */}
        {hasActions && (
          <button
            type="button"
            data-no-swipe="true"
            aria-label="Mở thao tác"
            onClick={(e) => {
              e.stopPropagation();
              if (isOpen) {
                setOffsetX(0);
                setFullSwipeArmed(false);
              } else {
                notifyRowOpened(rowId);
                setOffsetX(-totalActionWidth);
              }
            }}
            className="hidden lg:flex absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full items-center justify-center bg-rose-50/90 dark:bg-[#2A2236]/90 text-[#564664] dark:text-[#C5B7D6] hover:text-rose-600 dark:hover:text-rose-300 opacity-0 group-hover/swipe:opacity-100 focus:opacity-100 transition-opacity shadow-xs"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
