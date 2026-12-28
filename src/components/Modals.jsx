import { useMemo, useState } from 'react';
import { Icons, icon } from '../icons.js';
import { TriangleAlert } from 'lucide-react';
import { fullName, searchText } from '../lib/people.js';
import { LIMITS, cleanPerson, findSamePerson } from '../lib/validate.js';

const STALE_FAMILY =
    'This relationship was changed in another tab or window. Close this form and open it again to see the change.';

function familyError(result, partner2) {
    if (result === 'stale') return STALE_FAMILY;
    if (result === 'duplicate') {
        return partner2
            ? 'These two already have a relationship in the tree. Use Edit relationship to change it or add children.'
            : 'This person already has a relationship with no second partner. Use Edit relationship to add children to it.';
    }
    return '';
}

function FormError({ message }) {
    if (!message) return null;
    return (
        <p className="form-error" role="alert">
            {message}
        </p>
    );
}

export function AddPersonModal({ isOpen, onClose, onAdd, treeData }) {
    const [newPerson, setNewPerson] = useState({
        name: '',
        surname: '',
        maidenName: '',
        gender: '',
        events: [],
        information: '',
        photos: [],
        attachments: [],
    });
    const [birthDate, setBirthDate] = useState('');
    const [error, setError] = useState('');

    if (!isOpen) return null;

    const close = () => {
        setError('');
        onClose();
    };

    const handleSubmit = () => {
        const { person, error: problem } = cleanPerson(
            {
                ...newPerson,
                events: birthDate ? [{ type: '$_BIRTH', dateStart: birthDate, comment: '' }] : [],
            },
            { requireSurname: true },
        );
        if (problem) {
            setError(problem);
            return;
        }
        if (
            findSamePerson(treeData.people, person) &&
            !window.confirm(
                `${fullName(person)} is already in the tree${birthDate ? ' with the same birth date' : ''}. Add another person with the same name?`,
            )
        ) {
            return;
        }
        setError('');
        onAdd(person);
        setNewPerson({
            name: '',
            surname: '',
            maidenName: '',
            gender: '',
            events: [],
            information: '',
            photos: [],
            attachments: [],
        });
        setBirthDate('');
        onClose();
    };

    return (
        <div className="modal-overlay" onClick={close}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Add New Person</h2>
                    <button className="btn btn-ghost btn-icon" onClick={close} aria-label="Close">
                        {Icons.close}
                    </button>
                </div>
                <div className="modal-body">
                    <div className="form-group">
                        <label className="form-label">First Name(s) *</label>
                        <input
                            type="text"
                            className="form-input"
                            dir="auto"
                            maxLength={LIMITS.name}
                            value={newPerson.name}
                            onChange={e => setNewPerson(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="e.g., John William"
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Surname *</label>
                        <input
                            type="text"
                            className="form-input"
                            dir="auto"
                            maxLength={LIMITS.surname}
                            value={newPerson.surname}
                            onChange={e => setNewPerson(prev => ({ ...prev, surname: e.target.value }))}
                            placeholder="e.g., Smith"
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Maiden Name (optional)</label>
                        <input
                            type="text"
                            className="form-input"
                            dir="auto"
                            maxLength={LIMITS.maidenName}
                            value={newPerson.maidenName || ''}
                            onChange={e => setNewPerson(prev => ({ ...prev, maidenName: e.target.value }))}
                            placeholder="e.g., Johnson"
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Gender</label>
                        <select
                            className="form-input form-select"
                            value={newPerson.gender}
                            onChange={e => setNewPerson(prev => ({ ...prev, gender: e.target.value }))}
                        >
                            <option value="">Select...</option>
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                            <option value="OTHER">Other</option>
                            <option value="UNKNOWN">Unknown</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Birth Date</label>
                        <input
                            type="date"
                            className="form-input"
                            value={birthDate}
                            onChange={e => setBirthDate(e.target.value)}
                        />
                    </div>
                    <FormError message={error} />
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={close}>
                        Cancel
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSubmit}
                        disabled={!newPerson.name.trim() || !newPerson.surname.trim()}
                    >
                        Add Person
                    </button>
                </div>
            </div>
        </div>
    );
}

export function AddMarriageModal({ isOpen, onClose, onAdd, treeData }) {
    const [spouse1, setSpouse1] = useState('');
    const [spouse2, setSpouse2] = useState('');
    const [selectedChildren, setSelectedChildren] = useState([]);
    const [spouse1Search, setSpouse1Search] = useState('');
    const [spouse2Search, setSpouse2Search] = useState('');
    const [childrenSearch, setChildrenSearch] = useState('');
    const [error, setError] = useState('');

    // Filter people based on search
    const filteredSpouse1Options = useMemo(() => {
        return Object.entries(treeData.people).filter(([id, person]) => {
            const fullName = searchText(person);
            return fullName.includes(spouse1Search.toLowerCase());
        });
    }, [treeData.people, spouse1Search]);

    const filteredSpouse2Options = useMemo(() => {
        return Object.entries(treeData.people)
            .filter(([id]) => id !== spouse1)
            .filter(([id, person]) => {
                const fullName = searchText(person);
                return fullName.includes(spouse2Search.toLowerCase());
            });
    }, [treeData.people, spouse1, spouse2Search]);

    const filteredChildrenOptions = useMemo(() => {
        return Object.entries(treeData.people)
            .filter(([id]) => id !== spouse1 && id !== spouse2)
            .filter(([id, person]) => {
                const fullName = searchText(person);
                return fullName.includes(childrenSearch.toLowerCase());
            });
    }, [treeData.people, spouse1, spouse2, childrenSearch]);

    if (!isOpen) return null;

    const close = () => {
        setError('');
        onClose();
    };

    const handleSubmit = () => {
        if (spouse1 && spouse1 !== spouse2) {
            const problem = familyError(onAdd(spouse1, spouse2 || null, selectedChildren), spouse2);
            if (problem) {
                setError(problem);
                return;
            }
            setError('');
            setSpouse1('');
            setSpouse2('');
            setSelectedChildren([]);
            setSpouse1Search('');
            setSpouse2Search('');
            setChildrenSearch('');
            onClose();
        }
    };

    const toggleChild = childId => {
        setSelectedChildren(prev => (prev.includes(childId) ? prev.filter(id => id !== childId) : [...prev, childId]));
    };

    return (
        <div className="modal-overlay" onClick={close}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Add Relationship</h2>
                    <button className="btn btn-ghost btn-icon" onClick={close} aria-label="Close">
                        {Icons.close}
                    </button>
                </div>
                <div className="modal-body">
                    <div className="form-group">
                        <label className="form-label">First Partner</label>
                        <input
                            type="text"
                            dir="auto"
                            className="form-input"
                            placeholder="Search first partner..."
                            value={spouse1Search}
                            onChange={e => setSpouse1Search(e.target.value)}
                            style={{ marginBottom: '8px' }}
                        />
                        <select
                            className="form-input form-select"
                            value={spouse1}
                            onChange={e => {
                                setSpouse1(e.target.value);
                                setError('');
                            }}
                            size="5"
                        >
                            <option value="">Select person...</option>
                            {filteredSpouse1Options.map(([id, person]) => (
                                <option key={id} value={id} dir="auto">
                                    {fullName(person)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Second Partner (optional)</label>
                        <input
                            type="text"
                            dir="auto"
                            className="form-input"
                            placeholder="Search second partner..."
                            value={spouse2Search}
                            onChange={e => setSpouse2Search(e.target.value)}
                            style={{ marginBottom: '8px' }}
                        />
                        <select
                            className="form-input form-select"
                            value={spouse2}
                            onChange={e => {
                                setSpouse2(e.target.value);
                                setError('');
                            }}
                            size="5"
                        >
                            <option value="">None or unknown</option>
                            {filteredSpouse2Options.map(([id, person]) => (
                                <option key={id} value={id} dir="auto">
                                    {fullName(person)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--border-subtle)' }}>
                        <h4 className="modal-subheading">Children (Optional)</h4>
                        <input
                            type="text"
                            dir="auto"
                            className="form-input"
                            placeholder="Search children..."
                            value={childrenSearch}
                            onChange={e => setChildrenSearch(e.target.value)}
                            style={{ marginBottom: '8px' }}
                        />
                        <div
                            style={{
                                maxHeight: '200px',
                                overflowY: 'auto',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '8px',
                                padding: '8px',
                            }}
                        >
                            {filteredChildrenOptions.map(([id, person]) => (
                                <label
                                    key={id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        padding: '8px',
                                        cursor: 'pointer',
                                        borderRadius: '4px',
                                        marginBottom: '4px',
                                        backgroundColor: selectedChildren.includes(id)
                                            ? 'var(--bg-selected)'
                                            : 'transparent',
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedChildren.includes(id)}
                                        onChange={() => toggleChild(id)}
                                        style={{ marginRight: '8px' }}
                                    />
                                    <span className="choice-name" dir="auto">
                                        {fullName(person)}
                                    </span>
                                </label>
                            ))}
                            {filteredChildrenOptions.length === 0 && (
                                <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '8px' }}>
                                    {childrenSearch
                                        ? 'No people match your search'
                                        : 'No other people available to select as children'}
                                </p>
                            )}
                        </div>
                    </div>
                    <FormError message={error} />
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={close}>
                        Cancel
                    </button>
                    <button className="btn btn-primary" onClick={handleSubmit} disabled={!spouse1}>
                        Add Relationship
                    </button>
                </div>
            </div>
        </div>
    );
}

export function DeletePersonModal({ isOpen, onClose, onDelete, treeData }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedPerson, setSelectedPerson] = useState('');

    const filteredPeople = useMemo(() => {
        return Object.entries(treeData.people).filter(([id, person]) => {
            const fullName = searchText(person);
            return fullName.includes(searchQuery.toLowerCase());
        });
    }, [treeData.people, searchQuery]);

    if (!isOpen) return null;

    const handleSubmit = () => {
        if (selectedPerson) {
            onDelete(selectedPerson);
            setSelectedPerson('');
            setSearchQuery('');
            onClose();
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Delete Person</h2>
                    <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
                        {Icons.close}
                    </button>
                </div>
                <div className="modal-body">
                    <div className="form-group">
                        <label className="form-label">Search Person</label>
                        <input
                            type="text"
                            dir="auto"
                            className="form-input"
                            placeholder="Search person to delete..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{ marginBottom: '8px' }}
                        />
                        <select
                            className="form-input form-select"
                            value={selectedPerson}
                            onChange={e => setSelectedPerson(e.target.value)}
                            size="10"
                            style={{ minHeight: '200px' }}
                        >
                            <option value="">Select person to delete...</option>
                            {filteredPeople.map(([id, person]) => (
                                <option key={id} value={id} dir="auto">
                                    {fullName(person)}
                                </option>
                            ))}
                        </select>
                        {filteredPeople.length === 0 && searchQuery && (
                            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '8px' }}>
                                No people match your search
                            </p>
                        )}
                    </div>
                    {selectedPerson && (
                        <div className="callout callout-danger" role="note">
                            {icon(TriangleAlert)}
                            <p>This permanently deletes this person and removes them from every relationship.</p>
                        </div>
                    )}
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>
                        Cancel
                    </button>
                    <button className="btn btn-danger" onClick={handleSubmit} disabled={!selectedPerson}>
                        {Icons.trash} Delete Person
                    </button>
                </div>
            </div>
        </div>
    );
}

export function EditRelationshipModal({ isOpen, onClose, onUpdate, onDelete, treeData }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRelationship, setSelectedRelationship] = useState(-1);
    const [editedSpouse1, setEditedSpouse1] = useState('');
    const [editedSpouse2, setEditedSpouse2] = useState('');
    const [editedChildren, setEditedChildren] = useState([]);
    const [spouse1Search, setSpouse1Search] = useState('');
    const [spouse2Search, setSpouse2Search] = useState('');
    const [childrenSearch, setChildrenSearch] = useState('');
    // The family as it was when it was picked, to spot a change from another tab.
    const [original, setOriginal] = useState(null);
    const [error, setError] = useState('');

    const relationshipsList = useMemo(() => {
        return treeData.mariages
            .map((marriage, index) => {
                if (!Array.isArray(marriage) || marriage.length < 2) return null;

                const parentNames = marriage
                    .slice(0, 2)
                    .map(id => (id == null ? null : treeData.people[id]))
                    .filter(Boolean)
                    .map(fullName);
                if (parentNames.length === 0) return null;

                const childrenNames = marriage
                    .slice(2)
                    .map(childId => treeData.people[childId])
                    .filter(Boolean)
                    .map(fullName)
                    .join(', ');

                const displayText = `${parentNames.join(' & ')}${childrenNames ? ` (Children: ${childrenNames})` : ''}`;

                return {
                    index,
                    displayText,
                    searchText: displayText.toLowerCase(),
                };
            })
            .filter(Boolean);
    }, [treeData]);

    const filteredRelationships = useMemo(() => {
        return relationshipsList.filter(rel => rel.searchText.includes(searchQuery.toLowerCase()));
    }, [relationshipsList, searchQuery]);

    // Filter people for spouse selection
    const filteredSpouse1Options = useMemo(() => {
        return Object.entries(treeData.people).filter(([id, person]) => {
            const fullName = searchText(person);
            return fullName.includes(spouse1Search.toLowerCase());
        });
    }, [treeData.people, spouse1Search]);

    const filteredSpouse2Options = useMemo(() => {
        return Object.entries(treeData.people)
            .filter(([id]) => id !== editedSpouse1)
            .filter(([id, person]) => {
                const fullName = searchText(person);
                return fullName.includes(spouse2Search.toLowerCase());
            });
    }, [treeData.people, editedSpouse1, spouse2Search]);

    const filteredChildrenOptions = useMemo(() => {
        return Object.entries(treeData.people)
            .filter(([id]) => id !== editedSpouse1 && id !== editedSpouse2)
            .filter(([id, person]) => {
                const fullName = searchText(person);
                return fullName.includes(childrenSearch.toLowerCase());
            });
    }, [treeData.people, editedSpouse1, editedSpouse2, childrenSearch]);

    // Picking a relationship fills the fields from it once, so a change saved
    // in another tab never replaces what is being typed here.
    const selectRelationship = index => {
        const marriage = index >= 0 ? treeData.mariages[index] : null;
        setError('');
        if (marriage) {
            // Keep the one known parent in the first slot so the form can save it
            const [first, second] = marriage[0] == null ? [marriage[1], null] : [marriage[0], marriage[1]];
            setSelectedRelationship(index);
            setOriginal(marriage);
            setEditedSpouse1(first == null ? '' : String(first));
            setEditedSpouse2(second == null ? '' : String(second));
            setEditedChildren(marriage.slice(2));
        } else {
            setSelectedRelationship(-1);
            setOriginal(null);
            setEditedSpouse1('');
            setEditedSpouse2('');
            setEditedChildren([]);
        }
    };

    if (!isOpen) return null;

    const close = () => {
        selectRelationship(-1);
        setSearchQuery('');
        setSpouse1Search('');
        setSpouse2Search('');
        setChildrenSearch('');
        onClose();
    };

    const finish = result => {
        if (result === 'ok') close();
        else setError(familyError(result, editedSpouse2));
    };

    const handleUpdate = () => {
        if (selectedRelationship >= 0 && editedSpouse1 && editedSpouse1 !== editedSpouse2) {
            finish(onUpdate(selectedRelationship, editedSpouse1, editedSpouse2 || null, editedChildren, original));
        }
    };

    const handleDelete = () => {
        if (selectedRelationship >= 0) finish(onDelete(selectedRelationship, original));
    };

    const toggleChild = childId => {
        setEditedChildren(prev => (prev.includes(childId) ? prev.filter(id => id !== childId) : [...prev, childId]));
    };

    return (
        <div className="modal-overlay" onClick={close}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Edit Relationship</h2>
                    <button className="btn btn-ghost btn-icon" onClick={close} aria-label="Close">
                        {Icons.close}
                    </button>
                </div>
                <div className="modal-body">
                    <div className="form-group">
                        <label className="form-label">Select Relationship</label>
                        <input
                            type="text"
                            dir="auto"
                            className="form-input"
                            placeholder="Search relationship..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            style={{ marginBottom: '8px' }}
                        />
                        <select
                            className="form-input form-select"
                            value={selectedRelationship}
                            onChange={e => selectRelationship(Number(e.target.value))}
                            size="5"
                            style={{ minHeight: '120px' }}
                        >
                            <option value="-1">Select relationship to edit...</option>
                            {filteredRelationships.map(rel => (
                                <option key={rel.index} value={rel.index}>
                                    {rel.displayText}
                                </option>
                            ))}
                        </select>
                        {filteredRelationships.length === 0 && searchQuery && (
                            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '8px' }}>
                                No relationships match your search
                            </p>
                        )}
                        {relationshipsList.length === 0 && (
                            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '8px' }}>
                                No relationships available
                            </p>
                        )}
                    </div>

                    {selectedRelationship >= 0 && (
                        <>
                            <div
                                style={{
                                    marginTop: '24px',
                                    paddingTop: '24px',
                                    borderTop: '1px solid var(--border-subtle)',
                                }}
                            >
                                <h4 className="modal-subheading">Edit Partners</h4>
                                <div className="form-group">
                                    <label className="form-label">First Partner</label>
                                    <input
                                        type="text"
                                        dir="auto"
                                        className="form-input"
                                        placeholder="Search first partner..."
                                        value={spouse1Search}
                                        onChange={e => setSpouse1Search(e.target.value)}
                                        style={{ marginBottom: '8px' }}
                                    />
                                    <select
                                        className="form-input form-select"
                                        value={editedSpouse1}
                                        onChange={e => setEditedSpouse1(e.target.value)}
                                        size="5"
                                    >
                                        <option value="">Select person...</option>
                                        {filteredSpouse1Options.map(([id, person]) => (
                                            <option key={id} value={id} dir="auto">
                                                {fullName(person)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Second Partner (optional)</label>
                                    <input
                                        type="text"
                                        dir="auto"
                                        className="form-input"
                                        placeholder="Search second partner..."
                                        value={spouse2Search}
                                        onChange={e => setSpouse2Search(e.target.value)}
                                        style={{ marginBottom: '8px' }}
                                    />
                                    <select
                                        className="form-input form-select"
                                        value={editedSpouse2}
                                        onChange={e => setEditedSpouse2(e.target.value)}
                                        size="5"
                                    >
                                        <option value="">None or unknown</option>
                                        {filteredSpouse2Options.map(([id, person]) => (
                                            <option key={id} value={id} dir="auto">
                                                {fullName(person)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div
                                    style={{
                                        marginTop: '24px',
                                        paddingTop: '24px',
                                        borderTop: '1px solid var(--border-subtle)',
                                    }}
                                >
                                    <h4 className="modal-subheading">Children (Optional)</h4>
                                    <input
                                        type="text"
                                        dir="auto"
                                        className="form-input"
                                        placeholder="Search children..."
                                        value={childrenSearch}
                                        onChange={e => setChildrenSearch(e.target.value)}
                                        style={{ marginBottom: '8px' }}
                                    />
                                    <div
                                        style={{
                                            maxHeight: '200px',
                                            overflowY: 'auto',
                                            border: '1px solid var(--border-subtle)',
                                            borderRadius: '8px',
                                            padding: '8px',
                                        }}
                                    >
                                        {filteredChildrenOptions.map(([id, person]) => (
                                            <label
                                                key={id}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    padding: '8px',
                                                    cursor: 'pointer',
                                                    borderRadius: '4px',
                                                    marginBottom: '4px',
                                                    backgroundColor: editedChildren.includes(id)
                                                        ? 'var(--bg-selected)'
                                                        : 'transparent',
                                                }}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={editedChildren.includes(id)}
                                                    onChange={() => toggleChild(id)}
                                                    style={{ marginRight: '8px' }}
                                                />
                                                <span className="choice-name" dir="auto">
                                                    {fullName(person)}
                                                </span>
                                            </label>
                                        ))}
                                        {filteredChildrenOptions.length === 0 && (
                                            <p
                                                style={{
                                                    color: 'var(--text-muted)',
                                                    fontStyle: 'italic',
                                                    padding: '8px',
                                                }}
                                            >
                                                {childrenSearch
                                                    ? 'No people match your search'
                                                    : 'No other people available to select as children'}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                    <FormError message={error} />
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={close}>
                        Cancel
                    </button>
                    {selectedRelationship >= 0 && (
                        <>
                            <button className="btn btn-primary" onClick={handleUpdate} disabled={!editedSpouse1}>
                                {Icons.edit} Update Relationship
                            </button>
                            <button className="btn btn-danger" onClick={handleDelete}>
                                {Icons.trash} Delete
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export function HelpModal({ isOpen, onClose, readOnly = false }) {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px' }}>
                <div className="modal-header">
                    <h2 className="modal-title">Help & Instructions</h2>
                    <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
                        {Icons.close}
                    </button>
                </div>
                <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                    <div className="detail-section">
                        <h3 className="section-title">Getting Started</h3>
                        <p className="help-text">
                            Family Webs helps you create interactive family trees with support for complex relationships
                            including remarriages, half-siblings, and step-families.
                        </p>
                    </div>

                    {readOnly ? (
                        <div className="detail-section">
                            <h3 className="section-title">Exploring</h3>
                            <ul className="help-list">
                                <li>
                                    <strong>Details:</strong> Click on any person in the tree or sidebar to see their
                                    details
                                </li>
                                <li>
                                    <strong>Home Person:</strong> Click the home icon next to a person to see how
                                    everyone else is related to them
                                </li>
                                <li>
                                    <strong>Views:</strong> Switch between Web view and Generations at the top of the
                                    page
                                </li>
                            </ul>
                        </div>
                    ) : (
                        <div className="detail-section">
                            <h3 className="section-title">Adding People & Relationships</h3>
                            <ul className="help-list">
                                <li>
                                    <strong>Add Person:</strong> Click the "Add Person" button in the sidebar to create
                                    a new family member
                                </li>
                                <li>
                                    <strong>Add Relationship:</strong> Click "Add Relationship" to connect two partners,
                                    or one parent on their own, and optionally add their children
                                </li>
                                <li>
                                    <strong>Edit Details:</strong> Click on any person in the tree or sidebar to view
                                    and edit their information
                                </li>
                                <li>
                                    <strong>Set Home Person:</strong> Click the home icon next to a person to set them
                                    as the reference point for relationship calculations
                                </li>
                            </ul>
                        </div>
                    )}

                    <div className="detail-section">
                        <h3 className="section-title">View Modes</h3>
                        <ul className="help-list">
                            <li>
                                <strong>Web view:</strong> Shows family members as an interactive web with relationship
                                lines. You can drag people around to position them
                            </li>
                            <li>
                                <strong>Generations:</strong> Shows family members organized by generation in a
                                traditional family tree layout
                            </li>
                        </ul>
                    </div>

                    {!readOnly && (
                        <>
                            <div className="detail-section help-callout">
                                <h3 className="section-title">Saving Your Work</h3>
                                <ol className="help-list">
                                    <li>
                                        <strong>Saved in this browser:</strong> Changes and positions are saved in this
                                        browser as you work, but are lost if you clear browser data or use another
                                        browser or device
                                    </li>
                                    <li>
                                        <strong>Export to keep a copy:</strong> Click "Export" to download your tree as
                                        a Family Webs JSON file (keeps positions) or a FamilyBushes .fbft file
                                    </li>
                                    <li>
                                        <strong>Import to open a copy:</strong> Click "Import" and choose a .json or
                                        .fbft file. This replaces the tree in this browser, so export first if you want
                                        to keep it
                                    </li>
                                </ol>
                            </div>

                            <div className="detail-section">
                                <h3 className="section-title">Edit Mode</h3>
                                <p className="help-text">
                                    Use the "Editing" switch at the top to switch between editing and view-only mode. In
                                    view-only mode, you can explore the tree without accidentally making changes.
                                </p>
                            </div>
                        </>
                    )}

                    <div className="detail-section">
                        <h3 className="section-title">Tips</h3>
                        <ul className="help-list">
                            <li>Use the search box to quickly find family members</li>
                            <li>Drag people in the web view to arrange them how you like</li>
                            {!readOnly && <li>Export your tree regularly to avoid losing work</li>}
                            <li>Relationships to the home person are shown automatically</li>
                        </ul>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn btn-primary" onClick={onClose} style={{ width: '100%' }}>
                        Got it!
                    </button>
                </div>
            </div>
        </div>
    );
}
