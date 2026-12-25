import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(err: unknown): void {
    // Log cleanly for debugging without blanking the UI
    console.error('[MILLIONENFRAGE] UI-Fehler abgefangen:', err);
  }

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: '#071122',
          color: '#FAF4E8',
          fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        }}
      >
        <div
          className="editorial-card editorial-card-coral"
          style={{
            width: 'min(440px, 100%)',
            padding: '28px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800 }}>
            Kurze Unterbrechung
          </h2>
          <p style={{ margin: 0, fontSize: '0.95rem', color: 'rgba(250,244,232,0.75)', lineHeight: 1.5 }}>
            Die Ansicht musste kurz neu geladen werden. Deine laufende Lobby bleibt erhalten.
          </p>
          <button
            type="button"
            className="btn-coral"
            onClick={() => window.location.reload()}
          >
            <RotateCcw size={18} />
            Neu laden
          </button>
        </div>
      </div>
    );
  }
}
