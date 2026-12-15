import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icons, icon } from '../icons.js';
import { Lock, LockOpen, LoaderCircle, Maximize, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import ReactFlow, {
    Background,
    MiniMap,
    useNodesState,
    useEdgesState,
    Handle,
    Position,
    useReactFlow,
    ReactFlowProvider,
} from 'reactflow';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from 'd3-force';
import Legend from './Legend.jsx';
import { formatDate } from '../lib/dates.js';
import { listFamilies, relationshipsToHome } from '../lib/family.js';
import { avatarClass as avatarClassFor, birthSurname, findEvent, getInitials } from '../lib/people.js';

const PersonNode = ({ data, selected }) => {
    const birthEvent = findEvent(data.person, '$_BIRTH');
    const deathEvent = findEvent(data.person, '$_DEATH');
    const isDeceased = !!deathEvent;
    const avatarClass = avatarClassFor(data.person);
    const maiden = birthSurname(data.person);

    return (
        <div className={`react-flow-person-node ${selected ? 'selected' : ''} ${isDeceased ? 'deceased' : ''}`}>
            <Handle
                type="target"
                position={Position.Top}
                id="target-top"
                className="react-flow-handle handle-top"
            />
            <Handle
                type="source"
                position={Position.Top}
                id="source-top"
                className="react-flow-handle handle-top"
            />

            <div className={`node-avatar-small ${avatarClass}`}>
                {getInitials(data.person?.name)}
            </div>
            <div className="node-name-small">
                {data.person?.name}
                {data.isHomePerson && (
                    <span className="node-home" title="Home person">{Icons.home}</span>
                )}
            </div>
            <div className="node-surname-small">
                {data.person?.surname}
                {maiden && ` (née ${maiden})`}
            </div>
            {data.relationship && (
                <div className="node-relationship">{data.relationship}</div>
            )}
            {(birthEvent?.dateStart || deathEvent?.dateStart) && (
                <div className="node-dates-small">
                    {birthEvent?.dateStart && formatDate(birthEvent.dateStart, 'month')}
                    {birthEvent?.dateStart && deathEvent?.dateStart && ' — '}
                    {deathEvent?.dateStart && formatDate(deathEvent.dateStart, 'month')}
                </div>
            )}

            <Handle
                type="target"
                position={Position.Bottom}
                id="target-bottom"
                className="react-flow-handle handle-bottom"
            />
            <Handle
                type="source"
                position={Position.Bottom}
                id="source-bottom"
                className="react-flow-handle handle-bottom"
            />
        </div>
    );
};

const MarriageNode = ({ selected }) => {
    return (
        <div className={`react-flow-marriage-node ${selected ? 'selected' : ''}`}>
            <Handle
                type="target"
                position={Position.Top}
                id="target-top"
                className="react-flow-handle handle-top"
            />
            <Handle
                type="source"
                position={Position.Top}
                id="source-top"
                className="react-flow-handle handle-top"
            />

            <div className="marriage-circle"></div>

            <Handle
                type="target"
                position={Position.Bottom}
                id="target-bottom"
                className="react-flow-handle handle-bottom"
            />
            <Handle
                type="source"
                position={Position.Bottom}
                id="source-bottom"
                className="react-flow-handle handle-bottom"
            />
        </div>
    );
};

const FluidEdge = ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    style = {},
    data = {},
    markerEnd,
    source,
    target,
    selected
}) => {
    const personNodeHeight = 140;
    const marriageNodeSize = 30;

    const isSourceMarriage = String(source).startsWith('marriage-');
    const isTargetMarriage = String(target).startsWith('marriage-');

    let adjustedSourceX = sourceX;
    let adjustedSourceY = sourceY;

    if (sourcePosition === Position.Bottom) {
        adjustedSourceY = sourceY - (isSourceMarriage ? marriageNodeSize / 2 : personNodeHeight / 2) - 6;
    } else if (sourcePosition === Position.Top) {
        adjustedSourceY = sourceY + (isSourceMarriage ? marriageNodeSize / 2 : personNodeHeight / 2) + 6;
    }

    let adjustedTargetX = targetX;
    let adjustedTargetY = targetY;

    if (targetPosition === Position.Bottom) {
        adjustedTargetY = targetY - (isTargetMarriage ? marriageNodeSize / 2 : personNodeHeight / 2) - 6;
    } else if (targetPosition === Position.Top) {
        adjustedTargetY = targetY + (isTargetMarriage ? marriageNodeSize / 2 : personNodeHeight / 2) + 6;
    }

    const path = `M ${adjustedSourceX},${adjustedSourceY} L ${adjustedTargetX},${adjustedTargetY}`;

    const isMarriageEdge = data.type === 'marriage';

    const isHighlighted = data.selectedPerson && (
        data.parent1Id === data.selectedPerson ||
        data.parent2Id === data.selectedPerson ||
        data.childId === data.selectedPerson
    );

    const edgeClass = isMarriageEdge ? 'marriage-edge' : 'child-edge';
    const highlightClass = isHighlighted ? 'highlighted' : '';

    return (
        <>
            <path
                id={id}
                className={`react-flow-edge-path ${edgeClass} ${highlightClass}`}
                d={path}
                markerEnd={markerEnd}
                style={style}
            />
        </>
    );
};

