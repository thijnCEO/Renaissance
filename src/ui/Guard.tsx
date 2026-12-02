// One broken panel must not take the whole app with it: the rest keeps working, and the panel says what happened and
// can be tried again. It also tries again by itself when the project or the selection changes.

import { Component, type ReactNode } from 'react';
import { useStore } from '../app/store';

export class Guard extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  private stop: (() => void) | null = null;
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    console.error(`The ${this.props.name} stopped:`, error);
    this.stop?.();
    this.stop = useStore.subscribe((s, p) => { if (s.project !== p.project || s.selection !== p.selection) this.again(); });
  }
  componentWillUnmount() { this.stop?.(); }
  again = () => { this.stop?.(); this.stop = null; this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="guard" role="alert">
        <span>The {this.props.name} ran into a problem. Your model is safe.</span>
        <button className="link" onClick={this.again}>Try again</button>
      </div>
    );
  }
}
