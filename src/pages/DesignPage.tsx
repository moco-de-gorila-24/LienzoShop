import { Link, useParams, useSearchParams } from "react-router";
import { DesignOptions } from "../components/DesignOptions";
import { DesignSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";
import { fetchDesign } from "../lib/api";
import { priceOf } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useProducts } from "../lib/useProducts";

export function DesignPage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const design = useAsync(() => fetchDesign(slug), [slug]);
  const options = useProducts();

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

  const { product } = current;
  return (
    <DesignOptions
      design={d}
      options={current}
      basePrice={priceOf(product, d)}
      initialColor={params.get("color")}
      back={<Link to={`/?producto=${product.slug}`} className="text-link text-sm">← {product.plural}</Link>}
    />
  );
}