const NODE_WIDTH = 180;
const NODE_HEIGHT = 140;
const MARRIAGE_NODE_SIZE = 30;

// Where a family's joining node goes by default: centred below its partners,
// or below the one partner of a single-parent family.
const defaultMarriagePosition = (parentNodes) => {
    const centreX = parentNodes.reduce((sum, node) => sum + node.position.x, 0) / parentNodes.length + NODE_WIDTH / 2;
    const bottomY = Math.max(...parentNodes.map(node => node.position.y)) + NODE_HEIGHT + 40;
    return { x: centreX - MARRIAGE_NODE_SIZE / 2, y: bottomY };
};

/**
 * Nodes and edges for the web view. Saved positions (from the file, or from
 * the nodes already on screen) win; anyone without one gets a spot in a
 * simple generation grid.
 */
export const calculateFluidLayout = (treeData, viewState = null) => {
    const nodes = [];
    const edges = [];
    const horizontalSpacing = 100;
    const verticalSpacing = 200;

    const savedPositions = Array.isArray(viewState?.nodes)
        ? viewState.nodes.reduce((acc, node) => {
            if (node && Number.isFinite(node.x) && Number.isFinite(node.y)) acc[node.id] = { x: node.x, y: node.y };
            return acc;
        }, {})
        : null;

    const families = listFamilies(treeData.mariages).filter(family =>
        family.parents.every(id => treeData.people[id]));
    const generations = {};

    const childIds = new Set();
    const parentIds = new Set();
    families.forEach(({ parents, children }) => {
        parents.forEach(id => parentIds.add(id));
        children.forEach(id => childIds.add(id));
    });

    const rootIds = [...parentIds].filter(id => !childIds.has(id));
    const queue = rootIds.map(id => ({ id, gen: 0 }));
    const visited = new Set();

    while (queue.length > 0) {
        const { id, gen } = queue.shift();
        if (visited.has(id) || !treeData.people[id]) continue;
        visited.add(id);
        if (!generations[gen]) generations[gen] = [];
        generations[gen].push(id);

        families.forEach(({ parents, children }) => {
            if (!parents.includes(id)) return;
            parents.forEach(partnerId => {
                if (!visited.has(partnerId)) queue.push({ id: partnerId, gen });
            });
            children.forEach(childId => {
                if (!visited.has(childId)) queue.push({ id: childId, gen: gen + 1 });
            });
        });
    }

    Object.keys(treeData.people).forEach(id => {
        if (!visited.has(id)) {
            if (!generations[0]) generations[0] = [];
            generations[0].push(id);
        }
    });

    const relationships = relationshipsToHome(treeData);
    const nodeById = new Map();
    let currentY = 100;
    Object.keys(generations).sort((a, b) => Number(a) - Number(b)).forEach(genKey => {
        const peopleInGen = generations[genKey];
        const totalWidth = (peopleInGen.length - 1) * (NODE_WIDTH + horizontalSpacing);
        let currentX = -totalWidth / 2 + 500; // Centre around x=500

        peopleInGen.forEach(personId => {
            const node = {
                id: personId,
                type: 'personNode',
                position: savedPositions?.[personId] ?? { x: currentX, y: currentY },
                data: {
                    person: treeData.people[personId],
                    personId,
                    isHomePerson: treeData.homePerson === personId,
                    relationship: relationships.get(personId) || null,
                },
            };
            nodes.push(node);
            nodeById.set(personId, node);
            currentX += NODE_WIDTH + horizontalSpacing;
        });
        currentY += verticalSpacing;
    });

    const seen = new Set();
    families.forEach(({ id: marriageNodeId, marriage, parents, children }) => {
        if (seen.has(marriageNodeId)) return;
        seen.add(marriageNodeId);
        const parentNodes = parents.map(id => nodeById.get(id)).filter(Boolean);
        if (parentNodes.length === 0) return;

        const [parent1Id, parent2Id] = marriage;
        nodes.push({
            id: marriageNodeId,
            type: 'marriageNode',
            position: savedPositions?.[marriageNodeId] ?? defaultMarriagePosition(parentNodes),
            data: {},
        });

        parents.forEach(parentId => {
            edges.push({
                id: `edge-${parentId}-to-${marriageNodeId}`,
                source: parentId,
                sourceHandle: 'source-bottom',
                target: marriageNodeId,
                targetHandle: 'target-top',
                type: 'fluidEdge',
                data: { type: 'marriage', parent1Id, parent2Id },
            });
        });

        children.forEach(childId => {
            if (!nodeById.has(childId)) return;
            edges.push({
                id: `edge-${marriageNodeId}-to-${childId}`,
                source: marriageNodeId,
                sourceHandle: 'source-bottom',
                target: childId,
                targetHandle: 'target-top',
                type: 'fluidEdge',
                data: { type: 'child', parent1Id, parent2Id, childId },
            });
        });
    });

    return { nodes, edges };
};

