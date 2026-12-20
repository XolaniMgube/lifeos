'use client';

// Labelled fields, shared by the project, client and money screens.

import { useId, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { toUrl } from '@/lib/projects';

type Common = { label: string; disabled?: boolean };

export function TextField({
  label,
  value,
  onChange,
  disabled,
  type = 'text',
  suggestions,
  placeholder,
  required,
  max,
}: Common & {
  value?: string;
  onChange: (value: string | undefined) => void;
  type?: 'text' | 'email' | 'tel' | 'date' | 'time';
  /** Offered while typing; anything else may still be entered. */
  suggestions?: string[];
  placeholder?: string;
  required?: boolean;
  max?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input
        id={id}
        type={type}
        disabled={disabled}
        placeholder={placeholder}
        required={required}
        max={max}
        list={suggestions?.length ? `${id}-list` : undefined}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="field"
      />
      {!!suggestions?.length && (
        <datalist id={`${id}-list`}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}

export function ChoiceField<T extends string>({
  label,
  value,
  options,
  empty,
  onChange,
  disabled,
}: Common & { value?: T; options: Record<T, string>; empty?: string; onChange: (value: T | undefined) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} disabled={disabled} value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)} className="field">
        {empty !== undefined && <option value="">{empty}</option>}
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>{options[key]}</option>
        ))}
      </select>
    </div>
  );
}

export function NotesField({ label, value, onChange, disabled, rows = 5 }: Common & { value?: string; onChange: (value: string | undefined) => void; rows?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <textarea id={id} rows={rows} readOnly={disabled} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} className="field" />
    </div>
  );
}

/** Passes on the value when you leave the field, and only one that makes sense. */
function CheckedField({
  label,
  initial,
  parse,
  problem,
  onSave,
  disabled,
  inputMode,
  required,
  after,
}: Common & {
  initial: string;
  /** Returns false when the text cannot be used. */
  parse: (text: string) => boolean;
  problem: string;
  onSave: (text: string) => void;
  inputMode: 'url' | 'decimal';
  required?: boolean;
  after?: React.ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft.trim() !== '' && !parse(draft);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex gap-1">
        <input
          id={id}
          inputMode={inputMode}
          disabled={disabled}
          required={required}
          value={draft ?? initial}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-problem` : undefined}
          onChange={(e) => {
            const text = e.target.value;
            // Also stops a surrounding form from being saved without this value.
            e.target.setCustomValidity(text.trim() && !parse(text) ? problem : '');
            setDraft(text);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => {
            if (draft === null || invalid) return;
            if (draft.trim() !== initial) onSave(draft.trim());
            setDraft(null);
          }}
          className="field"
        />
        {after}
      </div>
      {invalid && <p id={`${id}-problem`} className="mt-1 text-xs text-danger">{problem}</p>}
    </div>
  );
}

export function LinkField({ value, onChange, ...common }: Common & { value?: string; onChange: (value: string | undefined) => void }) {
  return (
    <CheckedField
      {...common}
      initial={value ?? ''}
      parse={(text) => toUrl(text) !== undefined}
      problem="Enter a web address, such as example.co.za"
      onSave={(text) => onChange(toUrl(text))}
      inputMode="url"
      after={
        value && (
          <a href={value} target="_blank" rel="noreferrer" aria-label={`Open ${common.label.toLowerCase()}`} title="Open in a new tab" className="btn btn-ghost btn-icon shrink-0">
            <Icon name="open" size={16} />
          </a>
        )
      }
    />
  );
}

export function MoneyField({ value, onChange, problem = 'Enter an amount, such as 7000', ...common }: Common & { problem?: string; value?: number; onChange: (value: number | undefined) => void; required?: boolean }) {
  // People type "7 000", "R7,000" or "7000.50".
  const clean = (text: string) => text.replace(/[R\s]/gi, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return (
    <CheckedField
      {...common}
      initial={value === undefined ? '' : String(value)}
      parse={(text) => /^\d{1,10}(\.\d{1,2})?$/.test(clean(text))}
      problem={problem}
      onSave={(text) => onChange(text ? Number(clean(text)) : undefined)}
      inputMode="decimal"
    />
  );
}
