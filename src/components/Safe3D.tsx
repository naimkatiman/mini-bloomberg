// Keeps the page standing when the 3D view can't start: a browser with 3D graphics switched off,
// or a page file that didn't arrive. Without it, one failed canvas blanks the whole terminal.
import { Component, type ReactNode } from 'react';
import { useStore } from '../store';

export class Safe3D extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="stage-loading no3d" role="status">
        <p>The 3D view can't start in this browser. Everything else works.</p>
        <button className="btn" onClick={() => useStore.getState().set({ view: 'map', map3d: false })}>Open the flat map</button>
      </div>
    );
  }
}