const applyWebMode = (nodes, edges) => {
    return new Promise((resolve) => {
        if (!nodes || nodes.length === 0) {
            resolve(nodes);
            return;
        }

        const nodesCopy = nodes.map(n => ({ ...n }));

        const simNodes = nodesCopy.map(node => ({
            id: node.id,
            x: node.position.x + 90, // Center of node (nodeWidth/2)
            y: node.position.y + 70, // Center of node (nodeHeight/2)
            fx: null, // Allow free movement
            fy: null,
            type: node.type
        }));

        const simLinks = edges.map(edge => ({
            source: edge.source,
            target: edge.target,
            type: edge.data?.type || 'unknown'
        }));

        const simulation = forceSimulation(simNodes)
            .force('link', forceLink(simLinks)
                .id(d => d.id)
                .distance(d => {
                    if (d.type === 'marriage') return 80;
                    if (d.type === 'child') return 120;
                    return 100;
                })
                .strength(0.9)
            )
            .force('charge', forceManyBody()
                .strength(d => {
                    if (d.type === 'marriageNode') return -400;
                    return -1000;
                })
            )
            .force('center', forceCenter(500, 400))
            .force('collision', forceCollide()
                .radius(d => {
                    if (d.type === 'personNode') return 150;
                    return 60;
                })
                .strength(0.9)
                .iterations(4)
            )
            .alphaDecay(0.015)
            .velocityDecay(0.5);

        const ticksPerFrame = 10;
        let tickCount = 0;
        const maxTicks = 800;

        const tick = () => {
            for (let i = 0; i < ticksPerFrame; i++) {
                simulation.tick();
                tickCount++;
            }

            if (simulation.alpha() < 0.005 || tickCount >= maxTicks) {
                simulation.stop();

                const simById = new Map(simNodes.map(n => [n.id, n]));
                nodesCopy.forEach(node => {
                    const simNode = simById.get(node.id);
                    if (simNode) {
                        node.position = {
                            x: simNode.x - 90,
                            y: simNode.y - 70
                        };
                    }
                });

                resolve(nodesCopy);
            } else {
                requestAnimationFrame(tick);
            }
        };

        requestAnimationFrame(tick);
    });
};

