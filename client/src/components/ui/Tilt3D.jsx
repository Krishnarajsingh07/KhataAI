import { useCallback, useRef, useState } from 'react';

/**
 * Subscribes to the user's reduced-motion preference once, at mount.
 * Tilt is skipped entirely for users who ask for reduced motion.
 */
function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * Pointer-driven 3D tilt for a surface.
 *
 * Writes `--rx` / `--ry` CSS custom properties on the element; the matching
 * stylesheet rule turns them into `rotateX()/rotateY()` so all the animation
 * work stays on the compositor (no React re-render per pointer move).
 * Mouse only, so touch scrolling is never hijacked.
 */
function useTilt(max = 7) {
  const ref = useRef(null);
  const [enabled] = useState(() => !prefersReducedMotion());

  const onPointerMove = useCallback(
    (e) => {
      const el = ref.current;
      if (!el || !enabled || e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      el.style.setProperty('--ry', `${((px - 0.5) * max * 2).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - py) * max * 2).toFixed(2)}deg`);
    },
    [enabled, max]
  );

  const onPointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}

/**
 * Tilt3D — thin wrapper so a card can opt into the tilt with zero boilerplate.
 * Any extra props (className, style, …) pass straight through to the div.
 */
export default function Tilt3D({ className = '', children, max, ...rest }) {
  const { ref, onPointerMove, onPointerLeave } = useTilt(max);
  return (
    <div
      ref={ref}
      className={className}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      {...rest}
    >
      {children}
    </div>
  );
}
