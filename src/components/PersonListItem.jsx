import { Icons } from '../icons.js';
import { formatDate, getAge } from '../lib/dates.js';
import { avatarClass as avatarClassFor, findEvent, fullName, getInitials, onActivateKey } from '../lib/people.js';

export default function PersonListItem({
    person,
    personId,
    isSelected,
    onClick,
    isHomePerson,
    relationship,
    onSetHomePerson,
}) {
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
            <div className={`person-avatar ${avatarClass}`}>{getInitials(person.name)}</div>
            <div className="person-info">
                <div className="person-name">
                    <span className="person-name-text" dir="auto">
                        {fullName(person)}
                    </span>
                    {isHomePerson && (
                        <span className="person-home" title="Home person">
                            {Icons.home}
                        </span>
                    )}
                </div>
                <div className="person-dates">
                    {relationship && <span className="person-relationship">{relationship}</span>}
                    <span className="person-life">
                        {birthEvent?.dateStart ? formatDate(birthEvent.dateStart) : 'Birth unknown'}
                        {age !== null && ` · ${deathEvent ? `died at ${age}` : `age ${age}`}`}
                    </span>
                </div>
            </div>
            {onSetHomePerson && (
                <button
                    className={`btn btn-ghost btn-icon home-toggle ${isHomePerson ? 'active' : ''}`}
                    onClick={e => {
                        e.stopPropagation();
                        onSetHomePerson(personId);
                    }}
                    title={isHomePerson ? 'Unset as home person' : 'Set as home person'}
                    aria-label={
                        isHomePerson
                            ? `Unset ${fullName(person)} as home person`
                            : `Set ${fullName(person)} as home person`
                    }
                    aria-pressed={isHomePerson}
                >
                    {Icons.home}
                </button>
            )}
        </div>
    );
}
