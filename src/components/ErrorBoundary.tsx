import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen memoir-canvas-bg flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-2xl p-8 text-center shadow-[0_18px_44px_-22px_rgba(52,76,59,0.22)]">
            <h1 className="font-display text-2xl font-medium text-[#344C3B] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#57524C] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors cursor-pointer"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
