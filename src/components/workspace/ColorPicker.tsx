import { wsStyle } from '@/components/workspace/WorkspaceMark';
import { WORKSPACE_COLORS, type WorkspaceColor } from '@/lib/workspaces';

export function ColorPicker({
  value,
  onChange,
  disabled,
}: {
  value: WorkspaceColor;
  onChange: (color: WorkspaceColor) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="label">Colour</legend>
      <div className="flex gap-1">
        {WORKSPACE_COLORS.map((color) => (
          <label key={color} style={wsStyle({ color })} className="grid h-10 w-10 cursor-pointer place-items-center" title={color}>
            <input
              type="radio"
              name="workspace-color"
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              aria-label={color}
              className="peer sr-only"
            />
            <span className="ws-dot h-6 w-6 rounded-full ring-ink-primary ring-offset-2 ring-offset-bg-raised peer-checked:ring-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
