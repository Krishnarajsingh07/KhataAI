// Phase 2: global error boundary so a JS crash in any page shows a
// recoverable card instead of a blank white screen.
import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // Log to console (and optionally to a future error-tracking service).
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#EEF0FA',
          padding: 24,
        }}
      >
        <div
          style={{
            background: '#fff',
            borderRadius: 20,
            padding: '40px 36px',
            maxWidth: 440,
            width: '100%',
            boxShadow: '0 18px 34px -24px rgba(90,94,140,0.9)',
            textAlign: 'center',
          }}
        >
          {/* Minimal inline SVG — no deps */}
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" style={{ marginBottom: 16, display: 'inline-block' }} aria-hidden="true">
            <circle cx="24" cy="24" r="22" stroke="#F87171" strokeWidth="2" fill="#FEF2F2" />
            <path d="M24 14v14" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="24" cy="33" r="1.5" fill="#DC2626" />
          </svg>

          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1E1B33', marginBottom: 8 }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, color: '#6B7280', marginBottom: 24, lineHeight: 1.6 }}>
            An unexpected error occurred. Your data is safe — reload the page to continue.
          </p>

          {/* Show the error message in development only */}
          {import.meta.env.DEV && this.state.error && (
            <pre
              style={{
                fontSize: 11,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                borderRadius: 10,
                padding: '10px 12px',
                textAlign: 'left',
                overflowX: 'auto',
                color: '#7F1D1D',
                marginBottom: 20,
              }}
            >
              {this.state.error.toString()}
            </pre>
          )}

          <button
            onClick={this.handleReload}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '10px 24px',
              borderRadius: 999,
              background: 'linear-gradient(160deg,#4F46E5,#312E81)',
              color: '#fff',
              fontWeight: 600,
              fontSize: 14,
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 12px 22px -12px rgba(79,70,229,0.9)',
            }}
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
