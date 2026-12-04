import { logger } from "@vaultkeepr/logger";
import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { captureError } from "@vaultkeepr/core";
import { ErrorFallback } from "./ErrorFallback";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (__DEV__) {
      logger.error("[ErrorBoundary] React error:", error.message, info.componentStack);
    }
    captureError(error, "ErrorBoundary", "android", {
      stack: info.componentStack?.slice(0, 1000)
    });
  }

  render() {
    if (this.state.error) {
      return <ErrorFallback error={this.state.error} />;
    }
    return this.props.children;
  }
}