import { useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router";
import { fetchDesigns } from "../lib/api";
import { designUrl, formatMoney, priceOf } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { useProducts } from "../lib/useProducts";
import { ColorPicker } from "../components/ColorPicker";
import { ProductMockup } from "../components/ProductMockup";
import { CatalogSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";

export function Home() {
  const [params, setParams] = useSearchParams();
  const designs = useAsync(fetchDesigns, []);
  const products = useProducts();
  const [colorId, setColorId] = useState<string | null>(null);
  const [designId, setDesignId] = useState<string | null>(null);

  const current = products.data?.find((o) => o.product.slug === params.get("producto")) ?? products.data?.[0];
  const product = current?.product;
  const colors = current?.colors ?? [];
  const color = colors.find((c) => c.id === colorId) ?? colors[0];
  // The catalog always shows the base color; only the large preview below follows the picker.
  const catalogHex = colors[0]?.hex ?? "#f5f5f4";
  const design = designs.data?.find((d) => d.id === designId) ?? designs.data?.[0];
  const error = designs.error ?? products.error;

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 bajo:mb-6">
        <div>
        <h1 className="text-4xl leading-none sm:text-5xl bajo:text-4xl">Elige tu diseño</h1>
        <p className={`mt-3 max-w-xl text-lg text-muted bajo:mt-2 ${product ? "" : "invisible"}`}>
          Lo imprimimos para ti en {product?.material ?? "algodón 100%"} y te lo enviamos a todo México.
        </p>
        </div>
        <Link to="/personalizar" className="btn">Sube tu propio diseño</Link>
      </div>

      {products.loading && !products.data && <div aria-hidden="true" className="hueso mb-8 h-12 w-56 rounded-2xl bajo:mb-6" />}
      {products.data && products.data.length > 1 && (
        <div className="mb-8 flex flex-wrap gap-2 bajo:mb-6" role="group" aria-label="Producto">
          {products.data.map(({ product: p }) => (
            <button
              key={p.slug}
              type="button"
              aria-pressed={p === product}
              onClick={() => setParams({ producto: p.slug }, { replace: true })}
              className={`min-h-12 rounded-2xl border-2 px-4 font-semibold transition-colors ${
                p === product ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
              }`}
            >
              {p.plural}
            </button>
          ))}
        </div>
      )}

      {(designs.loading || products.loading) && <CatalogSkeleton />}
      {error && <ErrorMessage error={error} />}
      {designs.data?.length === 0 && <p className="py-20 text-center text-muted">Pronto habrá diseños aquí.</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
        {product && designs.data?.map((d, i) => (
          <Link
            key={`${product.slug}-${d.id}`}
            to={designUrl(d.slug, product.slug)}
            className="aparece group block rounded-3xl"
            style={{ "--paso": i % 4 } as CSSProperties}
          >
            <div className="escenario rounded-3xl p-4 sm:p-5 bajo:p-4">
              <ProductMockup
                product={product.slug}
                colorHex={catalogHex}
                imageUrl={d.image_url}
                alt={`${product.name} ${d.name}`}
                className="w-full transition-transform duration-300 group-hover:-translate-y-1.5"
              />
            </div>
            <h3 className="mt-3 text-lg leading-snug font-semibold group-hover:text-acento">{d.name}</h3>
            <p className="text-muted">{formatMoney(priceOf(product, d))}</p>
          </Link>
        ))}
      </div>

      {/* Full-bleed band. cqw is the width of Layout, which, unlike vw, leaves out the scrollbar. */}
      {product && design && (
        <section className="mt-16 -mb-20 bajo:mt-10 bajo:-mb-16 mx-[calc(50%-50cqw)] escenario-ancho">
          <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-10 lg:px-8 md:grid-cols-2 md:py-14 bajo:py-6">
            <div>
              <h2 className="text-4xl leading-none sm:text-5xl">Tu {product.name.toLowerCase()}, tu diseño</h2>
              <p className="mt-5 max-w-md text-lg">
                Combina diseños y colores, y mira en grande cómo queda.
              </p>
  
              {designs.data && designs.data.length > 1 && (
                <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Probar un diseño">
                  {designs.data.slice(0, 5).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      title={d.name}
                      aria-label={d.name}
                      aria-pressed={d.id === design.id}
                      onClick={() => setDesignId(d.id)}
                      className={`h-16 w-16 rounded-2xl border-3 bg-white p-2 transition-colors ${
                        d.id === design.id ? "border-rosa" : "border-transparent hover:border-rosa/50"
                      }`}
                    >
                      <img src={d.image_url} alt="" className="h-full w-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
              {colors.length > 0 && (
                <div className="mt-4" role="group" aria-label={`Color de la ${product.name.toLowerCase()}`}>
                  <ColorPicker colors={colors} selectedId={color?.id} onSelect={setColorId} />
                </div>
              )}
              <Link to={designUrl(design.slug, product.slug, color?.id)} className="btn mt-7">
                Personalizar “{design.name}”
              </Link>
            </div>
            <ProductMockup
              key={product.slug}
              product={product.slug}
              colorHex={color?.hex ?? catalogHex}
              imageUrl={design.image_url}
              alt={`${product.name} ${design.name}${color ? ` color ${color.name}` : ""}`}
              className="mx-auto w-full max-w-[30rem] bajo:max-w-[min(30rem,calc((100dvh-8rem)*0.91))]"
            />
          </div>
        </section>
      )}
    </>
  );
}
