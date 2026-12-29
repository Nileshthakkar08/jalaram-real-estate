'use client';

import { Component, type ReactNode } from 'react';

/**
 * A character file that fails to load or parse must never take the city down: the place simply
 * keeps its stylised figures. Logs one warning for whoever is checking the console.
 */
export class CharacterBoundary extends Component<{ children: ReactNode; name: string; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(`[city] ${this.props.name}: characters could not be shown`, error);
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
