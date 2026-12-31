/** A row of buttons where exactly one is selected (like a cockpit selector switch). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  look = 'switch',
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** 'tabs' for the parts of a whole screen (underlined), 'switch' for a choice within one. */
  look?: 'tabs' | 'switch';
}) {
  return (
    <div className={look === 'tabs' ? 'segmented segmented--tabs' : 'segmented'} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className="segmented__option"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
