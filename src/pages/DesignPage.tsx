import { useState } from "react";
import { Link, useParams } from "react-router";
import { fetchDesign, fetchShirtOptions } from "../lib/api";
import { formatMoney } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useCart } from "../context/CartContext";
import { TeeMockup } from "../components/TeeMockup";
import { ErrorMessage, Loading } from "../components/Status";

export function DesignPage() {
  const { slug = "" } = useParams();
  const design = useAsync(() => fetchDesign(slug), [slug]);
  const options = useAsync(fetchShirtOptions, []);
  const { add } = useCart();

  const [colorId, setColorId] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  if (design.loading || options.loading) return <Loading />;
  const error = design.error ?? options.error;
  if (error) return <ErrorMessage error={error} />;
  const d = design.data;
  if (!d) {
    return (
      <p className="py-20 text-center">
        Diseño no encontrado. <Link to="/" className="underline">Ver diseños</Link>
      </p>
    );
  }

  const { colors, sizes } = options.data!;
  const color = colors.find((c) => c.id === colorId) ?? colors[0];
  const selectedSize = sizes.find((s) => s.code === size);
  const unitPrice = d.price_cents + (selectedSize?.extra_cents ?? 0);

  const handleAdd = () => {
    if (!color || !selectedSize) return;
    add(
      {
        designId: d.id,
        designSlug: d.slug,
        designName: d.name,
        imageUrl: d.image_url,
        colorId: color.id,
        colorName: color.name,
        colorHex: color.hex,
        size: selectedSize.code,
        priceCents: unitPrice,
      },
      quantity,
    );
    setAdded(true);
  };

  const touch = () => setAdded(false);

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div className="rounded-xl bg-stone-100 p-8">
        {color && <TeeMockup colorHex={color.hex} imageUrl={d.image_url} alt={`Camiseta ${d.name} color ${color.name}`} className="w-full" />}
      </div>

      <div>
        <Link to="/" className="text-sm text-stone-500 hover:text-stone-900">← Diseños</Link>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">{d.name}</h1>
        <p className="mt-4 text-2xl">{formatMoney(unitPrice)}</p>
        {d.description && <p className="mt-4 text-stone-700">{d.description}</p>}

        <fieldset className="mt-8">
          <legend className="mb-3 text-sm font-medium">
            Color: <span className="font-normal text-stone-600">{color?.name}</span>
          </legend>
          <div className="flex flex-wrap gap-3">
            {colors.map((c) => (
              <button
                key={c.id}
                title={c.name}
                aria-label={c.name}
                aria-pressed={c.id === color?.id}
                onClick={() => {
                  setColorId(c.id);
                  touch();
                }}
                className={`h-10 w-10 rounded-full ring-1 ring-stone-300 ring-offset-2 transition ${
                  c.id === color?.id ? "ring-2 ring-stone-900" : "hover:ring-stone-500"
                }`}
                style={{ background: c.hex }}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-8">
          <legend className="mb-3 text-sm font-medium">Talla</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <button
                key={s.code}
                aria-pressed={s.code === size}
                onClick={() => {
                  setSize(s.code);
                  touch();
                }}
                className={`min-w-14 rounded border px-4 py-2 text-sm ${
                  s.code === size ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:border-stone-900"
                }`}
              >
                {s.code}
                {s.extra_cents > 0 && <span className="ml-1 text-xs opacity-70">+{formatMoney(s.extra_cents)}</span>}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-8 flex items-center gap-3">
          <label className="sr-only" htmlFor="qty">Cantidad</label>
          <input
            id="qty"
            type="number"
            min={1}
            max={20}
            value={quantity}
            onChange={(e) => {
              setQuantity(Math.max(1, Math.min(Number(e.target.value) || 1, 20)));
              touch();
            }}
            className="w-20 rounded border border-stone-300 px-3 py-3"
          />
          <button
            onClick={handleAdd}
            disabled={!selectedSize}
            className="flex-1 rounded bg-stone-900 px-6 py-3 font-medium text-white hover:bg-stone-700 disabled:bg-stone-300"
          >
            {selectedSize ? "Agregar al carrito" : "Elige una talla"}
          </button>
        </div>
        {added && (
          <p className="mt-4 text-sm text-green-700">
            Agregada. <Link to="/carrito" className="font-medium underline">Ver carrito</Link>
          </p>
        )}
      </div>
    </div>
  );
}
