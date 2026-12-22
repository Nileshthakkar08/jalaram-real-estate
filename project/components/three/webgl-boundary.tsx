'use client';

import { Component, type ReactNode } from 'react';

/** Keeps a WebGL failure (no context, lost context, bad model) from breaking the page around it. */
export class WebGLBoundary extends Component<
  { fallback: ReactNode; onError?: (error: Error) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
    if (process.env.NODE_ENV !== 'production') console.warn('[3D] falling back to static media:', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
