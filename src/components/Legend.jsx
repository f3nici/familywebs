export default function Legend() {
    return (
        <div className="family-tree-legend">
            <div className="legend-title">Lines</div>
            <div className="legend-items">
                <div className="legend-item">
                    <svg width="32" height="12" className="legend-line" aria-hidden="true">
                        <line
                            x1="0"
                            y1="6"
                            x2="32"
                            y2="6"
                            className="legend-line-marriage"
                        />
                    </svg>
                    <span className="legend-label">Partners</span>
                </div>
                <div className="legend-item">
                    <svg width="32" height="12" className="legend-line" aria-hidden="true">
                        <line
                            x1="0"
                            y1="6"
                            x2="32"
                            y2="6"
                            className="legend-line-child"
                        />
                    </svg>
                    <span className="legend-label">Children</span>
                </div>
            </div>
        </div>
    );
}
