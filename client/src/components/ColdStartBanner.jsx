// Why: Render free-tier spins down after 15 min inactivity. First request
// takes 30-60 s. Without feedback users think the app is broken.
// This banner appears after 3 s of an in-flight request and disappears
// automatically once the request resolves.
// TODO(host-migration): remove ColdStartBanner after Vercel/Netlify move —
//   serverless functions stay warm and cold starts are <1 s.
import { useColdStart } from '../hooks/useColdStart';

export default function ColdStartBanner() {
  const isSlow = useColdStart();
  if (!isSlow) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[99998] flex items-center gap-3 px-5 py-3 rounded-2xl shadow-xl"
      style={{
        background: 'rgba(6,78,59,0.95)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(255,255,255,0.12)',
        color: 'white',
        maxWidth: 'calc(100vw - 32px)',
      }}
    >
      {/* Spinner */}
      <span
        className="inline-block w-4 h-4 rounded-full border-2 border-white/30 border-t-white flex-shrink-0"
        style={{ animation: 'spin 0.8s linear infinite' }}
        aria-hidden="true"
      />
      <span className="text-[13.5px] font-medium leading-snug">
        Server is starting up… this may take up to a minute on the first load.
        Please wait.
      </span>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