const FluidTreeControls = ({ nodes, edges, setNodes, isLocked, setIsLocked, readOnly }) => {
    const { fitView, zoomIn, zoomOut } = useReactFlow();
    const [isApplyingWebMode, setIsApplyingWebMode] = useState(false);

    const handleWebMode = async () => {
        if (isApplyingWebMode || !nodes || nodes.length === 0) {
            return;
        }

        setIsApplyingWebMode(true);

        try {
            const organizedNodes = await applyWebMode(nodes, edges);

            setNodes(organizedNodes);

            setTimeout(() => {
                fitView({
                    padding: 0.2,
                    duration: 800,
                    maxZoom: 1.5
                });
            }, 100);
        } catch (error) {
            console.error('Error during Web Mode:', error);
        } finally {
            setIsApplyingWebMode(false);
        }
    };

    const handleFitView = () => {
        fitView({
            padding: 0.2,
            duration: 800,
            maxZoom: 1.5
        });
    };

    return (
        <div className="fluid-tree-controls">
            <div className="gen-view-controls">
                <button className="gen-control-btn mobile-hide" onClick={() => zoomIn({ duration: 200 })} title="Zoom in" aria-label="Zoom in">{icon(ZoomIn)}</button>
                <button className="gen-control-btn mobile-hide" onClick={() => zoomOut({ duration: 200 })} title="Zoom out" aria-label="Zoom out">{icon(ZoomOut)}</button>
                <button className="gen-control-btn" onClick={handleFitView} title="Fit to screen" aria-label="Fit to screen">{icon(Maximize)}</button>
                <button
                    className={`gen-control-btn ${isLocked ? 'active' : ''}`}
                    onClick={() => setIsLocked(!isLocked)}
                    title={isLocked ? "Unlock: let people be moved" : "Lock: stop people being moved"}
                    aria-label={isLocked ? 'Unlock moving people' : 'Lock moving people'}
                    aria-pressed={isLocked}
                >
                    {isLocked ? icon(Lock) : icon(LockOpen)}
                </button>
            </div>
            {!readOnly && (
            <button
                className="organize-btn"
                onClick={handleWebMode}
                disabled={isApplyingWebMode}
                title="Lay the web out again from scratch"
            >
                <span className={`organize-icon ${isApplyingWebMode ? 'spinning' : ''}`}>{isApplyingWebMode ? icon(LoaderCircle) : icon(RefreshCw)}</span>
                <span className="organize-text">{isApplyingWebMode ? 'Arranging…' : 'Re-arrange'}</span>
            </button>
            )}
        </div>
    );
};

// The positions of the nodes on screen, in the shape a saved layout uses.
const positionsOf = (nodes) => nodes.map(node => ({ id: node.id, x: node.position.x, y: node.position.y }));

