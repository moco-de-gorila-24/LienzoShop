import { Link } from "react-router";
import { fetchDesigns, fetchShirtOptions } from "../lib/api";
import { formatMoney } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { TeeMockup } from "../components/TeeMockup";
import { ErrorMessage, Loading } from "../components/Status";

export function Home() {
  const designs = useAsync(fetchDesigns, []);
  const options = useAsync(fetchShirtOptions, []);
  const previewColor = options.data?.colors[0]?.hex ?? "#f5f5f4";

  return (
    <>
      <section className="mb-12">
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Tu camiseta, tu diseño</h1>
        <p className="mt-3 max-w-xl text-stone-600">
          Elige un diseño, el color y la talla. La imprimimos para ti en algodón 100% y te la enviamos a todo México.
        </p>
        {options.data && (
          <div className="mt-5 flex gap-2" aria-label="Colores disponibles">
            {options.data.colors.map((c) => (
              <span key={c.id} title={c.name} className="h-6 w-6 rounded-full ring-1 ring-stone-300" style={{ background: c.hex }} />
            ))}
          </div>
        )}
      </section>

      <h2 className="mb-6 text-lg font-semibold">Elige un diseño</h2>
      {designs.loading && <Loading />}
      {designs.error && <ErrorMessage error={designs.error} />}
      {designs.data?.length === 0 && <p className="py-20 text-center text-stone-500">Pronto habrá diseños aquí.</p>}
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {designs.data?.map((d) => (
          <Link key={d.id} to={`/diseno/${d.slug}`} className="group block">
            <div className="rounded-lg bg-stone-100 p-4 transition group-hover:bg-stone-200">
              <TeeMockup colorHex={previewColor} imageUrl={d.image_url} alt={`Camiseta ${d.name}`} className="w-full" />
            </div>
            <h3 className="mt-3 font-medium">{d.name}</h3>
            <p className="text-sm text-stone-600">{formatMoney(d.price_cents)}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
