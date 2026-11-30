import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { readViewportBounds } from '../../hooks/useViewportBounds';

interface SmartPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  children: React.ReactNode;
  preferredWidth?: number;
  preferredMaxHeight?: number;
  align?: 'left' | 'right';
  offsetY?: number;
  zClass?: string;
  className?: string;
}

interface PopoverPositionStyle {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placedAbove: boolean;
}

/**
 * トリガー要素と現在の画面サイズ（visualViewport）を実測し、
 * 左右のはみ出しクランプ・上下自動反転・高さ制限を自動で行うポータル型ポップアップ
 */
export const SmartPopover: React.FC<SmartPopoverProps> = ({
  isOpen,
  anchorRef,
  onClose,
  children,
  preferredWidth = 280,
  preferredMaxHeight = 420,
  align = 'left',
  offsetY = 6,
  zClass = 'z-60',
  className = '',
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPositionStyle | null>(null);

  const updatePosition = () => {
    const anchorEl = anchorRef.current;
    if (!anchorEl) return;

    const vp = readViewportBounds();
    const safeMargin = vp.isCompactMobile ? 8 : 12;
    const rect = anchorEl.getBoundingClientRect();

    const availableWidth = Math.max(200, vp.width - safeMargin * 2);
    const width = Math.min(preferredWidth, availableWidth);

    // Horizontal alignment clamped strictly inside viewport bounds
    let left = align === 'right' ? rect.right - width : rect.left;
    const minLeft = vp.offsetLeft + safeMargin;
    const maxLeft = vp.offsetLeft + vp.width - width - safeMargin;
    if (left > maxLeft) left = maxLeft;
    if (left < minLeft) left = minLeft;

    // Vertical placement: open below if space allows, otherwise flip above
    const vpTop = vp.offsetTop + safeMargin;
    const vpBottom = vp.offsetTop + vp.height - safeMargin;
    const spaceBelow = Math.max(0, vpBottom - (rect.bottom + offsetY));
    const spaceAbove = Math.max(0, rect.top - offsetY - vpTop);

    const measuredContentHeight = popoverRef.current?.scrollHeight || preferredMaxHeight;
    const desiredHeight = Math.min(preferredMaxHeight, measuredContentHeight);

    const placeAbove = spaceBelow < Math.min(desiredHeight, 220) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(preferredMaxHeight, placeAbove ? spaceAbove : spaceBelow));

    const actualHeight = Math.min(measuredContentHeight, maxHeight);
    let top = placeAbove
      ? rect.top - offsetY - actualHeight
      : rect.bottom + offsetY;

    if (top < vpTop) top = vpTop;
    if (top + actualHeight > vpBottom) {
      top = Math.max(vpTop, vpBottom - actualHeight);
    }

    setPos({
      top: Math.round(top),
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
      placedAbove: placeAbove,
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) {
      setPos(null);
      return;
    }
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, preferredWidth, preferredMaxHeight, align, offsetY]);

  useEffect(() => {
    if (!isOpen) return;

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('orientationchange', handleReposition);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleReposition);
      vv.addEventListener('scroll', handleReposition);
    }

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current && anchorRef.current.contains(target)) return;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('orientationchange', handleReposition);
      if (vv) {
        vv.removeEventListener('resize', handleReposition);
        vv.removeEventListener('scroll', handleReposition);
      }
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      style={{
        position: 'fixed',
        top: pos ? `${pos.top}px` : '-9999px',
        left: pos ? `${pos.left}px` : '-9999px',
        width: pos ? `${pos.width}px` : `${preferredWidth}px`,
        maxHeight: pos ? `${pos.maxHeight}px` : `${preferredMaxHeight}px`,
        visibility: pos ? 'visible' : 'hidden',
      }}
      className={`${zClass} overflow-y-auto overscroll-contain bg-white rounded-2xl shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-100 ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