const FluidTreeInner = ({ treeData, selectedPerson, onSelectPerson, getNodePositionsRef, isMultiSelectMode, readOnly }) => {
    // The first layout comes from the saved view state; after that the nodes
    // on screen are the source of positions, so dragging is never undone.
    const [initialLayout] = useState(() => calculateFluidLayout(treeData, treeData.viewState));
    const [nodes, setNodes, onNodesChangeBase] = useNodesState(initialLayout.nodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialLayout.edges);
    const [isLocked, setIsLocked] = useState(true);
    const isFirstSync = useRef(true);

    // Keep the picture in step with the tree: people added, removed, renamed
    // or re-linked, and the home person changed. Everyone keeps where they
    // are; only new people and new families get a default spot.
    useEffect(() => {
        if (isFirstSync.current) {
            isFirstSync.current = false;
            return;
        }
        setNodes(currentNodes => {
            const selected = new Set(currentNodes.filter(node => node.selected).map(node => node.id));
            const { nodes: freshNodes } = calculateFluidLayout(treeData, { nodes: positionsOf(currentNodes) });
            return freshNodes.map(node => (selected.has(node.id) ? { ...node, selected: true } : node));
        });
        setEdges(() => calculateFluidLayout(treeData, null).edges.map(edge => ({
            ...edge,
            data: { ...edge.data, selectedPerson },
        })));
        // selectedPerson is applied by its own effect below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [treeData.people, treeData.mariages, treeData.homePerson, setNodes, setEdges]);

    // In multi-select mode, a family's joining node is selected along with
    // both of its partners, so the family moves as one.
    const onNodesChange = useCallback((changes) => {
        onNodesChangeBase(changes);
        if (!isMultiSelectMode || !changes.some(change => change.type === 'select')) return;
        setNodes(currentNodes => {
            const selectedIds = new Set(currentNodes.filter(node => node.selected).map(node => node.id));
            listFamilies(treeData.mariages).forEach(({ id, parents }) => {
                if (parents.length === 2 && parents.every(parentId => selectedIds.has(parentId))) selectedIds.add(id);
            });
            let changed = false;
            const next = currentNodes.map(node => {
                const shouldSelect = selectedIds.has(node.id);
                if (!!node.selected === shouldSelect) return node;
                changed = true;
                return { ...node, selected: shouldSelect };
            });
            return changed ? next : currentNodes;
        });
    }, [onNodesChangeBase, isMultiSelectMode, treeData.mariages, setNodes]);

    useEffect(() => {
        if (getNodePositionsRef) {
            getNodePositionsRef.current = () => nodes;
        }
    }, [nodes, getNodePositionsRef]);

    // Outside multi-select mode, the selected node is the selected person.
    useEffect(() => {
        if (!isMultiSelectMode) {
            setNodes(currentNodes =>
                currentNodes.map(node => ({
                    ...node,
                    selected: node.id === selectedPerson
                }))
            );
        }
    }, [selectedPerson, setNodes, isMultiSelectMode]);

    useEffect(() => {
        setEdges(currentEdges =>
            currentEdges.map(edge => ({
                ...edge,
                data: {
                    ...edge.data,
                    selectedPerson
                }
            }))
        );
    }, [selectedPerson, setEdges]);

    const nodeTypes = useMemo(() => ({
        personNode: PersonNode,
        marriageNode: MarriageNode,
    }), []);

    const edgeTypes = useMemo(() => ({
        fluidEdge: FluidEdge,
    }), []);

    const onNodeClick = useCallback((event, node) => {
        if (node.type === 'personNode' && node.data.personId) {
            onSelectPerson(node.data.personId);
        }
    }, [onSelectPerson]);

    return (
        <>
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onNodeClick={onNodeClick}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                fitView
                fitViewOptions={{ duration: 0 }}
                minZoom={0.01}
                maxZoom={2}
                defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
                nodesDraggable={!isLocked}
                nodesConnectable={false}
                elementsSelectable={true}
                panOnDrag={isMultiSelectMode ? [2] : true}
                selectionOnDrag={isMultiSelectMode}
                panOnScroll={isMultiSelectMode}
                autoPanOnNodeDrag={false}
                autoPanOnConnect={false}
            >
                <Background color="var(--canvas-dot)" gap={24} size={1.2} />
                <MiniMap
                    position="bottom-left"
                    nodeColor={(node) => (node.type === 'personNode' ? 'var(--minimap-node)' : 'var(--line-partner)')}
                    maskColor="var(--minimap-mask)"
                    style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px'
                    }}
                />
            </ReactFlow>
            <FluidTreeControls
                nodes={nodes}
                edges={edges}
                setNodes={setNodes}
                isLocked={isLocked}
                setIsLocked={setIsLocked}
                readOnly={readOnly}
            />
            <Legend />
        </>
    );
};

export default function FluidTree({ treeData, selectedPerson, onSelectPerson, getNodePositionsRef, isMultiSelectMode, readOnly = false }) {
    if (!treeData || !treeData.people || Object.keys(treeData.people).length === 0) {
        return (
            <div className="empty-state">
                <div className="empty-icon">{Icons.tree}</div>
                <h3 className="empty-title">No Family Members Yet</h3>
                <p className="empty-text">
                    Add your first family member to see the relationship lines.
                </p>
            </div>
        );
    }

    return (
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
            <ReactFlowProvider>
                <FluidTreeInner
                    treeData={treeData}
                    selectedPerson={selectedPerson}
                    onSelectPerson={onSelectPerson}
                    getNodePositionsRef={getNodePositionsRef}
                    isMultiSelectMode={isMultiSelectMode}
                    readOnly={readOnly}
                />
            </ReactFlowProvider>
        </div>
    );
}
