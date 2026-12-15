import { useEffect, useMemo, useState } from 'react';
import { Icons } from '../icons.js';
import { formatDate } from '../lib/dates.js';
import { calculateRelationship } from '../lib/family.js';
import { eventLabel } from '../lib/tree.js';
import { avatarClass as avatarClassFor, birthSurname, findEvent, fullName, getInitials, onActivateKey } from '../lib/people.js';

const EVENT_ICONS = { $_BIRTH: Icons.birth, $_DEATH: Icons.death, $_MARRIED: Icons.marriage };

export default function DetailPanel({ person, personId, treeData, isEditMode, onUpdate, onClose, onSelectPerson }) {
    const [editedPerson, setEditedPerson] = useState({...person});
    
    useEffect(() => {
        setEditedPerson({...person});
    }, [person, personId]);

    const avatarClass = avatarClassFor(person);
    const maiden = birthSurname(person);

    // Every dated event, oldest first: births and deaths, and anything else a
    // FamilyBushes file records (marriages, schools, places lived...).
    const datedEvents = useMemo(() => (Array.isArray(person.events) ? person.events : [])
        .filter(event => event && event.dateStart)
        .slice()
        .sort((a, b) => String(a.dateStart).localeCompare(String(b.dateStart))), [person.events]);

    const attributes = person.attributes && typeof person.attributes === 'object' && !Array.isArray(person.attributes)
        ? Object.entries(person.attributes).filter(([, value]) => value !== null && value !== undefined && value !== '')
        : [];

    // Calculate relationship to home person
    const relationshipToHome = useMemo(() => {
        if (!treeData.homePerson || treeData.homePerson === personId) return null;
        return calculateRelationship(treeData.homePerson, personId, treeData);
    }, [treeData, personId]);

    // Find relationships
    const relationships = useMemo(() => {
        const rels = { parents: [], spouses: [], children: [], siblings: [] };
        
        treeData.mariages.forEach(marriage => {
            if (marriage.length < 2) return;
            
            const parents = marriage.slice(0, 2);
            const children = marriage.slice(2);
            
            // Check if this person is a child in this marriage
            if (children.includes(personId)) {
                parents.forEach(parentId => {
                    if (treeData.people[parentId]) {
                        rels.parents.push({ id: parentId, person: treeData.people[parentId] });
                    }
                });
                // Siblings from same marriage
                children.forEach(childId => {
                    if (childId !== personId && treeData.people[childId]) {
                        rels.siblings.push({ id: childId, person: treeData.people[childId] });
                    }
                });
            }
            
            // Check if this person is a parent in this marriage
            if (parents.includes(personId)) {
                const spouseId = parents.find(id => id !== personId);
                if (spouseId && treeData.people[spouseId]) {
                    if (!rels.spouses.find(s => s.id === spouseId)) {
                        rels.spouses.push({ id: spouseId, person: treeData.people[spouseId] });
                    }
                }
                children.forEach(childId => {
                    if (treeData.people[childId] && !rels.children.find(c => c.id === childId)) {
                        rels.children.push({ id: childId, person: treeData.people[childId] });
                    }
                });
            }
        });
        
        return rels;
    }, [treeData, personId]);

    const handleInputChange = (field, value) => {
        setEditedPerson(prev => ({...prev, [field]: value}));
    };

    const handleEventChange = (eventType, field, value) => {
        setEditedPerson(prev => {
            const events = [...(prev.events || [])];
            const eventIndex = events.findIndex(e => e.type === eventType);
            if (eventIndex >= 0) {
                const updated = {...events[eventIndex], [field]: value};
                // A cleared date with nothing else recorded removes the event,
                // so clearing a death date doesn't leave someone marked as dead.
                if (field === 'dateStart' && !value && !updated.comment && !updated.dateEnd && !updated.latLon) {
                    events.splice(eventIndex, 1);
                } else {
                    events[eventIndex] = updated;
                }
            } else if (value) {
                events.push({ type: eventType, [field]: value, comment: '' });
            }
            return {...prev, events};
        });
    };

    const handleSave = () => {
        onUpdate(personId, editedPerson);
    };

    const getEventValue = (eventType, field) => {
        const event = findEvent(editedPerson, eventType);
        return event?.[field] || '';
    };

    return (
        <div className="detail-panel-content slide-in">
            <div className="detail-header">
                <div>
                    <div className={`detail-avatar ${avatarClass}`}>
                        {getInitials(person.name)}
                    </div>
                    <h2 className="detail-title">{person.name || 'Unnamed'}</h2>
                    <p className="detail-subtitle">
                        {person.surname}
                        {maiden && ` (née ${maiden})`}
                    </p>
                    {relationshipToHome && (
                        <p style={{
                            marginTop: '8px',
                            padding: '4px 12px',
                            background: 'var(--bg-selected)',
                            borderRadius: '12px',
                            fontSize: '0.85rem',
                            color: 'var(--primary)',
                            fontWeight: '500',
                            display: 'inline-block'
                        }}>
                            {relationshipToHome} to {treeData.people[treeData.homePerson]?.name}
                        </p>
                    )}
                </div>
                <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close details">
                    {Icons.close}
                </button>
            </div>

            <div className="detail-content">
                {isEditMode ? (
                    <>
                        <div className="detail-section">
                            <h3 className="section-title">Basic Information</h3>
                            <div className="form-group">
                                <label className="form-label">First Name(s)</label>
                                <input 
                                    type="text"
                                    className="form-input"
                                    value={editedPerson.name || ''}
                                    onChange={(e) => handleInputChange('name', e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Surname</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={editedPerson.surname || ''}
                                    onChange={(e) => handleInputChange('surname', e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Maiden Name (optional)</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={editedPerson.maidenName || editedPerson.surnameAssumed || ''}
                                    onChange={(e) => {
                                        const value = e.target.value;
                                        // FamilyBushes keeps this as surnameAssumed; keep both in step.
                                        setEditedPerson(prev => ({
                                            ...prev,
                                            maidenName: value,
                                            ...(prev.surnameAssumed !== undefined ? { surnameAssumed: value } : {}),
                                        }));
                                    }}
                                    placeholder="e.g., Johnson"
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Gender</label>
                                <select 
                                    className="form-input form-select"
                                    value={editedPerson.gender || ''}
                                    onChange={(e) => handleInputChange('gender', e.target.value)}
                                >
                                    <option value="">Select...</option>
                                    <option value="MALE">Male</option>
                                    <option value="FEMALE">Female</option>
                                    <option value="OTHER">Other</option>
                                    <option value="UNKNOWN">Unknown</option>
                                </select>
                            </div>
                        </div>

                        <div className="detail-section">
                            <h3 className="section-title">Life Events</h3>
                            <div className="form-group">
                                <label className="form-label">Birth Date</label>
                                <input 
                                    type="date"
                                    className="form-input"
                                    value={getEventValue('$_BIRTH', 'dateStart')}
                                    onChange={(e) => handleEventChange('$_BIRTH', 'dateStart', e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Death Date</label>
                                <input 
                                    type="date"
                                    className="form-input"
                                    value={getEventValue('$_DEATH', 'dateStart')}
                                    onChange={(e) => handleEventChange('$_DEATH', 'dateStart', e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="detail-section">
                            <h3 className="section-title">Notes</h3>
                            <div className="form-group">
                                <textarea 
                                    className="form-input form-textarea"
                                    value={editedPerson.information || ''}
                                    onChange={(e) => handleInputChange('information', e.target.value)}
                                    placeholder="Add notes about this person..."
                                />
                            </div>
                        </div>

                        <button className="btn btn-primary" onClick={handleSave} style={{width: '100%'}}>
                            Save Changes
                        </button>
                    </>
                ) : (
                    <>
                        <div className="detail-section">
                            <h3 className="section-title">Life Events</h3>
                            <div className="event-list">
                                {datedEvents.map((event, index) => (
                                    <div className="event-item" key={`${event.type}-${index}`}>
                                        <div className={`event-icon ${event.type === '$_BIRTH' ? 'event-birth' : event.type === '$_DEATH' ? 'event-death' : ''}`}>
                                            {EVENT_ICONS[event.type] || '•'}
                                        </div>
                                        <div className="event-info">
                                            <div className="event-type">{eventLabel(event.type)}</div>
                                            <div className="event-date">
                                                {formatDate(event.dateStart)}
                                                {event.dateEnd && ` to ${formatDate(event.dateEnd)}`}
                                            </div>
                                            {event.comment && <div className="event-comment">{event.comment}</div>}
                                        </div>
                                    </div>
                                ))}
                                {datedEvents.length === 0 && (
                                    <p style={{color: 'var(--text-muted)', fontStyle: 'italic'}}>
                                        No events recorded
                                    </p>
                                )}
                            </div>
                        </div>

                        {attributes.length > 0 && (
                            <div className="detail-section">
                                <h3 className="section-title">Details</h3>
                                <dl className="attribute-list">
                                    {attributes.map(([name, value]) => (
                                        <div className="attribute-item" key={name}>
                                            <dt>{name}</dt>
                                            <dd>{String(value)}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        )}

                        {relationships.spouses.length > 0 && (
                            <div className="detail-section">
                                <h3 className="section-title">Spouse(s)</h3>
                                <div className="relationship-list">
                                    {relationships.spouses.map(({id, person}) => (
                                        <div 
                                            key={id} 
                                            className="relationship-item"
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => onSelectPerson(id)}
                                            onKeyDown={onActivateKey(() => onSelectPerson(id))}
                                        >
                                            <span className="relationship-type">Spouse</span>
                                            <span className="relationship-name">{fullName(person)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {relationships.parents.length > 0 && (
                            <div className="detail-section">
                                <h3 className="section-title">Parents</h3>
                                <div className="relationship-list">
                                    {relationships.parents.map(({id, person}) => (
                                        <div 
                                            key={id} 
                                            className="relationship-item"
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => onSelectPerson(id)}
                                            onKeyDown={onActivateKey(() => onSelectPerson(id))}
                                        >
                                            <span className="relationship-type">Parent</span>
                                            <span className="relationship-name">{fullName(person)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {relationships.children.length > 0 && (
                            <div className="detail-section">
                                <h3 className="section-title">Children</h3>
                                <div className="relationship-list">
                                    {relationships.children.map(({id, person}) => (
                                        <div 
                                            key={id} 
                                            className="relationship-item"
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => onSelectPerson(id)}
                                            onKeyDown={onActivateKey(() => onSelectPerson(id))}
                                        >
                                            <span className="relationship-type">Child</span>
                                            <span className="relationship-name">{fullName(person)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {relationships.siblings.length > 0 && (
                            <div className="detail-section">
                                <h3 className="section-title">Siblings</h3>
                                <div className="relationship-list">
                                    {relationships.siblings.map(({id, person}) => (
                                        <div 
                                            key={id} 
                                            className="relationship-item"
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => onSelectPerson(id)}
                                            onKeyDown={onActivateKey(() => onSelectPerson(id))}
                                        >
                                            <span className="relationship-type">Sibling</span>
                                            <span className="relationship-name">{fullName(person)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {person.information && (
                            <div className="detail-section">
                                <h3 className="section-title">Notes</h3>
                                <p style={{color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap'}}>
                                    {person.information}
                                </p>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
