import { Component } from 'react';

// Keeps one broken screen from blanking the whole demo.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('[mise] screen crashed', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex flex-1 flex-col items-start justify-center gap-4 px-6">
        <p className="text-[20px] font-semibold">Something went wrong on this screen.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn btn-dark h-12 px-6 text-[16px]"
        >
          Start again
        </button>
      </div>
    );
  }
}
