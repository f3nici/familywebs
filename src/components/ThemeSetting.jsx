import { Monitor, Moon, Sun } from 'lucide-react';
import { icon } from '../icons.js';

const OPTIONS = [
    { value: 'auto', label: 'Auto', title: 'Auto: follow this device', Icon: Monitor },
    { value: 'light', label: 'Light', title: 'Light theme', Icon: Sun },
    { value: 'dark', label: 'Dark', title: 'Dark theme', Icon: Moon },
];

/** Segmented Auto / Light / Dark buttons. `labelled` always shows the words. */
export default function ThemeSetting({ value, onChange, labelled = false }) {
    return (
        <div className={`segmented theme-setting${labelled ? ' labelled' : ''}`} role="group" aria-label="Theme">
            {OPTIONS.map(({ value: option, label, title, Icon }) => (
                <button
                    key={option}
                    type="button"
                    className={`segmented-option${value === option ? ' active' : ''}`}
                    aria-pressed={value === option}
                    aria-label={label}
                    title={title}
                    onClick={() => onChange(option)}
                >
                    {icon(Icon, 16)}
                    <span className="segmented-label">{label}</span>
                </button>
            ))}
        </div>
    );
}
