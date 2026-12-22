import { Component } from "react";
import { reportError } from "../util/errorReporting";

// Top-level React error boundary. Anything that throws during render in any
// route will bubble up here, get reported, and show a friendly fallback.
export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    reportError(error?.message || "React render error", {
      stack: (error?.stack || "") + "\n\nComponent stack:" + (info?.componentStack || ""),
      source: "ErrorBoundary",
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "linear-gradient(160deg, #2d1b69, #1a3a5c)",
        color: "white",
        fontFamily: "'Baloo 2', cursive, sans-serif",
        textAlign: "center",
      }}>
        <div style={{ fontSize: "3rem", marginBottom: 8 }}>😬</div>
        <h1 style={{ margin: "0 0 8px", fontSize: "1.6rem", fontWeight: 900 }}>Something went wrong</h1>
        <p style={{ margin: "0 0 24px", opacity: 0.85, fontWeight: 600, maxWidth: 420 }}>
          Sorry — the app hit an unexpected error. We've been notified.
          Reload to try again.
        </p>
        <button
          onClick={this.handleReload}
          style={{
            padding: "12px 28px",
            borderRadius: 999,
            border: "2px solid rgba(255,255,255,0.55)",
            background: "linear-gradient(135deg, #4dc8ff, #534ab7)",
            color: "white",
            fontFamily: "inherit",
            fontWeight: 900,
            fontSize: "1rem",
            cursor: "pointer",
            boxShadow: "0 6px 18px rgba(83,74,183,0.4)",
          }}
        >
          Reload the app
        </button>
      </div>
    );
  }
}
