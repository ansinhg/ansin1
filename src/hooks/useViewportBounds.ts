import { useState, useEffect } from 'react';

export interface ViewportBounds {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
  isCompactMobile: boolean; // < 400px
  isMobile: boolean; // < 640px
  isTablet: boolean; // 640px .. 1023px
  isDesktop: boolean; // >= 1024px
  isShortScreen: boolean; // height < 580px (landscape phone or soft keyboard)
  isLandscape: boolean;
}

export function readViewportBounds(): ViewportBounds {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      offsetTop: 0,
      offsetLeft: 0,
      isCompactMobile: false,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isShortScreen: false,
      isLandscape: true,
    };
  }

  const vv = window.visualViewport;
  const width = Math.round(vv ? vv.width : window.innerWidth);
  const height = Math.round(vv ? vv.height : window.innerHeight);
  const offsetTop = Math.round(vv ? vv.offsetTop : 0);
  const offsetLeft = Math.round(vv ? vv.offsetLeft : 0);

  return {
    width,
    height,
    offsetTop,
    offsetLeft,
    isCompactMobile: width < 400,
    isMobile: width < 640,
    isTablet: width >= 640 && width < 1024,
    isDesktop: width >= 1024,
    isShortScreen: height < 580,
    isLandscape: width > height,
  };
}

export function useViewportBounds(): ViewportBounds {
  const [bounds, setBounds] = useState<ViewportBounds>(() => readViewportBounds());

  useEffect(() => {
    const sync = () => {
      const next = readViewportBounds();
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--app-vw', `${next.width}px`);
        document.documentElement.style.setProperty('--app-vh', `${next.height}px`);
      }
      setBounds((prev) => {
        if (
          prev.width === next.width &&
          prev.height === next.height &&
          prev.offsetTop === next.offsetTop &&
          prev.offsetLeft === next.offsetLeft
        ) {
          return prev;
        }
        return next;
      });
    };

    sync();

    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', sync);
      vv.addEventListener('scroll', sync);
    }

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      if (vv) {
        vv.removeEventListener('resize', sync);
        vv.removeEventListener('scroll', sync);
      }
    };
  }, []);

  return bounds;
}
