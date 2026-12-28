import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { fetchDesigns, fetchShirtOptions } from "../lib/api";
import { formatMoney } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { ColorPicker } from "../components/ColorPicker";
import { TeeMockup } from "../components/TeeMockup";
import { CatalogSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";

export function Home() {
  const designs = useAsync(fetchDesigns, []);
  const options = useAsync(fetchShirtOptions, []);
  const [colorId, setColorId] = useState<string | null>(null);
  const [designId, setDesignId] = useState<string | null>(null);

  const colors = options.data?.colors ?? [];
  const color = colors.find((c) => c.id === colorId) ?? colors[0];
  // The catalog always shows the base color; only the large preview below follows the picker.
  const catalogHex = colors[0]?.hex ?? "#f5f5f4";
  const design = designs.data?.find((d) => d.id === designId) ?? designs.data?.[0];

  return (
    <>
      <h1 className="text-4xl leading-none sm:text-5xl bajo:text-4xl">Elige tu diseño</h1>
      <p className="mt-3 mb-8 max-w-xl bajo:mt-2 bajo:mb-5 text-lg text-muted">
        Lo imprimimos para ti en algodón 100% y te lo enviamos a todo México.
      </p>
      {designs.loading && <CatalogSkeleton />}
      {designs.error && <ErrorMessage error={designs.error} />}
      {designs.data?.length === 0 && <p className="py-20 text-center text-muted">Pronto habrá diseños aquí.</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
        {designs.data?.map((d, i) => (
          <Link
            key={d.id}
            to={`/diseno/${d.slug}`}
            className="aparece group block rounded-3xl"
            style={{ "--paso": i % 4 } as CSSProperties}
          >
            <div className="escenario rounded-3xl p-4 sm:p-5 bajo:p-4">
              <TeeMockup
                colorHex={catalogHex}
                imageUrl={d.image_url}
                alt={`Camiseta ${d.name}`}
                className="w-full transition-transform duration-300 group-hover:-translate-y-1.5"
              />
            </div>
            <h3 className="mt-3 text-lg leading-snug font-semibold group-hover:text-acento">{d.name}</h3>
            <p className="text-muted">{formatMoney(d.price_cents)}</p>
          </Link>
        ))}
      </div>

      {/* Full-bleed band. cqw is the width of Layout, which, unlike vw, leaves out the scrollbar. */}
      {design && (
        <section className="mt-16 -mb-20 bajo:mt-10 bajo:-mb-16 mx-[calc(50%-50cqw)] escenario-ancho">
          <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-10 md:grid-cols-2 md:py-14 bajo:py-6">
            <div>
              <h2 className="text-4xl leading-none sm:text-5xl">Tu camiseta, tu diseño</h2>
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
                <div className="mt-4" role="group" aria-label="Color de la camiseta">
                  <ColorPicker colors={colors} selectedId={color?.id} onSelect={setColorId} />
                </div>
              )}
              <Link to={`/diseno/${design.slug}${color ? `?color=${color.id}` : ""}`} className="btn mt-7">
                Personalizar “{design.name}”
              </Link>
            </div>
            <TeeMockup
              colorHex={color?.hex ?? catalogHex}
              imageUrl={design.image_url}
              alt={`Camiseta ${design.name}${color ? ` color ${color.name}` : ""}`}
              className="mx-auto w-full max-w-[30rem] bajo:max-w-[min(30rem,calc((100dvh-8rem)*0.91))]"
            />
          </div>
        </section>
      )}
    </>
  );
}
