import { useState } from "react";
import { Link, useParams } from "react-router";
import { fetchProduct } from "../lib/api";
import { formatMoney } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useCart } from "../context/CartContext";
import { ErrorMessage, Loading } from "../components/Status";

export function ProductPage() {
  const { slug = "" } = useParams();
  const { data: product, error, loading } = useAsync(() => fetchProduct(slug), [slug]);
  const { add } = useCart();
  const [variantId, setVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);

  if (loading) return <Loading />;
  if (error) return <ErrorMessage error={error} />;
  if (!product) {
    return (
      <p className="py-20 text-center">
        Producto no encontrado. <Link to="/" className="underline">Volver a la tienda</Link>
      </p>
    );
  }

  const variants = product.product_variants;
  const variant =
    variants.find((v) => v.id === variantId) ?? variants.find((v) => v.stock > 0) ?? variants[0];
  const soldOut = !variant || variant.stock === 0;

  const handleAdd = () => {
    if (!variant || soldOut) return;
    add(
      {
        variantId: variant.id,
        productName: product.name,
        productSlug: product.slug,
        variantName: variant.name,
        priceCents: variant.price_cents,
        image: product.images[0] ?? null,
        stock: variant.stock,
      },
      quantity,
    );
    setAdded(true);
  };

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div>
        <div className="aspect-square overflow-hidden rounded-lg bg-stone-200">
          {product.images[imageIndex] && (
            <img src={product.images[imageIndex]} alt={product.name} className="h-full w-full object-cover" />
          )}
        </div>
        {product.images.length > 1 && (
          <div className="mt-3 flex gap-2">
            {product.images.map((src, i) => (
              <button
                key={src}
                onClick={() => setImageIndex(i)}
                className={`h-16 w-16 overflow-hidden rounded border-2 ${i === imageIndex ? "border-stone-900" : "border-transparent"}`}
              >
                <img src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <Link to="/" className="text-sm text-stone-500 hover:text-stone-900">← Tienda</Link>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">{product.name}</h1>
        {variant && (
          <p className="mt-4 text-2xl">
            {formatMoney(variant.price_cents)}
            {variant.compare_at_cents && variant.compare_at_cents > variant.price_cents && (
              <span className="ml-3 text-lg text-stone-400 line-through">{formatMoney(variant.compare_at_cents)}</span>
            )}
          </p>
        )}
        <p className="mt-6 whitespace-pre-line text-stone-700">{product.description}</p>

        {variants.length > 1 && (
          <fieldset className="mt-8">
            <legend className="mb-2 text-sm font-medium">Tamaño</legend>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  disabled={v.stock === 0}
                  onClick={() => {
                    setVariantId(v.id);
                    setQuantity(1);
                    setAdded(false);
                  }}
                  className={`rounded border px-4 py-2 text-sm ${
                    v.id === variant?.id ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:border-stone-900"
                  } disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through`}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-8 flex items-center gap-3">
          <label className="sr-only" htmlFor="qty">Cantidad</label>
          <input
            id="qty"
            type="number"
            min={1}
            max={variant?.stock ?? 1}
            value={quantity}
            disabled={soldOut}
            onChange={(e) => setQuantity(Math.max(1, Math.min(Number(e.target.value) || 1, variant?.stock ?? 1)))}
            className="w-20 rounded border border-stone-300 px-3 py-3"
          />
          <button
            onClick={handleAdd}
            disabled={soldOut}
            className="flex-1 rounded bg-stone-900 px-6 py-3 font-medium text-white hover:bg-stone-700 disabled:bg-stone-300"
          >
            {soldOut ? "Agotado" : "Agregar al carrito"}
          </button>
        </div>
        {variant && variant.stock > 0 && variant.stock <= 5 && (
          <p className="mt-2 text-sm text-amber-700">¡Solo quedan {variant.stock}!</p>
        )}
        {added && (
          <p className="mt-4 text-sm text-green-700">
            Agregado. <Link to="/carrito" className="font-medium underline">Ver carrito</Link>
          </p>
        )}
      </div>
    </div>
  );
}
