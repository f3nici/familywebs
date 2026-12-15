import { Icons } from '../icons.js';
import { formatDate, getAge } from '../lib/dates.js';
import { avatarClass as avatarClassFor, findEvent, fullName, getInitials, onActivateKey } from '../lib/people.js';

export default function PersonListItem({ person, personId, isSelected, onClick, isHomePerson, relationship, onSetHomePerson }) {
    const birthEvent = findEvent(person, '$_BIRTH');
    const deathEvent = findEvent(person, '$_DEATH');
    const avatarClass = avatarClassFor(person);

    // Someone recorded as dead without a date has no age we can work out.
    const age = deathEvent && !deathEvent.dateStart ? null : getAge(birthEvent?.dateStart, deathEvent?.dateStart);

    return (
        <div
            className={`person-item ${isSelected ? 'selected' : ''}`}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={() => onClick(personId)}
            onKeyDown={onActivateKey(() => onClick(personId))}
        >
            <div className={`person-avatar ${avatarClass}`}>
                {getInitials(person.name)}
            </div>
            <div className="person-info">
                <div className="person-name">
                    {fullName(person)}
                    {isHomePerson && (
                        <span style={{marginLeft: '8px', fontSize: '0.9rem'}} title="Home Person">
                            {Icons.home}
                        </span>
                    )}
                </div>
                <div className="person-dates">
                    {relationship && (
                        <span style={{color: 'var(--primary)', fontWeight: '500', marginRight: '8px'}}>
                            {relationship} •
                        </span>
                    )}
                    {birthEvent?.dateStart ? formatDate(birthEvent.dateStart) : 'Birth unknown'}
                    {age !== null && ` • ${age} ${deathEvent ? 'years old at death' : 'years old'}`}
                </div>
            </div>
            {onSetHomePerson && (
                <button
                    className="btn btn-ghost btn-icon"
                    onClick={(e) => {
                        e.stopPropagation();
                        onSetHomePerson(personId);
                    }}
                    title={isHomePerson ? "Unset as home person" : "Set as home person"}
                    aria-label={isHomePerson ? `Unset ${fullName(person)} as home person` : `Set ${fullName(person)} as home person`}
                    aria-pressed={isHomePerson}
                    style={{marginLeft: 'auto', fontSize: '1.2rem'}}
                >
                    {Icons.home}
                </button>
            )}
        </div>
    );
}
