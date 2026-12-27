import { Link } from "react-router";
import { formatMoney } from "../lib/format";
import type { Product } from "../lib/types";

export function ProductCard({ product }: { product: Product }) {
  const prices = product.product_variants.map((v) => v.price_cents);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const soldOut = product.product_variants.every((v) => v.stock === 0);

  return (
    <Link to={`/producto/${product.slug}`} className="group block">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-stone-200">
        {product.images[0] && (
          <img
            src={product.images[0]}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        )}
        {soldOut && (
          <span className="absolute left-3 top-3 rounded bg-stone-900 px-2 py-1 text-xs font-medium text-white">Agotado</span>
        )}
      </div>
      <h3 className="mt-3 font-medium">{product.name}</h3>
      {minPrice !== null && (
        <p className="text-sm text-stone-600">
          {product.product_variants.length > 1 && "Desde "}
          {formatMoney(minPrice)}
        </p>
      )}
    </Link>
  );
}
