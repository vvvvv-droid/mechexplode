import { useEffect, useRef } from 'react';
import { SceneManager } from '../engine/SceneManager';
import type { EngineStateSnapshot } from '../engine/models/types';

interface CanvasViewportProps {
  onManagerReady: (manager: SceneManager | null) => void;
  onStateChange: (snapshot: EngineStateSnapshot) => void;
}

/**
 * Thin React mount wrapper for SceneManager.
 * Strictly React StrictMode safe: creates one WebGL canvas on mount and
 * cleanly disposes all GPU resources + removes the DOM element on unmount.
 */
export function CanvasViewport({ onManagerReady, onStateChange }: CanvasViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateCbRef = useRef(onStateChange);
  const readyCbRef = useRef(onManagerReady);

  useEffect(() => {
    stateCbRef.current = onStateChange;
    readyCbRef.current = onManagerReady;
  }, [onStateChange, onManagerReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const manager = new SceneManager(container, (snapshot) => {
      stateCbRef.current(snapshot);
    });
    readyCbRef.current(manager);

    return () => {
      readyCbRef.current(null);
      manager.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #131c31 0%, #070b14 70%, #03050a 100%)',
      }}
    />
  );
}
