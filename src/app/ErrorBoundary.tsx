import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Icon } from '@/ui/Icon';

interface Props { children: ReactNode; resetKey?: unknown; title?: string }
interface State { error: Error | null }

/** Catches render errors in a page so one broken view never takes down the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[StudentOS] render error', error, info.componentStack);
  }

  override componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="center-screen">
        <div className="fatal card" role="alert">
          <div className="row"><Icon name="info" /><h2>{this.props.title ?? 'This page ran into a problem'}</h2></div>
          <p className="muted">Your data is safe — nothing was lost. Try again, or switch to another page.</p>
          <pre>{this.state.error.message}</pre>
          <div className="row"><button type="button" className="btn primary" onClick={() => this.setState({ error: null })}>Try again</button></div>
        </div>
      </div>
    );
  }
}
