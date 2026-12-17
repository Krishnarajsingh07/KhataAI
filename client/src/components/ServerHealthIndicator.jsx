// Why: gives users a live "Server: Online / Starting…" signal in the header
// so they know the backend state without waiting for a request to fail.
import { useServerHealth } from '../hooks/useServerHealth';

export default function ServerHealthIndicator() {
  const status = useServerHealth();

  if (status === 'online') {
    return (
      <span
        className="hidden sm:flex items-center gap-1.5 text-[11.5px] font-semibold select-none"
        style={{ color: '#34D399' }}
        title="Backend is online"
      >
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: '#34D399', boxShadow: '0 0 6px #34D399' }}
        />
        Online
      </span>
    );
  }

  if (status === 'starting') {
    return (
      <span
        className="hidden sm:flex items-center gap-1.5 text-[11.5px] font-semibold select-none"
        style={{ color: '#FCD34D' }}
        title="Backend is starting up"
      >
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: '#FCD34D', animation: 'pulse 1.5s ease-in-out infinite' }}
        />
        Starting…
        <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }`}</style>
      </span>
    );
  }

  // 'unknown' — first render, don't show anything yet
  return null;
}
