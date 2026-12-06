import { useId } from "react";

/**
 * One choice out of a few, as real radio buttons (useful-design u-segmented). The filled mark slides to the chosen
 * option (u-indicator); without anchor positioning, or with reduced motion, the chosen option simply stays filled.
 */
export default function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="u-segmented u-indicator">
      <legend className="u-visually-hidden">{legend}</legend>
      {options.map((o) => (
        <label key={o.key} className="u-segmented__option">
          <input type="radio" name={name} value={o.key} checked={value === o.key} onChange={() => onChange(o.key)} />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
