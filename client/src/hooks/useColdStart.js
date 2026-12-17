// Why: listens for api:request:start / api:request:end custom events that
// the api.js interceptors fire, and sets isSlow=true if any request has
// been in-flight for more than THRESHOLD ms without resolving.
import { useEffect, useRef, useState } from 'react';

const THRESHOLD_MS = 3000;

export function useColdStart() {
  const [isSlow, setIsSlow]   = useState(false);
  const inflightRef            = useRef(0);
  const timerIdsRef            = useRef([]);

  useEffect(() => {
    const onStart = () => {
      inflightRef.current += 1;
      const id = setTimeout(() => {
        if (inflightRef.current > 0) setIsSlow(true);
      }, THRESHOLD_MS);
      timerIdsRef.current.push(id);
    };

    const onEnd = () => {
      inflightRef.current = Math.max(0, inflightRef.current - 1);
      if (inflightRef.current === 0) {
        timerIdsRef.current.forEach(clearTimeout);
        timerIdsRef.current = [];
        setIsSlow(false);
      }
    };

    window.addEventListener('api:request:start', onStart);
    window.addEventListener('api:request:end',   onEnd);
    return () => {
      window.removeEventListener('api:request:start', onStart);
      window.removeEventListener('api:request:end',   onEnd);
      timerIdsRef.current.forEach(clearTimeout);
    };
  }, []);

  return isSlow;
}
