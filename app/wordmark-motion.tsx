"use client";

import { useEffect, useRef } from "react";
import liquidType from "./motion/liquid-type";

export function WordmarkMotion({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!;
    const motion = matchMedia(
      "(prefers-reduced-motion: no-preference) and (pointer: fine) and (min-width: 768px)",
    );
    let effect: { destroy?: () => void } | undefined;
    function sync() {
      effect?.destroy?.();
      effect = motion.matches
        ? liquidType(
            root,
            { strength: 0.45 },
            {
              reduced: () => !motion.matches,
              coarse: () => !motion.matches,
              clamp: (v: number, min = 0, max = 1) =>
                Math.min(max, Math.max(min, v)),
            },
          )
        : undefined;
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      motion.removeEventListener("change", sync);
      effect?.destroy?.();
    };
  }, []);
  return (
    <div ref={ref} data-moment="liquid-type">
      {children}
    </div>
  );
}
