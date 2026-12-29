import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("[ui:error-boundary]", error?.message || error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="admin-access-shell">
          <div className="admin-access-card">
            <div className="admin-access-badge">Unexpected Error</div>
            <h1>Something went wrong while rendering this screen.</h1>
            <p>Please reload the page to continue safely.</p>
            <button
              type="button"
              className="login-primary-btn"
              onClick={() => window.location.reload()}
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
