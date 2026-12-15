import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import logoUrl from './assets/logo-256.png';
import { Icons } from './icons.js';
import FluidTree from './components/FluidTree.jsx';
import GenerationalView from './components/GenerationalView.jsx';
import PersonListItem from './components/PersonListItem.jsx';
import DetailPanel from './components/DetailPanel.jsx';
import {
    AddMarriageModal,
    AddPersonModal,
    DeletePersonModal,
    EditRelationshipModal,
    HelpModal,
} from './components/Modals.jsx';
import { relationshipsToHome } from './lib/family.js';
import { looksLikeZip, readFbft, writeFbft } from './lib/fbft.js';
import { fullName, searchText } from './lib/people.js';
import {
    createEmptyTree,
    fileNameFor,
    nextPersonId,
    normalizeTree,
    parseTreeJson,
    serializeTree,
} from './lib/tree.js';

const STORAGE_KEY = 'familyTreeData';
const THEME_KEY = 'familyTreeTheme';
const SHARED_TREE_URL = 'family.json';
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

const now = () => new Date().toISOString();

function readStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

/** The tree saved in this browser, or null. Saved data that can't be read is left alone. */
function loadSavedTree() {
    const saved = readStorage(STORAGE_KEY);
    if (!saved) return null;
    try {
        return normalizeTree(JSON.parse(saved));
    } catch (error) {
        console.error('The family tree saved in this browser could not be read.', error);
        return null;
    }
}

/**
 * A tree published next to the app as family.json opens read-only, for
 * sharing with family. Returns the tree, null when there isn't one, or
 * throws when there is one that can't be read.
 */
async function loadSharedTree() {
    let response;
    try {
        response = await fetch(SHARED_TREE_URL, { cache: 'no-store' });
    } catch {
        return null;
    }
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !type.includes('json')) return null;
    return parseTreeJson(await response.text());
}

