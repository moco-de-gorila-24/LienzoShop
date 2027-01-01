import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { DesignOptions } from "../components/DesignOptions";
import { DesignSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";
import { useAuth } from "../context/AuthContext";
import { fetchMyDesigns } from "../lib/customDesigns";
import { customPriceOf } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useProducts } from "../lib/useProducts";

/** One of the customer's approved designs: choose the product and its options. */
export function CustomDesignPage() {
  const { user, loading } = useAuth();
  if (loading) return <DesignSkeleton />;
  if (!user) return <Navigate to="/entrar?volver=personalizar" replace />;
  return <Customize />;
}

function Customize() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const designs = useAsync(fetchMyDesigns, []);
  const products = useProducts();

  if (designs.loading || products.loading) return <DesignSkeleton />;
  const error = designs.error ?? products.error;
  if (error) return <ErrorMessage error={error} />;
  const design = designs.data!.find((d) => d.id === id && d.status === "approved");
  const available = products.data!.filter((o) => customPriceOf(o.product) !== null);
  const current = available.find((o) => o.product.slug === params.get("producto")) ?? available[0];
  if (!design || !current) return <Navigate to="/personalizar" replace />;

  return (
    <DesignOptions
      // The colors and sizes are others for each product.
      key={current.product.slug}
      design={{ ...design, slug: design.id }}
      custom
      options={current}
      basePrice={customPriceOf(current.product)!}
      initialColor={params.get("color")}
      back={<Link to="/personalizar" className="text-link text-sm">← Tus diseños</Link>}
    >
      {available.length > 1 && (
        <fieldset className="mt-8 bajo:mt-5">
          <legend className="mb-3 font-semibold">Producto</legend>
          <div className="flex flex-wrap gap-2">
            {available.map(({ product }) => (
              <button
                key={product.slug}
                type="button"
                aria-pressed={product === current.product}
                onClick={() => setParams({ producto: product.slug }, { replace: true, preventScrollReset: true })}
                className={`min-h-12 rounded-2xl border-2 px-4 font-semibold transition-colors ${
                  product === current.product ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
                }`}
              >
                {product.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </DesignOptions>
  );
}
