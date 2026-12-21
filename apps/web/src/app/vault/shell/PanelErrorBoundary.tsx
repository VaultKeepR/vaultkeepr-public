"use client";

import { Component, type ReactNode } from "react";
import { Banner } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";
import type { PanelId } from "./nav";

interface PanelErrorBoundaryProps {
  panel: PanelId;
  children: ReactNode;
}

interface PanelErrorBoundaryState {
  failed: boolean;
}

interface PanelErrorFallbackProps extends PanelErrorBoundaryProps {
  message: string;
}

class PanelErrorFallback extends Component<PanelErrorFallbackProps, PanelErrorBoundaryState> {
  state: PanelErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): PanelErrorBoundaryState {
    return { failed: true };
  }

  componentDidUpdate(prevProps: PanelErrorFallbackProps): void {
    if (prevProps.panel !== this.props.panel && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render(): ReactNode {
    return this.state.failed ? (
      <Banner tone="danger">{this.props.message}</Banner>
    ) : (
      this.props.children
    );
  }
}

export function PanelErrorBoundary({ panel, children }: PanelErrorBoundaryProps) {
  const { t } = useVaultLocale();
  return (
    <PanelErrorFallback panel={panel} message={t("panelError")}>
      {children}
    </PanelErrorFallback>
  );
}
