import { useEffect, useState, type FormEvent } from "react";
import { Field, INPUT, Switch } from "../../components/Form";
import { ProductMockup } from "../../components/ProductMockup";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchAllDesigns, IMAGE_ACCEPT, imageProblem, parsePrice, pesos, saveDesign, showDesign } from "../../lib/admin";
import { formatMoney } from "../../lib/format";
import type { AdminDesign } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

export function AdminDesigns() {
  const [version, setVersion] = useState(0);
  const designs = useAsync(fetchAllDesigns, [version]);
  const [editing, setEditing] = useState<AdminDesign | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const reload = () => setVersion((v) => v + 1);

  if (designs.error) return <ErrorMessage error={designs.error} />;
  if (!designs.data) return <Loading />;

  if (editing) {
    return (
      <DesignForm
        design={editing === "new" ? null : editing}
        nextPosition={Math.max(0, ...designs.data.map((d) => d.position)) + 1}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          reload();
        }}
      />
    );
  }

  const toggle = async (d: AdminDesign) => {
    setBusy(true);
    setError(null);
    try {
      await showDesign(d.id, !d.is_active);
      reload();
    } catch (e) {
      setError(e as Error);
    }
    setBusy(false);
  };

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">Diseños</h2>
        <button type="button" className="btn" onClick={() => setEditing("new")}>Agregar diseño</button>
      </div>
      {error && <div className="mb-4"><ErrorMessage error={error} /></div>}
      <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-4 sm:px-6">
        {designs.data.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className={`h-14 w-14 shrink-0 rounded-xl bg-white p-1.5 ring-1 ring-line ${d.is_active ? "" : "opacity-40"}`}>
              <img src={d.image_url} alt="" className="h-full w-full object-contain" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{d.name}</h3>
              <p className="text-sm text-muted">{formatMoney(d.price_cents)}</p>
            </div>
            <button type="button" className="text-link" onClick={() => setEditing(d)}>
              Editar<span className="sr-only"> {d.name}</span>
            </button>
            <Switch on={d.is_active} disabled={busy} label={`Mostrar ${d.name} en la tienda`} onChange={() => toggle(d)} />
          </li>
        ))}
      </ul>
      {designs.data.length === 0 && <p className="panel text-center text-muted">Aún no hay diseños.</p>}
    </section>
  );
}

type DesignFormProps = { design: AdminDesign | null; nextPosition: number; onCancel: () => void; onSaved: () => void };

function DesignForm({ design, nextPosition, onCancel, onSaved }: DesignFormProps) {
  const [name, setName] = useState(design?.name ?? "");
  const [description, setDescription] = useState(design?.description ?? "");
  const [price, setPrice] = useState(design ? pesos(design.price_cents) : "");
  const [position, setPosition] = useState(String(design?.position ?? nextPosition));
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState(design?.image_url ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!image) return setPreview(design?.image_url ?? "");
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image, design]);

  const choose = (file: File | undefined) => {
    if (!file) return;
    const problem = imageProblem(file);
    setError(problem ? new Error(problem) : null);
    if (!problem) setImage(file);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveDesign(
        design,
        { name: name.trim(), description: description.trim(), price_cents: parsePrice(price), position: Number(position) },
        image,
      );
      onSaved();
    } catch (e) {
      setError(e as Error);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="panel grid gap-6 md:grid-cols-[14rem_minmax(0,1fr)] bajo:py-5">
      <div>
        <div className="escenario mx-auto max-w-56 rounded-3xl p-4">
          {preview
            ? <ProductMockup product="camiseta" colorHex="#f5f5f4" imageUrl={preview} alt="Vista previa en una camiseta" className="w-full" />
            : <div className="mockup-size grid place-items-center text-center text-sm text-muted">Aquí verás el arte en una camiseta</div>}
        </div>
        <label className="mt-4 block">
          <span className="font-semibold">{design ? "Cambiar el arte" : "Archivo del arte"}</span>
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(e) => choose(e.target.files?.[0])}
            className="mt-2 block w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-fondo file:px-4 file:font-semibold file:text-ink"
          />
        </label>
        <p className="mt-2 text-sm text-muted">Cuadrado y con fondo transparente: PNG, WebP o SVG de hasta 20 MB.</p>
      </div>
      <div className="grid content-start gap-4 sm:grid-cols-2 bajo:gap-3">
        <h2 className="text-2xl sm:col-span-2">{design ? "Editar diseño" : "Nuevo diseño"}</h2>
        <Field label="Nombre" wide required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Precio en pesos" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        <Field label="Lugar en la tienda" required type="number" min={0} max={9999} step={1} value={position} onChange={(e) => setPosition(e.target.value)} />
        <label className="block sm:col-span-2">
          <span className="font-semibold">Descripción</span><span className="text-sm text-muted"> (opcional)</span>
          <textarea rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={`mt-2 py-3 bajo:mt-1 ${INPUT}`} />
        </label>
        {error && <div className="sm:col-span-2"><ErrorMessage error={error} /></div>}
        <div className="flex items-center gap-5 sm:col-span-2">
          <button className="btn" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="text-link min-h-11" onClick={onCancel}>Cancelar</button>
        </div>
      </div>
    </form>
  );
}
