import { Component, ErrorInfo, ReactNode } from 'react';
import { ShieldAlert, RefreshCw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected runtime exception occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ClarifyX ErrorBoundary]', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleRecoverHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: 'radial-gradient(circle at 50% 25%, #0F1728 0%, #070B14 80%)',
            color: '#EDF2F7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'var(--font-sans, Inter, sans-serif)',
          }}
        >
          <div
            style={{
              maxWidth: '520px',
              width: '100%',
              background: '#0D1422',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '16px',
              padding: '32px',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.65)',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px',
                color: '#EF4444',
              }}
            >
              <ShieldAlert size={28} />
            </div>

            <h1 style={{ margin: '0 0 8px', fontSize: '20px', fontWeight: 800, color: '#fff' }}>
              SOC Console Runtime Protection
            </h1>
            <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#8E9DB2', lineHeight: 1.55 }}>
              ClarifyX encountered an unexpected UI error and isolated the workspace to prevent data loss.
            </p>

            <div
              style={{
                background: '#060910',
                border: '1px solid #202D42',
                borderRadius: '8px',
                padding: '12px',
                marginBottom: '22px',
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '12px',
                color: '#F59E0B',
                wordBreak: 'break-word',
                textAlign: 'left',
              }}
            >
              {this.state.errorMessage}
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReload}
                className="cx-btn cx-btn-primary"
                style={{ fontSize: '13px' }}
              >
                <RefreshCw size={15} />
                <span>Reload Console</span>
              </button>
              <button
                type="button"
                onClick={this.handleRecoverHome}
                className="cx-btn cx-btn-secondary"
                style={{ fontSize: '13px' }}
              >
                <Home size={15} />
                <span>Return to Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
