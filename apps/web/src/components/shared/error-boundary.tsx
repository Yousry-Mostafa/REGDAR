'use client';

import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        this.fallback || (
          <div className="p-6 text-center bg-card rounded-lg border border-border max-w-md mx-auto my-8">
            <h3 className="text-lg font-semibold text-danger mb-2">
              Something went wrong
            </h3>
            <p className="text-sm text-muted mb-4">
              An unexpected error occurred while loading this section.
            </p>
            <button
              onClick={() => this.setState({ hasError: false })}
              className="px-4 py-2 bg-accent hover:bg-accent-dark text-white rounded font-medium text-sm transition"
            >
              Try Again
            </button>
          </div>
        )
      );
    }

    return this.props.children;
  }

  private get fallback(): ReactNode {
    return this.props.fallback;
  }
}
