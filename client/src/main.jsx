import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { LanguageProvider } from './i18n/LanguageContext';
import './index.css';
import './styles/design-system.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* Phase 2: ErrorBoundary wraps the entire tree so any uncaught render
        error shows a recoverable UI rather than a blank screen. */}
    <ErrorBoundary>
      <BrowserRouter>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);

// Register the PWA service worker in production builds only. It caches static
// assets + an offline fallback page and never touches API/auth responses.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Service worker registration failed:', error);
    });
  });
}
