import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { INPUT, Notice } from "../../components/Form";
import { ProductMockup } from "../../components/ProductMockup";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchDesignsToReview, isSmall, reviewDesign, type ReviewView } from "../../lib/customDesigns";
import { formatDate } from "../../lib/format";
import type { AdminCustomDesign } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

const VIEWS: { id: ReviewView; text: string; empty: string }[] = [
  { id: "pending", text: "Por aprobar", empty: "No hay diseños por aprobar." },
  { id: "approved", text: "Aprobados", empty: "Aún no has aprobado diseños." },
  { id: "rejected", text: "Rechazados", empty: "No has rechazado diseños." },
];

export function AdminCustomDesigns() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.id === params.get("ver")) ?? VIEWS[0];
  return (
    <section>
      <h2 className="sr-only">Diseños de clientes</h2>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Qué diseños ver">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === view.id}
            onClick={() => setParams({ ver: v.id })}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
              v.id === view.id ? "border-ink bg-ink text-on-ink" : "border-line hover:border-ink"
            }`}
          >
            {v.text}
          </button>
        ))}
      </div>
      <List key={view.id} view={view} />
    </section>
  );
}

function List({ view }: { view: (typeof VIEWS)[number] }) {
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const designs = useAsync(() => fetchDesignsToReview(view.id), [version]);

  if (designs.error) return <ErrorMessage error={designs.error} />;
  if (!designs.data) return <Loading />;
  return (
    <>
      {notice && <div className="mb-4"><Notice>{notice}</Notice></div>}
      {designs.data.length === 0 && <p className="text-muted">{view.empty}</p>}
      <ul className="space-y-4">
        {designs.data.map((d) => (
          <Review
            key={d.id}
            design={d}
            onDone={(message) => {
              setNotice(message);
              setVersion((v) => v + 1);
            }}
          />
        ))}
      </ul>
    </>
  );
}

function Review({ design: d, onDone }: { design: AdminCustomDesign; onDone: (message: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const answer = async (why: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const emailed = await reviewDesign(d.id, why);
      onDone(
        `“${d.name}” quedó ${why === null ? "aprobado" : "rechazado"}. ` +
          (emailed ? "Le avisamos al cliente por correo." : "El correo no salió: el cliente lo verá en la tienda, o escríbele tú."),
      );
    } catch (e) {
      setError(e as Error);
      setBusy(false);
    }
  };
  const reject = (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim()) void answer(reason.trim());
  };

  return (
    <li className="panel grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-3 gap-2">
        {/* On light and dark, to see whether the artwork gets lost. */}
        {[["camiseta", "#f5f5f4", "blanca"], ["camiseta", "#1c1917", "negra"], ["taza", "#f5f5f4", "blanca"]].map(([product, hex, tone]) => (
          <div key={product + hex} className="escenario self-start rounded-2xl p-2">
            <ProductMockup product={product} colorHex={hex} imageUrl={d.image_url} alt={`${d.name} en ${product} ${tone}`} className="w-full" />
          </div>
        ))}
      </div>
      <div className="min-w-0">
        <h3 className="text-xl font-semibold break-words">{d.name}</h3>
        <p className="mt-1 break-all"><a className="text-link" href={`mailto:${d.email}`}>{d.email}</a></p>
        <p className="mt-1 text-sm text-muted">
          {formatDate(d.created_at)} · {d.width === null ? "SVG, se imprime bien a cualquier tamaño" : `PNG de ${d.width} × ${d.height} píxeles`}
        </p>
        {isSmall(d) && <p className="mt-2 rounded-2xl bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Resolución baja: podría verse borroso impreso.</p>}
        {d.reason && <p className="mt-2 break-words">Motivo: {d.reason}</p>}
        <p className="mt-3"><a className="text-link" href={`${d.image_url}?descargar`}>Descargar original<span className="sr-only"> de {d.name}</span></a></p>

        {rejecting ? (
          <form onSubmit={reject} className="mt-4">
            <label className="block">
              <span className="font-semibold">¿Qué debe cambiar?</span>
              <textarea required autoFocus rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`mt-2 py-3 ${INPUT}`} />
            </label>
            <p className="mt-1 text-sm text-muted">El cliente recibirá este texto por correo.</p>
            <div className="mt-3 flex items-center gap-5">
              <button className="btn" disabled={busy}>{busy ? "Enviando…" : "Rechazar y avisar"}</button>
              <button type="button" className="text-link min-h-11" disabled={busy} onClick={() => setRejecting(false)}>Cancelar</button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-5">
            {d.status !== "approved" && <button type="button" className="btn" disabled={busy} onClick={() => answer(null)}>{busy ? "Guardando…" : "Aprobar"}</button>}
            {d.status !== "rejected" && <button type="button" className="text-link min-h-11" disabled={busy} onClick={() => setRejecting(true)}>{d.status === "approved" ? "Quitar aprobación" : "Rechazar"}</button>}
          </div>
        )}
        {error && <div className="mt-3"><ErrorMessage error={error} /></div>}
      </div>
    </li>
  );
}
