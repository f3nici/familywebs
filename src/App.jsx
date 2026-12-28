import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import logoUrl from './assets/logo-256.png';
import { Icons, icon } from './icons.js';
import { EllipsisVertical, Network, Rows3 } from 'lucide-react';
import FluidTree from './components/FluidTree.jsx';
import GenerationalView from './components/GenerationalView.jsx';
import PersonListItem from './components/PersonListItem.jsx';
import ThemeSetting from './components/ThemeSetting.jsx';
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
import { applyThemeChoice, readThemeChoice, saveThemeChoice } from './lib/theme.js';
import { createEmptyTree, fileNameFor, nextPersonId, normalizeTree, parseTreeJson, serializeTree } from './lib/tree.js';
import { cleanTreeName, findSameFamily } from './lib/validate.js';

const STORAGE_KEY = 'familyTreeData';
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
function loadSavedTree(saved = readStorage(STORAGE_KEY)) {
    if (!saved) return null;
    try {
        return normalizeTree(JSON.parse(saved));
    } catch (error) {
        console.error('The family tree saved in this browser could not be read.', error);
        return null;
    }
}

/** Same content, compared as saved. Used to spot a copy changed elsewhere. */
const sameContent = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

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
    const [showActionsMenu, setShowActionsMenu] = useState(false);
    const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 900);
    const [theme, setTheme] = useState(readThemeChoice);
    const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
    const [selectedNodes, setSelectedNodes] = useState(new Set());
    // 'conflict': another tab saved first; 'failed': the browser refused to save.
    const [storageProblem, setStorageProblem] = useState(null);

    const readOnly = mode === 'readonly';
    const canEdit = !readOnly && isEditMode;

    const fileInputRef = useRef(null);
    // The saved text this tab last wrote or read. If storage holds anything
    // else, another tab has saved since, and writing would undo its change.
    const lastSyncedRef = useRef(null);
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
                    const saved = readStorage(STORAGE_KEY);
                    lastSyncedRef.current = saved;
                    setTreeData(loadSavedTree(saved));
                    setMode('edit');
                }
            })
            .catch(error => {
                if (cancelled) return;
                setLoadError(error.message || String(error));
                setMode('error');
            });
        return () => {
            cancelled = true;
        };
    }, []);

    /** The layout of whichever view is showing, merged into the tree's saved layout. */
    const captureViewState = useCallback(
        tree => {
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
        },
        [viewMode],
    );

    /** Saves to this browser, unless another tab has saved a newer copy. */
    const saveToBrowser = useCallback(tree => {
        const json = JSON.stringify(tree);
        if (json === lastSyncedRef.current) return;
        const stored = readStorage(STORAGE_KEY);
        if (stored !== null && stored !== lastSyncedRef.current) {
            setStorageProblem('conflict');
            return;
        }
        if (writeStorage(STORAGE_KEY, json)) {
            lastSyncedRef.current = json;
            setStorageProblem(null);
        } else {
            setStorageProblem('failed');
        }
    }, []);

    // Save to this browser as you work (never for a shared, read-only tree).
    useEffect(() => {
        if (mode === 'edit' && treeData) saveToBrowser(treeData);
    }, [mode, treeData, saveToBrowser]);

    // Another tab saved the tree: show its copy here, so this tab never
    // writes an older copy over it.
    useEffect(() => {
        if (mode !== 'edit') return undefined;
        const onStorage = event => {
            if (event.key !== STORAGE_KEY || event.newValue === null) return;
            const tree = loadSavedTree(event.newValue);
            if (!tree) return;
            lastSyncedRef.current = event.newValue;
            setStorageProblem(null);
            setTreeData(tree);
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [mode]);

    /** Replaces this tab's copy with the one saved in the browser. */
    const loadLatest = () => {
        const saved = readStorage(STORAGE_KEY);
        const tree = loadSavedTree(saved);
        lastSyncedRef.current = saved;
        setStorageProblem(null);
        if (tree) setTreeData(tree);
    };

    // Keep dragged positions when the page is closed or reloaded.
    const latest = useRef({ mode, treeData, captureViewState });
    latest.current = { mode, treeData, captureViewState };
    useEffect(() => {
        const saveLayout = () => {
            const { mode: currentMode, treeData: tree, captureViewState: capture } = latest.current;
            if (currentMode !== 'edit' || !tree) return;
            saveToBrowser({ ...tree, viewState: capture(tree) });
        };
        window.addEventListener('pagehide', saveLayout);
        return () => window.removeEventListener('pagehide', saveLayout);
    }, [saveToBrowser]);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 900);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        applyThemeChoice(theme);
        saveThemeChoice(theme);
    }, [theme]);

    useEffect(() => {
        if (!showActionsMenu) return undefined;
        const close = event => {
            if (event.type === 'keydown' && event.key !== 'Escape') return;
            if (event.type === 'pointerdown' && event.target.closest?.('.header-actions, .actions-menu-button')) return;
            setShowActionsMenu(false);
        };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', close);
        };
    }, [showActionsMenu]);

    useEffect(() => {
        if (!showExportMenu) return undefined;
        const close = event => {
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

    const openTree = tree => {
        getNodePositionsRef.current = null;
        getGenerationalViewStateRef.current = null;
        setSelectedNodes(new Set());
        setSelectedPerson(null);
        setShowMobileDetailPanel(false);
        setTreeData(tree);
    };

    const switchView = nextMode => {
        if (nextMode === viewMode || !treeData) {
            setViewMode(nextMode);
            return;
        }
        const viewState = captureViewState(treeData);
        setTreeData(prev => ({ ...prev, viewState }));
        setViewMode(nextMode);
    };

    const handleFileUpload = async event => {
        const input = event.target;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            if (file.size > MAX_IMPORT_BYTES) {
                throw new Error('This file is too large to be a family tree (over 50 MB).');
            }
            const bytes = new Uint8Array(await file.arrayBuffer());
            const tree = looksLikeZip(bytes) ? readFbft(bytes) : parseTreeJson(new TextDecoder().decode(bytes));
            if (
                treeData &&
                Object.keys(treeData.people).length > 0 &&
                !window.confirm(
                    'Importing replaces the tree saved in this browser. Export it first if you want to keep it. Continue?',
                )
            ) {
                return;
            }
            openTree(tree);
        } catch (error) {
            window.alert(`Could not import "${file.name}". ${error.message || ''}`.trim());
        }
    };

    const handleExport = format => {
        setShowExportMenu(false);
        setShowActionsMenu(false);
        if (!treeData) return;
        const viewState = captureViewState(treeData);
        if (format === 'fbft') {
            downloadBlob(
                new Blob([writeFbft(treeData, viewState)], { type: 'application/zip' }),
                fileNameFor(treeData, 'fbft'),
            );
        } else {
            const json = JSON.stringify(serializeTree(treeData, viewState), null, 2);
            downloadBlob(new Blob([json], { type: 'application/json' }), fileNameFor(treeData, 'json'));
        }
    };

    const handleNewTree = () => {
        const answer = window.prompt('Enter a name for your family tree:', 'My Family');
        if (answer === null) return;
        const { name, error } = cleanTreeName(answer);
        if (error) {
            window.alert(error);
            return;
        }
        openTree(createEmptyTree(name));
    };

    /**
     * Saves an edited person. `base` is the copy the edit started from: if
     * the saved person no longer matches it (changed in another tab), nothing
     * is saved and null is returned. Otherwise returns the saved person.
     */
    const handleUpdatePerson = (personId, updatedPerson, base) => {
        const current = treeData.people[personId];
        if (!current || (base !== undefined && !sameContent(current, base))) return null;
        const stamp = now();
        const saved = { ...updatedPerson, updatedAt: stamp };
        setTreeData(prev => ({
            ...prev,
            updatedAt: stamp,
            people: {
                ...prev.people,
                [personId]: saved,
            },
        }));
        return saved;
    };

    const handleAddPerson = person => {
        const newId = nextPersonId(treeData.people);
        const stamp = now();
        setTreeData(prev => ({
            ...prev,
            updatedAt: stamp,
            people: {
                ...prev.people,
                [newId]: { ...person, createdAt: stamp, updatedAt: stamp },
            },
        }));
        setSelectedPerson(newId);
    };

    /** Returns 'ok', or 'duplicate' when these partners already have a family. */
    const handleAddMarriage = (spouse1Id, spouse2Id, children = []) => {
        if (findSameFamily(treeData.mariages, spouse1Id, spouse2Id) >= 0) return 'duplicate';
        setTreeData(prev => ({
            ...prev,
            updatedAt: now(),
            mariages: [...prev.mariages, [spouse1Id, spouse2Id ?? null, ...children]],
        }));
        return 'ok';
    };

    const handleDeletePerson = personId => {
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
                mariages,
            };
        });

        if (selectedPerson === personId) {
            setSelectedPerson(null);
        }
    };

    /**
     * `original` is the family as it was when the edit started. Returns 'ok',
     * 'stale' when it has changed since (another tab), or 'duplicate'.
     */
    const handleUpdateRelationship = (relationshipIndex, spouse1Id, spouse2Id, children = [], original) => {
        if (original !== undefined && !sameContent(treeData.mariages[relationshipIndex], original)) return 'stale';
        if (findSameFamily(treeData.mariages, spouse1Id, spouse2Id, relationshipIndex) >= 0) return 'duplicate';
        setTreeData(prev => {
            const mariages = [...prev.mariages];
            mariages[relationshipIndex] = [spouse1Id, spouse2Id ?? null, ...children];
            return { ...prev, updatedAt: now(), mariages };
        });
        return 'ok';
    };

    /** Returns 'ok', 'cancelled' or 'stale' (see handleUpdateRelationship). */
    const handleDeleteRelationship = (relationshipIndex, original) => {
        if (original !== undefined && !sameContent(treeData.mariages[relationshipIndex], original)) return 'stale';
        if (!window.confirm('Are you sure you want to delete this relationship?')) return 'cancelled';
        setTreeData(prev => ({
            ...prev,
            updatedAt: now(),
            mariages: prev.mariages.filter((_, index) => index !== relationshipIndex),
        }));
        return 'ok';
    };

    const handleSetHomePerson = personId => {
        setTreeData(prev => ({
            ...prev,
            ...(readOnly ? {} : { updatedAt: now() }),
            homePerson: personId === prev.homePerson ? null : personId,
        }));
    };

    const selectPerson = id => {
        setSelectedPerson(id);
        setShowMobileDetailPanel(true);
    };

    const closeDetail = () => {
        setSelectedPerson(null);
        setShowMobileDetailPanel(false);
    };

    if (mode === 'loading') {
        return (
            <div className="app-container" aria-busy="true">
                <p className="load-message" role="status">
                    Opening the family tree…
                </p>
            </div>
        );
    }

    if (mode === 'error') {
        return (
            <div className="app-container">
                <div className="welcome-screen" role="alert">
                    <img className="welcome-logo" src={logoUrl} alt="" />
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
                    <img className="welcome-logo" src={logoUrl} alt="" />
                    <h1 className="welcome-title">Family Webs</h1>
                    <p className="welcome-subtitle">
                        Build an interactive family tree that keeps up with real families: remarriages, half-siblings
                        and step-families included.
                    </p>
                    <div className="welcome-actions">
                        <button className="btn btn-primary" onClick={handleNewTree}>
                            {Icons.plus} Create New Tree
                        </button>
                        <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
                            {Icons.upload} Import a Tree
                        </button>
                    </div>
                    <p className="welcome-hint">
                        Opens Family Webs .json files and FamilyBushes .fbft files. Your tree stays in this browser.
                    </p>
                    <div className="welcome-theme">
                        <ThemeSetting value={theme} onChange={setTheme} labelled />
                    </div>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.fbft,application/json"
                        style={{ display: 'none' }}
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
                    className="icon-button mobile-menu-button"
                    onClick={() => setShowMobileMenu(!showMobileMenu)}
                    aria-label="People"
                    aria-expanded={showMobileMenu}
                >
                    {Icons.list}
                </button>

                <div className="brand">
                    <img className="brand-logo" src={logoUrl} alt="" />
                    <div className="brand-text">
                        <span className="brand-name">Family Webs</span>
                        {treeData.name && (
                            <span className="tree-name" dir="auto">
                                {treeData.name}
                            </span>
                        )}
                    </div>
                </div>

                {homePerson && (
                    <div className="home-chip" title="Relationships are shown from this person">
                        {Icons.home}
                        <span dir="auto">{fullName(homePerson)}</span>
                    </div>
                )}

                <div className="view-mode-tabs" role="group" aria-label="View">
                    <button
                        className={`view-tab ${viewMode === 'web' ? 'active' : ''}`}
                        onClick={() => switchView('web')}
                        aria-pressed={viewMode === 'web'}
                        title="Web view"
                    >
                        {icon(Network)}
                        <span className="view-tab-label">Web view</span>
                    </button>
                    <button
                        className={`view-tab ${viewMode === 'generational' ? 'active' : ''}`}
                        onClick={() => switchView('generational')}
                        aria-pressed={viewMode === 'generational'}
                        title="Generations view"
                    >
                        {icon(Rows3)}
                        <span className="view-tab-label">Generations</span>
                    </button>
                </div>

                <div className="header-spacer" />

                {!readOnly && (
                    <div className="toggle-container">
                        <span className="toggle-label" id="edit-mode-label">
                            Editing
                        </span>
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
                    className="icon-button actions-menu-button"
                    onClick={() => setShowActionsMenu(open => !open)}
                    aria-label="More actions"
                    aria-expanded={showActionsMenu}
                >
                    {icon(EllipsisVertical, 20)}
                </button>

                <div className={`header-actions ${showActionsMenu ? 'open' : ''}`}>
                    {!readOnly && (
                        <button
                            className={`btn ${isMultiSelectMode ? 'btn-primary' : 'btn-ghost'}`}
                            onClick={() => {
                                setIsMultiSelectMode(!isMultiSelectMode);
                                if (isMultiSelectMode) {
                                    setSelectedNodes(new Set());
                                }
                                setShowActionsMenu(false);
                            }}
                            title={
                                isMultiSelectMode
                                    ? 'Stop selecting several people'
                                    : 'Drag a box to select and move several people'
                            }
                            aria-pressed={isMultiSelectMode}
                        >
                            {Icons.multiSelect} {isMultiSelectMode ? 'Done selecting' : 'Select'}
                        </button>
                    )}

                    {!readOnly && (
                        <>
                            <div className="export-menu-container">
                                <button
                                    className="btn btn-ghost"
                                    onClick={() => setShowExportMenu(open => !open)}
                                    aria-haspopup="menu"
                                    aria-expanded={showExportMenu}
                                >
                                    {Icons.download} Export
                                </button>
                                {showExportMenu && (
                                    <div className="export-menu" role="menu">
                                        <button
                                            role="menuitem"
                                            className="export-menu-item"
                                            onClick={() => handleExport('json')}
                                        >
                                            <strong>Family Webs (.json)</strong>
                                            <span>Everything, including positions</span>
                                        </button>
                                        <button
                                            role="menuitem"
                                            className="export-menu-item"
                                            onClick={() => handleExport('fbft')}
                                        >
                                            <strong>FamilyBushes (.fbft)</strong>
                                            <span>For opening in FamilyBushes</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                            <button
                                className="btn btn-ghost"
                                onClick={() => {
                                    setShowActionsMenu(false);
                                    fileInputRef.current?.click();
                                }}
                            >
                                {Icons.upload} Import
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".json,.fbft,application/json"
                                style={{ display: 'none' }}
                                onChange={handleFileUpload}
                            />
                        </>
                    )}

                    <span className="header-divider" aria-hidden="true" />

                    <button
                        className="btn btn-ghost btn-icon-only"
                        onClick={() => {
                            setShowActionsMenu(false);
                            setShowHelpModal(true);
                        }}
                        title="Help"
                        aria-label="Help"
                    >
                        {Icons.help}
                        <span className="menu-only-label">Help</span>
                    </button>

                    <ThemeSetting value={theme} onChange={setTheme} />
                </div>
            </header>

            {storageProblem && (
                <div className="callout callout-danger storage-banner" role="alert">
                    {storageProblem === 'conflict' ? (
                        <>
                            <p>
                                This tree was changed in another tab or window, so your latest change here was not
                                saved. Load the latest version to carry on.
                            </p>
                            <button className="btn btn-secondary" onClick={loadLatest}>
                                Load the latest version
                            </button>
                        </>
                    ) : (
                        <>
                            <p>
                                This browser could not save your latest change. Its storage may be full or turned off.
                                Export the tree to keep a copy.
                            </p>
                            <button className="btn btn-secondary" onClick={() => saveToBrowser(treeData)}>
                                Try again
                            </button>
                        </>
                    )}
                </div>
            )}

            <div className="main-content">
                {showMobileMenu && <div className="mobile-overlay" onClick={() => setShowMobileMenu(false)} />}

                <aside className={`sidebar ${showMobileMenu ? 'mobile-open' : ''}`}>
                    <div className="sidebar-header">
                        <h2 className="sidebar-title">
                            People
                            <span className="sidebar-count">{Object.keys(treeData.people).length}</span>
                        </h2>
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
                                dir="auto"
                                className="search-input"
                                placeholder="Search people"
                                aria-label="Search people"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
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
                                onClick={id => {
                                    selectPerson(id);
                                    setShowMobileMenu(false);
                                }}
                                isHomePerson={treeData.homePerson === personId}
                                relationship={relationships.get(personId) || null}
                                onSetHomePerson={handleSetHomePerson}
                            />
                        ))}

                        {filteredPeople.length === 0 && (
                            <div className="empty-state" style={{ padding: '40px 20px' }}>
                                <div className="empty-icon">{Icons.person}</div>
                                <p className="empty-text">
                                    {searchQuery ? 'No people match your search' : 'No family members yet'}
                                </p>
                            </div>
                        )}
                    </div>

                    {canEdit && (
                        <div className="sidebar-actions">
                            <button className="btn btn-primary btn-block" onClick={() => setShowAddPersonModal(true)}>
                                {Icons.plus} Add person
                            </button>
                            <div className="sidebar-actions-row">
                                <button className="btn btn-secondary" onClick={() => setShowAddMarriageModal(true)}>
                                    {Icons.marriage} Add relationship
                                </button>
                                <button
                                    className="btn btn-secondary"
                                    onClick={() => setShowEditRelationshipModal(true)}
                                >
                                    {Icons.edit} Edit relationship
                                </button>
                            </div>
                            <button
                                className="btn btn-ghost btn-danger-text btn-block"
                                onClick={() => setShowDeletePersonModal(true)}
                            >
                                {Icons.trash} Delete person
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
                                    <h3 className="empty-title">Start your family tree</h3>
                                    <p className="empty-text">
                                        Add your first family member to begin building your tree.
                                    </p>
                                    {canEdit && (
                                        <button
                                            className="btn btn-primary"
                                            style={{ marginTop: '24px' }}
                                            onClick={() => setShowAddPersonModal(true)}
                                        >
                                            {Icons.plus} Add the first person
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
                                        <span className="fab-menu-text">Add person</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowAddMarriageModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.marriage}</span>
                                        <span className="fab-menu-text">Add relationship</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowDeletePersonModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.trash}</span>
                                        <span className="fab-menu-text">Delete person</span>
                                    </button>
                                    <button
                                        className="mobile-fab-menu-item"
                                        onClick={() => {
                                            setShowEditRelationshipModal(true);
                                            setShowMobileFabMenu(false);
                                        }}
                                    >
                                        <span className="fab-menu-icon">{Icons.edit}</span>
                                        <span className="fab-menu-text">Edit relationship</span>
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
                        <div className={`detail-panel ${isMobile && showMobileDetailPanel ? 'mobile-open' : ''}`}>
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
            <HelpModal isOpen={showHelpModal} onClose={() => setShowHelpModal(false)} readOnly={readOnly} />
        </div>
    );
}
