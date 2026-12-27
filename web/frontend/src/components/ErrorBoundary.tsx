"use client";

import React from "react";
import { Panne } from "@/components/app/Panne";
import { signalerPanne } from "@/lib/panne";

interface Props { children: React.ReactNode; fallback?: React.ReactNode }
interface State { erreur?: Error }

/** Une erreur dans un morceau de page n'emporte pas le reste : elle est dite à sa place. */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {};
  static getDerivedStateFromError(erreur: Error): State { return { erreur }; }
  componentDidCatch(erreur: Error, info: React.ErrorInfo) { console.error("[ErrorBoundary]", erreur, info.componentStack); signalerPanne(erreur); }
  render() {
    if (!this.state.erreur) return this.props.children;
    return this.props.fallback ?? <Panne erreur={this.state.erreur} reessayer={() => this.setState({ erreur: undefined })} />;
  }
}
