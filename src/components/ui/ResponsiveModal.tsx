import React, { useEffect } from 'react';
import { useViewportBounds } from '../../hooks/useViewportBounds';

interface ResponsiveModalProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  panelClassName?: string;
  zClass?: string;
  backdropClassName?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
}

/**
 * 画面サイズ（visualViewport含む）をリアルタイム計測し、
 * スマホ・タブレット・PC・横向き・ソフトキーボード表示中いずれでも
 * はみ出さずに画面内に自動フィットするモーダルコンテナ
 */
export const ResponsiveModal: React.FC<ResponsiveModalProps> = ({
  isOpen,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
  panelClassName = 'bg-white rounded-2xl border border-slate-200 shadow-2xl',
  zClass = 'z-50',
  backdropClassName = 'bg-slate-900/60 backdrop-blur-xs',
  closeOnBackdropClick = false,
  closeOnEscape = true,
}) => {
  const viewport = useViewportBounds();

  useEffect(() => {
    if (!isOpen || !onClose || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, closeOnEscape]);

  if (!isOpen) return null;

  const horizontalMargin = viewport.isCompactMobile ? 8 : viewport.isMobile ? 12 : 20;
  const verticalMargin = viewport.isShortScreen ? 8 : viewport.isMobile ? 14 : 24;

  const computedMaxWidth = Math.max(240, viewport.width - horizontalMargin * 2);
  const computedMaxHeight = Math.max(200, viewport.height - verticalMargin * 2);

  return (
    <div
      style={{
        top: `${viewport.offsetTop}px`,
        left: `${viewport.offsetLeft}px`,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        padding: `${verticalMargin}px ${horizontalMargin}px`,
      }}
      className={`fixed ${zClass} ${backdropClassName} flex items-center justify-center overflow-hidden animate-in fade-in duration-150`}
      onClick={() => {
        if (closeOnBackdropClick && onClose) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        style={{
          maxWidth: `${computedMaxWidth}px`,
          maxHeight: `${computedMaxHeight}px`,
        }}
        className={`w-full ${maxWidthClass} flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
