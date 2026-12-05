import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw, ClipboardCopy } from "lucide-react";
import { captureError, formatErrorReport } from "@vaultkeepr/core";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, copied: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[VaultKeepR] Erreur:", error.message, info.componentStack);
    captureError(error, "ErrorBoundary", "extension", {
      stack: info.componentStack?.slice(0, 1000),
      version: chrome?.runtime?.getManifest?.()?.version ?? null
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleCopyReport = () => {
    const report = formatErrorReport();
    navigator.clipboard.writeText(report).then(
      () => this.setState({ copied: true }),
      () => {}
    );
    setTimeout(() => this.setState({ copied: false }), 2500);
  };

  render() {
    if (this.state.error) {
      return (
        <div style={{
          padding: 24,
          color: "#f5eeee",
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 13,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          minHeight: 200,
          gap: 16
        }}>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "rgba(229, 87, 87, 0.12)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}>
            <AlertTriangle size={24} strokeWidth={1.5} color="#e55757" />
          </div>
          <p style={{ margin: 0, fontWeight: 600, fontSize: 15 }}>
            Something went wrong
          </p>
          {

          }
          <p style={{ margin: 0, color: "#a08a8a", fontSize: 12, maxWidth: 280, lineHeight: 1.5 }}>
            An unexpected error occurred. Your vault data is safe. Use "Copy
            report" to send diagnostics to support.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                padding: "10px 20px",
                background: "rgba(255, 255, 255, 0.06)",
                border: "1px solid rgba(255, 255, 255, 0.1)",
                borderRadius: 12,
                color: "#f5eeee",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
                transition: "background 0.2s"
              }}
              onMouseOver={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.1)"}
              onMouseOut={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.06)"}>
              
              <RefreshCw size={14} strokeWidth={2} />
              Reload
            </button>
            <button
              type="button"
              onClick={this.handleCopyReport}
              style={{
                padding: "10px 16px",
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: 12,
                color: "#a08a8a",
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                transition: "background 0.2s"
              }}
              onMouseOver={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)"}
              onMouseOut={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.04)"}>
              
              <ClipboardCopy size={12} strokeWidth={2} />
              {this.state.copied ? "Copied" : "Copy report"}
            </button>
          </div>
        </div>);

    }
    return this.props.children;
  }
}