function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function App() {
    const [mode, setMode] = useState('loading'); // 'loading' | 'edit' | 'readonly' | 'error'
    const [loadError, setLoadError] = useState('');
    const [treeData, setTreeData] = useState(null);
    const [isEditMode, setIsEditMode] = useState(true);
    const [selectedPerson, setSelectedPerson] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [showAddPersonModal, setShowAddPersonModal] = useState(false);
    const [showAddMarriageModal, setShowAddMarriageModal] = useState(false);
    const [showDeletePersonModal, setShowDeletePersonModal] = useState(false);
    const [showEditRelationshipModal, setShowEditRelationshipModal] = useState(false);
    const [showHelpModal, setShowHelpModal] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [viewMode, setViewMode] = useState('web'); // 'web' or 'generational'
    const [showMobileMenu, setShowMobileMenu] = useState(false);
    const [showMobileDetailPanel, setShowMobileDetailPanel] = useState(false);
    const [showMobileFabMenu, setShowMobileFabMenu] = useState(false);
    const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 900);
    const [theme, setTheme] = useState(() => readStorage(THEME_KEY) || 'light');
    const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
    const [selectedNodes, setSelectedNodes] = useState(new Set());

    const readOnly = mode === 'readonly';
    const canEdit = !readOnly && isEditMode;

    const fileInputRef = useRef(null);
    const getNodePositionsRef = useRef(null);
    const getGenerationalViewStateRef = useRef(null);

    // Startup: a shared family.json opens read-only, otherwise the browser's own tree.
    useEffect(() => {
        let cancelled = false;
        loadSharedTree()
            .then(shared => {
                if (cancelled) return;
                if (shared) {
                    setTreeData(shared);
                    setIsEditMode(false);
                    setMode('readonly');
                } else {
                    setTreeData(loadSavedTree());
                    setMode('edit');
                }
            })
            .catch(error => {
                if (cancelled) return;
                setLoadError(error.message || String(error));
                setMode('error');
            });
        return () => { cancelled = true; };
    }, []);

    /** The layout of whichever view is showing, merged into the tree's saved layout. */
    const captureViewState = useCallback((tree) => {
        const viewState = { ...(tree?.viewState || {}) };
        if (viewMode === 'web' && getNodePositionsRef.current) {
            const nodes = getNodePositionsRef.current();
            if (Array.isArray(nodes) && nodes.length > 0) {
                viewState.nodes = nodes.map(node => ({ id: node.id, x: node.position.x, y: node.position.y }));
            }
        }
        if (viewMode === 'generational' && getGenerationalViewStateRef.current) {
            const generational = getGenerationalViewStateRef.current();
            if (generational) viewState.generationalView = generational;
        }
        return viewState;
    }, [viewMode]);

    // Save to this browser as you work (never for a shared, read-only tree).
    useEffect(() => {
        if (mode === 'edit' && treeData) {
            writeStorage(STORAGE_KEY, JSON.stringify(treeData));
        }
    }, [mode, treeData]);

    // Keep dragged positions when the page is closed or reloaded.
    const latest = useRef({ mode, treeData, captureViewState });
    latest.current = { mode, treeData, captureViewState };
    useEffect(() => {
        const saveLayout = () => {
            const { mode: currentMode, treeData: tree, captureViewState: capture } = latest.current;
            if (currentMode !== 'edit' || !tree) return;
            writeStorage(STORAGE_KEY, JSON.stringify({ ...tree, viewState: capture(tree) }));
        };
        window.addEventListener('pagehide', saveLayout);
        return () => window.removeEventListener('pagehide', saveLayout);
    }, []);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 900);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        writeStorage(THEME_KEY, theme);
    }, [theme]);

    useEffect(() => {
        if (!showExportMenu) return undefined;
        const close = (event) => {
            if (event.type === 'keydown' && event.key !== 'Escape') return;
            if (event.type === 'pointerdown' && event.target.closest?.('.export-menu-container')) return;
            setShowExportMenu(false);
        };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', close);
        };
    }, [showExportMenu]);

    const relationships = useMemo(() => relationshipsToHome(treeData), [treeData]);

    const filteredPeople = useMemo(() => {
        if (!treeData) return [];
        const query = searchQuery.trim().toLowerCase();
        return Object.entries(treeData.people).filter(([, person]) => searchText(person).includes(query));
    }, [treeData, searchQuery]);

    const mobileDetailPanelStyle = useMemo(() => {
        if (!isMobile) return {};
        return {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: showMobileDetailPanel
                ? 'translate(-50%, -50%) scale(1)'
                : 'translate(-50%, -50%) scale(0.9)',
            opacity: showMobileDetailPanel ? 1 : 0,
            pointerEvents: showMobileDetailPanel ? 'auto' : 'none',
            width: '90%',
            maxWidth: '400px',
            minHeight: '60vh',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            boxShadow: showMobileDetailPanel
                ? '0 8px 32px rgba(44, 36, 22, 0.3)'
                : 'none',
            transition: 'transform 0.3s ease, opacity 0.3s ease',
            zIndex: 1000
        };
    }, [isMobile, showMobileDetailPanel]);

    const openTree = (tree) => {
        getNodePositionsRef.current = null;
        getGenerationalViewStateRef.current = null;
        setSelectedNodes(new Set());
        setSelectedPerson(null);
        setShowMobileDetailPanel(false);
        setTreeData(tree);
    };

    const switchView = (nextMode) => {
        if (nextMode === viewMode || !treeData) {
            setViewMode(nextMode);
            return;
        }
        const viewState = captureViewState(treeData);
        setTreeData(prev => ({ ...prev, viewState }));
        setViewMode(nextMode);
    };

    const handleFileUpload = async (event) => {
        const input = event.target;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            if (file.size > MAX_IMPORT_BYTES) {
                throw new Error('This file is too large to be a family tree (over 50 MB).');
            }
            const bytes = new Uint8Array(await file.arrayBuffer());
            const tree = looksLikeZip(bytes)
                ? readFbft(bytes)
                : parseTreeJson(new TextDecoder().decode(bytes));
            if (treeData && Object.keys(treeData.people).length > 0
                && !window.confirm('Importing replaces the tree saved in this browser. Export it first if you want to keep it. Continue?')) {
                return;
            }
            openTree(tree);
        } catch (error) {
            window.alert(`Could not import "${file.name}". ${error.message || ''}`.trim());
        }
    };

    const handleExport = (format) => {
        setShowExportMenu(false);
        if (!treeData) return;
        const viewState = captureViewState(treeData);
        if (format === 'fbft') {
            downloadBlob(new Blob([writeFbft(treeData, viewState)], { type: 'application/zip' }), fileNameFor(treeData, 'fbft'));
        } else {
            const json = JSON.stringify(serializeTree(treeData, viewState), null, 2);
            downloadBlob(new Blob([json], { type: 'application/json' }), fileNameFor(treeData, 'json'));
        }
    };

    const handleNewTree = () => {
        const name = window.prompt('Enter a name for your family tree:', 'My Family');
        if (name && name.trim()) openTree(createEmptyTree(name.trim()));
    };

    const handleUpdatePerson = (personId, updatedPerson) => {
        setTreeData(prev => ({
            ...prev,
            updatedAt: now(),
            people: {
                ...prev.people,
                [personId]: { ...updatedPerson, updatedAt: now() }
            }
        }));
    };

    const handleAddPerson = (person) => {
        const newId = nextPersonId(treeData.people);
        const stamp = now();
        setTreeData(prev => ({
            ...prev,
            updatedAt: stamp,
            people: {
                ...prev.people,
                [newId]: { ...person, createdAt: stamp, updatedAt: stamp }
            }
        }));
        setSelectedPerson(newId);
    };

    const handleAddMarriage = (spouse1Id, spouse2Id, children = []) => {
        setTreeData(prev => ({
            ...prev,
            updatedAt: now(),
            mariages: [...prev.mariages, [spouse1Id, spouse2Id ?? null, ...children]]
        }));
    };

    const handleDeletePerson = (personId) => {
        if (!window.confirm('Are you sure you want to delete this person?')) return;

        setTreeData(prev => {
            const people = { ...prev.people };
            delete people[personId];

            // The other parent keeps their family and children; a family with
            // no parent left is removed.
            const mariages = prev.mariages
                .map(([first, second, ...children]) => {
                    const parentA = first === personId ? null : first;
                    const parentB = second === personId ? null : second;
                    if (parentA == null && parentB == null) return null;
                    return [parentA, parentB, ...children.filter(id => id !== personId)];
                })
                .filter(Boolean);

            return {
                ...prev,
                updatedAt: now(),
                homePerson: prev.homePerson === personId ? null : prev.homePerson,
                people,
                mariages
            };
        });

        if (selectedPerson === personId) {
            setSelectedPerson(null);
        }
    };

    const handleUpdateRelationship = (relationshipIndex, spouse1Id, spouse2Id, children = []) => {
        setTreeData(prev => {
            const mariages = [...prev.mariages];
            mariages[relationshipIndex] = [spouse1Id, spouse2Id ?? null, ...children];
            return { ...prev, updatedAt: now(), mariages };
        });
    };

    const handleDeleteRelationship = (relationshipIndex) => {
        if (!window.confirm('Are you sure you want to delete this relationship?')) return;
        setTreeData(prev => ({
            ...prev,
            updatedAt: now(),
            mariages: prev.mariages.filter((_, index) => index !== relationshipIndex)
        }));
    };

    const handleSetHomePerson = (personId) => {
        setTreeData(prev => ({
            ...prev,
            ...(readOnly ? {} : { updatedAt: now() }),
            homePerson: personId === prev.homePerson ? null : personId
        }));
    };

    const selectPerson = (id) => {
        setSelectedPerson(id);
        setShowMobileDetailPanel(true);
    };

    const closeDetail = () => {
        setSelectedPerson(null);
        setShowMobileDetailPanel(false);
    };

    if (mode === 'loading') {
        return <div className="app-container" aria-busy="true" />;
    }

    if (mode === 'error') {
        return (
            <div className="app-container">
                <div className="welcome-screen" role="alert">
                    <h1 className="welcome-title">Family Webs</h1>
                    <p className="welcome-subtitle">
                        The shared family tree (family.json) could not be opened. {loadError}
                    </p>
                </div>
            </div>
        );
    }

    if (!treeData) {
        return (
            <div className="app-container">
                <div className="welcome-screen">
                    <div className="logo-icon" style={{width: '80px', height: '80px', marginBottom: '24px', background: 'none', borderRadius: '0'}}>
                        <img src={logoUrl} alt="" style={{width: '100%', height: '100%', objectFit: 'contain'}} />
                    </div>
                    <h1 className="welcome-title">Family Webs</h1>
                    <p className="welcome-subtitle">
                        Create beautiful, interactive family trees that capture the complex relationships
                        of your family including remarriages, half-siblings, and step-families.
                    </p>
                    <div className="welcome-actions">
                        <button className="btn btn-primary" onClick={handleNewTree}>
                            {Icons.plus} Create New Tree
                        </button>
                        <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
                            {Icons.upload} Import a Tree
                        </button>
                    </div>
                    <p className="welcome-hint">Opens Family Webs .json files and FamilyBushes .fbft files.</p>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.fbft,application/json"
                        style={{display: 'none'}}
                        onChange={handleFileUpload}
                    />
                </div>
            </div>
        );
    }

    const homePerson = treeData.homePerson ? treeData.people[treeData.homePerson] : null;

    return (
        <div className="app-container">
            <header className="header">
                <button
                    className="mobile-menu-button"
                    onClick={() => setShowMobileMenu(!showMobileMenu)}
                    aria-label="Toggle menu"
                    aria-expanded={showMobileMenu}
                >
                    {Icons.list}
                </button>

                <div className="logo">
                    <div className="logo-icon" style={{background: 'none', borderRadius: '0'}}>
                        <img src={logoUrl} alt="" style={{width: '60px', height: '60px', objectFit: 'contain'}} />
                    </div>
                    <span className="logo-text">Family Webs</span>
                </div>

                <div className="tree-name">
                    {treeData.name}
                    {homePerson && (
                        <div style={{
                            display: 'inline-block',
                            marginLeft: '16px',
                            padding: '4px 12px',
                            background: 'var(--bg-selected)',
                            borderRadius: '12px',
                            fontSize: '0.8rem',
                            color: 'var(--primary)',
                            fontWeight: '500'
                        }}>
                            {Icons.home} Home: {fullName(homePerson)}
                        </div>
                    )}
                </div>

                <div className="header-actions">
                    <div className="view-mode-tabs" role="group" aria-label="View">
                        <button
                            className={`view-tab ${viewMode === 'web' ? 'active' : ''}`}
                            onClick={() => switchView('web')}
                            aria-pressed={viewMode === 'web'}
                        >
                            🕸️ Web View
                        </button>
                        <button
                            className={`view-tab ${viewMode === 'generational' ? 'active' : ''}`}
                            onClick={() => switchView('generational')}
                            aria-pressed={viewMode === 'generational'}
                        >
                            👥 Generational View
                        </button>
                    </div>

                    <button
                        className="btn btn-secondary"
                        onClick={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
                        title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                        aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                    >
                        {theme === 'light' ? '🌙' : '☀️'}
                    </button>

                    {!readOnly && (
                        <button
                            className={`btn ${isMultiSelectMode ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => {
                                setIsMultiSelectMode(!isMultiSelectMode);
                                if (isMultiSelectMode) {
                                    setSelectedNodes(new Set());
                                }
                            }}
                            title={isMultiSelectMode ? 'Exit multi-select mode' : 'Multi-select drag mode'}
                            aria-pressed={isMultiSelectMode}
                        >
                            {Icons.multiSelect} {isMultiSelectMode ? 'Exit Multi-Select' : 'Multi-Select'}
                        </button>
                    )}

                    {!readOnly && (
                        <div className="toggle-container">
                            <span className="toggle-label" id="edit-mode-label">{isEditMode ? 'Edit Mode' : 'View Only'}</span>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={isEditMode}
                                aria-labelledby="edit-mode-label"
                                className={`toggle-switch ${isEditMode ? 'active' : ''}`}
                                onClick={() => setIsEditMode(!isEditMode)}
                            />
                        </div>
                    )}

                    <button
                        className="btn btn-secondary"
                        onClick={() => setShowHelpModal(true)}
                        title="Help & Instructions"
                    >
                        {Icons.help} Help
                    </button>
                    {!readOnly && (
                        <>
                            <div className="export-menu-container">
                                <button
                                    className="btn btn-secondary"
                                    onClick={() => setShowExportMenu(open => !open)}
                                    aria-haspopup="menu"
                                    aria-expanded={showExportMenu}
                                >
                                    {Icons.download} Export
                                </button>
                                {showExportMenu && (
                                    <div className="export-menu" role="menu">
                                        <button role="menuitem" className="export-menu-item" onClick={() => handleExport('json')}>
                                            <strong>Family Webs (.json)</strong>
                                            <span>Everything, including positions</span>
                                        </button>
                                        <button role="menuitem" className="export-menu-item" onClick={() => handleExport('fbft')}>
                                            <strong>FamilyBushes (.fbft)</strong>
                                            <span>For opening in FamilyBushes</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                            <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
                                {Icons.upload} Import
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".json,.fbft,application/json"
                                style={{display: 'none'}}
                                onChange={handleFileUpload}
                            />
                        </>
                    )}
                </div>
            </header>

            <div className="main-content">
                {showMobileMenu && <div className="mobile-overlay" onClick={() => setShowMobileMenu(false)} />}

                <aside className={`sidebar ${showMobileMenu ? 'mobile-open' : ''}`}>
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">Family Members</h2>
                        <button
                            className="mobile-close-button"
                            onClick={() => setShowMobileMenu(false)}
                            aria-label="Close menu"
                        >
                            {Icons.close}
                        </button>
                        <div className="search-box">
                            <span className="search-icon">{Icons.search}</span>
                            <input
                                type="search"
                                className="search-input"
                                placeholder="Search people..."
                                aria-label="Search people"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="people-list">
                        {filteredPeople.map(([personId, person]) => (
                            <PersonListItem
                                key={personId}
                                person={person}
                                personId={personId}
                                isSelected={selectedPerson === personId}
                                onClick={(id) => {
                                    selectPerson(id);
                                    setShowMobileMenu(false);
                                }}
                                isHomePerson={treeData.homePerson === personId}
                                relationship={relationships.get(personId) || null}
                                onSetHomePerson={handleSetHomePerson}
                            />
                        ))}

                        {filteredPeople.length === 0 && (
                            <div className="empty-state" style={{padding: '40px 20px'}}>
                                <div className="empty-icon">{Icons.person}</div>
                                <p className="empty-text">
                                    {searchQuery ? 'No people match your search' : 'No family members yet'}
                                </p>
                            </div>
                        )}
                    </div>

                    {canEdit && (
                        <div style={{padding: '16px', borderTop: '1px solid var(--border-subtle)'}}>
                            <button
                                className="btn btn-primary"
                                style={{width: '100%', marginBottom: '8px'}}
                                onClick={() => setShowAddPersonModal(true)}
                            >
                                {Icons.plus} Add Person
                            </button>
                            <button
                                className="btn btn-secondary"
                                style={{width: '100%', marginBottom: '8px'}}
                                onClick={() => setShowAddMarriageModal(true)}
                            >
                                {Icons.marriage} Add Relationship
                            </button>
                            <button
                                className="btn btn-secondary"
                                style={{width: '100%', marginBottom: '8px'}}
                                onClick={() => setShowDeletePersonModal(true)}
                            >
                                {Icons.trash} Delete Person
                            </button>
                            <button
                                className="btn btn-secondary"
                                style={{width: '100%'}}
                                onClick={() => setShowEditRelationshipModal(true)}
                            >
                                {Icons.edit} Edit Relationship
                            </button>
                        </div>
                    )}
                </aside>

                <main className="tree-canvas">
                    {Object.keys(treeData.people).length > 0 ? (
                        viewMode === 'web' ? (
                            <div style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }}>
                                <FluidTree
                                    treeData={treeData}
                                    selectedPerson={selectedPerson}
                                    onSelectPerson={selectPerson}
                                    getNodePositionsRef={getNodePositionsRef}
                                    isMultiSelectMode={isMultiSelectMode && !readOnly}
                                    readOnly={readOnly}
                                />
                            </div>
                        ) : (
                            <div style={{ width: '100%', height: '100%', overflow: 'auto' }}>
                                <GenerationalView
                                    treeData={treeData}
                                    selectedPerson={selectedPerson}
                                    onSelectPerson={selectPerson}
                                    getGenerationalViewStateRef={getGenerationalViewStateRef}
                                    isMultiSelectMode={isMultiSelectMode && !readOnly}
                                    selectedNodes={selectedNodes}
                                    setSelectedNodes={setSelectedNodes}
                                />
                            </div>
                        )
                    ) : (
                        <div className="tree-viewport">
                            <div className="tree-content">
                                <div className="empty-state">
                                    <div className="empty-icon">{Icons.tree}</div>
                                    <h3 className="empty-title">Start Your Family Tree</h3>
                                    <p className="empty-text">
                                        Add your first family member to begin building your tree.
                                    </p>
                                    {canEdit && (
                                        <button
                                            className="btn btn-primary"
                                            style={{marginTop: '24px'}}
                                            onClick={() => setShowAddPersonModal(true)}
                                        >
                                            {Icons.plus} Add First Person
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </main>

                {canEdit && (
                    <div className="mobile-fab-container">
                        {showMobileFabMenu && (
                            <>
                                <div className="mobile-fab-overlay" onClick={() => setShowMobileFabMenu(false)} />
                                <div className="mobile-fab-menu">
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowAddPersonModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.person}</span>
                                        <span className="fab-menu-text">Add Person</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowAddMarriageModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.marriage}</span>
                                        <span className="fab-menu-text">Add Relationship</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowDeletePersonModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.trash}</span>
                                        <span className="fab-menu-text">Delete Person</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowEditRelationshipModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.edit}</span>
                                        <span className="fab-menu-text">Edit Relationship</span>
                                    </button>
                                </div>
                            </>
                        )}
                        <button
                            className={`mobile-fab ${showMobileFabMenu ? 'active' : ''}`}
                            onClick={() => setShowMobileFabMenu(!showMobileFabMenu)}
                            title="Actions"
                            aria-label="Actions"
                            aria-expanded={showMobileFabMenu}
                        >
                            {showMobileFabMenu ? Icons.close : Icons.plus}
                        </button>
                    </div>
                )}

                {selectedPerson && treeData.people[selectedPerson] && (
                    <>
                        {isMobile && showMobileDetailPanel && <div className="mobile-overlay" onClick={closeDetail} />}
                        <div className={`detail-panel ${isMobile && showMobileDetailPanel ? 'mobile-open' : ''}`} style={mobileDetailPanelStyle}>
                            <DetailPanel
                                person={treeData.people[selectedPerson]}
                                personId={selectedPerson}
                                treeData={treeData}
                                isEditMode={canEdit}
                                onUpdate={handleUpdatePerson}
                                onClose={closeDetail}
                                onSelectPerson={setSelectedPerson}
                            />
                        </div>
                    </>
                )}
            </div>

            {canEdit && (
                <>
                    <AddPersonModal
                        isOpen={showAddPersonModal}
                        onClose={() => setShowAddPersonModal(false)}
                        onAdd={handleAddPerson}
                        treeData={treeData}
                    />
                    <AddMarriageModal
                        isOpen={showAddMarriageModal}
                        onClose={() => setShowAddMarriageModal(false)}
                        onAdd={handleAddMarriage}
                        treeData={treeData}
                    />
                    <DeletePersonModal
                        isOpen={showDeletePersonModal}
                        onClose={() => setShowDeletePersonModal(false)}
                        onDelete={handleDeletePerson}
                        treeData={treeData}
                    />
                    <EditRelationshipModal
                        isOpen={showEditRelationshipModal}
                        onClose={() => setShowEditRelationshipModal(false)}
                        onUpdate={handleUpdateRelationship}
                        onDelete={handleDeleteRelationship}
                        treeData={treeData}
                    />
                </>
            )}
            <HelpModal
                isOpen={showHelpModal}
                onClose={() => setShowHelpModal(false)}
                readOnly={readOnly}
            />
        </div>
    );
}
