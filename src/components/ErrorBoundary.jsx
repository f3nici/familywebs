import { Component } from 'react';

/** Shows a message instead of a blank page if something in the app breaks. */
export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error('Family Webs stopped working.', error, info?.componentStack);
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="app-container">
                <div className="welcome-screen" role="alert">
                    <h1 className="welcome-title">Something went wrong</h1>
                    <p className="welcome-subtitle">
                        Family Webs hit an error and stopped. Your tree is still saved in this browser.
                        Reloading the page usually fixes this.
                    </p>
                    <div className="welcome-actions">
                        <button className="btn btn-primary" onClick={() => window.location.reload()}>
                            Reload
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}
