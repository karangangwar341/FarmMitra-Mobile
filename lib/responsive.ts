import { useWindowDimensions } from 'react-native';

export interface ResponsiveLayout {
  width: number;
  height: number;
  shortestSide: number;
  isLandscape: boolean;
  isTablet: boolean;
  isLargeTablet: boolean;
  showSidebarRail: boolean;
  isCompactRail: boolean;
  isSplitView: boolean;
}

/**
 * Provides live responsive breakpoints for phones vs tablets (portrait & landscape).
 */
export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const shortestSide = Math.min(width, height);
  const isLandscape = width > height;
  const isTablet = width >= 700 || shortestSide >= 600;
  const isLargeTablet = width >= 1024;
  const showSidebarRail = width >= 700;
  const isCompactRail = showSidebarRail && width < 960;
  const isSplitView = width >= 768;

  return {
    width,
    height,
    shortestSide,
    isLandscape,
    isTablet,
    isLargeTablet,
    showSidebarRail,
    isCompactRail,
    isSplitView,
  };
}
