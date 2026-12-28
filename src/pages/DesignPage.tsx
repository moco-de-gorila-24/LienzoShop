import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { fetchDesign } from "../lib/api";
import { formatMoney, priceOf } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useProducts } from "../lib/useProducts";
import { useCart } from "../context/CartContext";
import { ColorPicker } from "../components/ColorPicker";
import { ProductMockup } from "../components/ProductMockup";
import { DesignSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";

export function DesignPage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const design = useAsync(() => fetchDesign(slug), [slug]);
  const options = useProducts();
  const { add } = useCart();

  const [colorId, setColorId] = useState<string | null>(params.get("color"));
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  if (design.loading || options.loading) return <DesignSkeleton />;
  const error = design.error ?? options.error;
  if (error) return <ErrorMessage error={error} />;
  const d = design.data;
  const current = options.data!.find((o) => o.product.slug === params.get("producto")) ?? options.data![0];
  if (!d || !current) {
    return (
      <p className="py-20 text-center">
        Diseño no encontrado. <Link to="/" className="text-link">Ver diseños</Link>
      </p>
    );
  }

  const { product, colors, sizes } = current;
  const color = colors.find((c) => c.id === colorId) ?? colors[0];
  // With a single size (a mug) there is nothing to choose.
  const selectedSize = sizes.length === 1 ? sizes[0] : sizes.find((s) => s.code === size);
  const unitPrice = priceOf(product, d, selectedSize);

  const handleAdd = () => {
    if (!color || !selectedSize) return;
    add(
      {
        productSlug: product.slug,
        productName: product.name,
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
    <div className="aparece grid items-start gap-8 md:grid-cols-2 lg:gap-14">
      <div className="escenario rounded-3xl p-6 sm:p-10 md:sticky md:top-20 lg:top-6 bajo:p-6">
        {color && <ProductMockup product={product.slug} colorHex={color.hex} imageUrl={d.image_url} alt={`${product.name} ${d.name} color ${color.name}`} className="mx-auto w-full bajo:max-w-[calc((100dvh-10rem)*0.91)]" />}
      </div>

      <div>
        <Link to={`/?producto=${product.slug}`} className="text-link text-sm">← {product.plural}</Link>
        <h1 className="mt-4 text-4xl leading-none sm:text-5xl bajo:mt-3 bajo:text-4xl">{d.name}</h1>
        <p className="mt-4 text-2xl font-semibold bajo:mt-2">{formatMoney(unitPrice)}</p>
        {d.description && <p className="mt-3 text-lg text-muted">{d.description}</p>}

        <fieldset className="mt-8 bajo:mt-5">
          <legend className="mb-3 font-semibold">
            Color: <span className="font-normal text-muted">{color?.name}</span>
          </legend>
          <ColorPicker
            colors={colors}
            selectedId={color?.id}
            onSelect={(id) => {
              setColorId(id);
              touch();
            }}
          />
        </fieldset>

        <fieldset className="mt-8 bajo:mt-5">
          <legend className="mb-3 font-semibold">
            {sizes.length === 1 ? <>Tamaño: <span className="font-normal text-muted">{sizes[0].code}</span></> : "Talla"}
          </legend>
          <div className="flex flex-wrap gap-2" hidden={sizes.length === 1}>
            {sizes.map((s) => (
              <button
                key={s.code}
                aria-pressed={s.code === size}
                onClick={() => {
                  setSize(s.code);
                  touch();
                }}
                className={`min-h-12 min-w-14 rounded-2xl border-2 px-4 font-semibold transition-colors ${
                  s.code === size ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
                }`}
              >
                {s.code}
                {s.extra_cents > 0 && <span className="ml-1 text-sm font-normal">+{formatMoney(s.extra_cents)}</span>}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-8 flex items-center gap-3 bajo:mt-6">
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
            className="min-h-12 w-20 rounded-full border-2 border-line bg-surface px-4"
          />
          <button
            onClick={handleAdd}
            disabled={!selectedSize}
            className="btn flex-1"
          >
            {selectedSize ? "Agregar al carrito" : "Elige una talla"}
          </button>
        </div>
        {added && (
          <p role="status" className="mt-4 rounded-2xl bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100">
            Listo, ya está en tu carrito. <Link to="/carrito" className="text-link">Ver carrito</Link>
          </p>
        )}
      </div>
    </div>
  );
}
