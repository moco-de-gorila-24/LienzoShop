import type { ProductColor } from "../lib/types";

type Props = {
  colors: ProductColor[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

export function ColorPicker({ colors, selectedId, onSelect }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          key={c.id}
          type="button"
          title={c.name}
          aria-label={c.name}
          aria-pressed={c.id === selectedId}
          onClick={() => onSelect(c.id)}
          className={`h-11 w-11 rounded-full border-2 p-1 transition-colors ${
            c.id === selectedId ? "border-ink" : "border-transparent hover:border-ink/40"
          }`}
        >
          <span className="block h-full w-full rounded-full ring-1 ring-ink/25" style={{ background: c.hex }} />
        </button>
      ))}
    </div>
  );
}
