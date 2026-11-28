import {useEffect, useRef, useState} from 'react';
import type {CSSProperties} from 'react';

type Point = readonly [x: number, y: number];
type DrawingSize = {width: number; height: number};

export function useDrawingSize(box: 'client' | 'bounding') {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<DrawingSize>({width: 860, height: 420});

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const {width, height} = box === 'client'
        ? {width: element.clientWidth, height: element.clientHeight}
        : element.getBoundingClientRect();
      if (width && height) {
        setSize(previous => previous.width === width && previous.height === height ? previous : {width, height});
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);

  return {ref, ...size};
}

export function getDrawingPointBounds(points: readonly Point[]) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys)};
}

export function getDrawingTargetStyle(points: readonly Point[], width: number, height: number): CSSProperties {
  const {minX, maxX, minY, maxY} = getDrawingPointBounds(points);
  const targetWidth = Math.max(1, maxX - minX);
  const targetHeight = Math.max(1, maxY - minY);
  const polygon = points.map(([x, y]) => (x - minX) / targetWidth * 100 + '% ' + (y - minY) / targetHeight * 100 + '%');
  return {
    left: minX / width * 100 + '%',
    top: minY / height * 100 + '%',
    width: targetWidth / width * 100 + '%',
    height: targetHeight / height * 100 + '%',
    clipPath: 'polygon(' + polygon.join(',') + ')',
  };
}
