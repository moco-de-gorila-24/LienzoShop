import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ColorPicker } from "../components/ColorPicker";
import { DeleteButton, Field, Notice } from "../components/Form";
import { ProductMockup } from "../components/ProductMockup";
import { ErrorMessage, Loading } from "../components/Status";
import { useAuth } from "../context/AuthContext";
import { CUSTOM_ACCEPT, fetchMyDesigns, fileProblem, isSmall, removeMyDesign, sendDesign } from "../lib/customDesigns";
import { customPriceOf, formatMoney } from "../lib/format";
import type { CustomDesign } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useProducts } from "../lib/useProducts";

const STATUS: Record<CustomDesign["status"], { text: string; style: string }> = {
  pending: { text: "En revisión", style: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  approved: { text: "Aprobado", style: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200" },
  rejected: { text: "Necesita cambios", style: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-100" },
};

/** Customers upload their own artwork here, and see which ones they can already buy. */
export function MyDesigns() {
  const { user, loading } = useAuth();
  return (
    <>
      <h1 className="text-4xl leading-none sm:text-5xl bajo:text-4xl">Sube tu propio diseño</h1>
      <p className="mt-3 mb-8 max-w-2xl text-lg text-muted bajo:mb-5">
        Lo revisamos para asegurarnos de que se imprima bien y te avisamos por correo. Cuando esté aprobado, eliges el producto y pagas.
      </p>
      {loading ? <Loading /> : user ? <Designs /> : (
        <div className="panel max-w-xl">
          <p>Necesitas una cuenta para subir tu diseño y avisarte cuando esté aprobado.</p>
          <Link to="/entrar?volver=personalizar" className="btn mt-5">Entrar o crear cuenta</Link>
        </div>
      )}
    </>
  );
}

function Designs() {
  const [version, setVersion] = useState(0);
  const designs = useAsync(fetchMyDesigns, [version]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const remove = async (d: CustomDesign) => {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await removeMyDesign(d.id);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e as Error);
    }
    setBusy(false);
  };

  return (
    <>
      <UploadForm
        // Empty again after each upload.
        key={version}
        onSent={(name) => {
          setNotice(`Recibimos “${name}”. Te avisaremos por correo cuando lo revisemos.`);
          setVersion((v) => v + 1);
        }}
      />
      <section className="mt-12 bajo:mt-8">
        <h2 className="mb-4 text-3xl">Tus diseños</h2>
        <div className="mb-4 space-y-4 empty:hidden">
          {notice && <Notice>{notice}</Notice>}
          {error && <ErrorMessage error={error} />}
          {designs.error && <ErrorMessage error={designs.error} />}
        </div>
        {!designs.data && designs.loading && <Loading />}
        {designs.data?.length === 0 && <p className="panel text-center text-muted">Aquí aparecerán los diseños que subas.</p>}
        <ul className="space-y-3">
          {designs.data?.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-surface p-4 sm:px-6">
              <span className="h-20 w-20 shrink-0 rounded-2xl bg-white p-2 ring-1 ring-line">
                <img src={d.image_url} alt="" className="h-full w-full object-contain" />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <h3 className="font-semibold break-words">{d.name}</h3>
                <span className={`mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${STATUS[d.status].style}`}>{STATUS[d.status].text}</span>
                {d.reason && <p className="mt-2 break-words text-muted">{d.reason}</p>}
              </div>
              <div className="flex items-center gap-5 text-sm">
                <DeleteButton what={d.name} disabled={busy} onConfirm={() => remove(d)} />
                {d.status === "approved" && (
                  <Link to={`/personalizar/${d.id}`} className="btn text-base">Elegir producto<span className="sr-only"> para {d.name}</span></Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function UploadForm({ onSent }: { onSent: (name: string) => void }) {
  const products = useProducts();
  const available = products.data?.filter((o) => customPriceOf(o.product) !== null) ?? [];
  const [slug, setSlug] = useState<string>();
  const [colorId, setColorId] = useState<string>();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ url: string; width: number | null; height: number | null } | null>(null);
  const [name, setName] = useState("");
  const [rights, setRights] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () =>
      setPreview({ url, ...(file.type === "image/png" ? { width: image.naturalWidth, height: image.naturalHeight } : { width: null, height: null }) });
    image.onerror = () => {
      setFile(null);
      setError(new Error("No pudimos abrir ese archivo. Revisa que no esté dañado."));
    };
    image.src = url;
    return () => {
      image.onload = image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (products.loading && !products.data) return <Loading />;
  if (products.error) return <ErrorMessage error={products.error} />;
  const current = available.find((o) => o.product.slug === slug) ?? available[0];
  if (!current) return <p className="panel text-muted">Por ahora no estamos recibiendo diseños propios.</p>;
  const color = current.colors.find((c) => c.id === colorId) ?? current.colors[0];

  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    const problem = fileProblem(chosen);
    setError(problem ? new Error(problem) : null);
    if (problem) return;
    setFile(chosen);
    if (!name.trim()) setName(chosen.name.replace(/\.[^.]+$/, "").slice(0, 80));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError(new Error("Elige el archivo de tu diseño."));
    if (!name.trim()) return setError(new Error("Ponle un nombre a tu diseño."));
    setSending(true);
    setError(null);
    try {
      await sendDesign(name.trim(), file);
      onSent(name.trim());
    } catch (e) {
      setError(e as Error);
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid items-start gap-8 md:grid-cols-2">
      <div className="escenario rounded-3xl p-6 bajo:p-4">
        {preview
          ? <ProductMockup key={current.product.slug} product={current.product.slug} colorHex={color?.hex ?? "#f5f5f4"} imageUrl={preview.url} alt={`Vista previa de tu diseño: ${current.product.name.toLowerCase()}`} className="mx-auto w-full max-w-md bajo:max-w-[max(14rem,calc((100dvh-14rem)*0.91))]" />
          : <div className="mockup-size mx-auto grid w-full max-w-md place-items-center text-center text-muted bajo:max-w-[max(14rem,calc((100dvh-14rem)*0.91))]">Aquí verás cómo queda tu diseño</div>}
      </div>
      <div className="space-y-5 bajo:space-y-4">
        <label className="block">
          <span className="font-semibold">Tu archivo</span>
          <input
            type="file"
            accept={CUSTOM_ACCEPT}
            disabled={sending}
            onChange={(e) => choose(e.target.files?.[0])}
            className="mt-2 block w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-fondo file:px-4 file:font-semibold file:text-ink"
          />
          <span className="mt-2 block text-sm text-muted">PNG o SVG de hasta 20 MB. Mejor cuadrado, con fondo transparente.</span>
        </label>
        {preview && isSmall(preview) && (
          <p role="status" className="rounded-2xl bg-amber-100 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Tu imagen mide {preview.width} × {preview.height} píxeles y podría verse borrosa al imprimirla. Si tienes una de 1500 × 1500 o más, súbela mejor.
          </p>
        )}
        <div>
          <p className="mb-2 font-semibold">Pruébalo en</p>
          <div className="flex flex-wrap items-center gap-2">
            {available.map(({ product }) => (
              <button
                key={product.slug}
                type="button"
                aria-pressed={product === current.product}
                onClick={() => setSlug(product.slug)}
                className={`min-h-11 rounded-2xl border-2 px-4 font-semibold transition-colors ${
                  product === current.product ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
                }`}
              >
                {product.name} <span className="font-normal">{formatMoney(customPriceOf(product)!)}</span>
              </button>
            ))}
          </div>
          <div className="mt-3"><ColorPicker colors={current.colors} selectedId={color?.id} onSelect={setColorId} /></div>
          <p className="mt-2 text-sm text-muted">Es solo una prueba: el producto, el color y la talla los eliges al comprar.</p>
        </div>
        <div className="grid"><Field label="Nombre del diseño" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" required checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-rosa" />
          <span>El diseño es mío o tengo permiso para usarlo.</span>
        </label>
        {error && <ErrorMessage error={error} />}
        <button className="btn w-full" disabled={sending}>{sending ? "Subiendo…" : "Enviar a revisión"}</button>
      </div>
    </form>
  );
}
