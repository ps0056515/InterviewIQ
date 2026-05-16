import { Component } from "react";
import Logo from "./Logo.jsx";

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface-muted px-4">
        <Logo to={null} />
        <h1 className="mt-6 text-xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-2 max-w-md text-center text-sm text-slate">{this.state.error.message}</p>
        <button type="button" className="btn-primary mt-6" onClick={() => window.location.reload()}>
          Reload app
        </button>
      </div>
    );
  }
}
