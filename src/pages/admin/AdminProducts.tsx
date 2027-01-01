import { useState, type FormEvent, type ReactNode } from "react";
import { Field, Switch } from "../../components/Form";
import { ErrorMessage, Loading } from "../../components/Status";
import {
  addColor, addSize, fetchCatalog, parsePesos, parsePrice, pesos, saveColor, saveProduct, saveSize, type CatalogProduct,
} from "../../lib/admin";
import { customPriceOf, formatMoney, sizeLabel } from "../../lib/format";
import type { AdminColor, AdminSize } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

type Run = (action: () => Promise<void>) => Promise<boolean>;

export function AdminProducts() {
  const [version, setVersion] = useState(0);
  const catalog = useAsync(fetchCatalog, [version]);

  if (catalog.error) return <ErrorMessage error={catalog.error} />;
  if (!catalog.data) return <Loading />;
  const visible = catalog.data.filter((c) => c.product.is_active).length;

  return (
    <section>
      <h2 className="sr-only">Productos</h2>
      <p className="mb-4 text-muted">Si se te acaba un color o una talla, apágalo aquí y deja de venderse.</p>
      <div className="space-y-5">
        {catalog.data.map((c) => (
          <ProductPanel key={c.product.slug} {...c} isOnlyVisible={c.product.is_active && visible === 1} onChange={() => setVersion((v) => v + 1)} />
        ))}
      </div>
    </section>
  );
}

function ProductPanel({ product, colors, sizes, isOnlyVisible, onChange }: CatalogProduct & { isOnlyVisible: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  /** Which form is open: "price", "custom-price", "new-color", "new-size", a color's id or a size's code. */
  const [open, setOpen] = useState<string | null>(null);

  const run: Run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setOpen(null);
      onChange();
      return true;
    } catch (e) {
      setError(e as Error);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const show = (form: string | null) => {
    setError(null);
    setOpen(form);
  };

  /** Without colors or sizes a product can't be bought, so the last one stays on. */
  const toggle = (item: { is_active: boolean }, all: { is_active: boolean }[], save: () => Promise<void>) =>
    run(async () => {
      if (item.is_active && all.filter((x) => x.is_active).length === 1) {
        throw new Error(`Deja al menos uno encendido. Si no quieres vender ${product.plural.toLowerCase()}, apaga el producto.`);
      }
      await save();
    });
  const nextPosition = (all: { position: number }[]) => Math.max(0, ...all.map((x) => x.position)) + 1;
  const forms = { busy, onCancel: () => show(null) };

  return (
    <article className="panel">
      <header className="flex items-center justify-between gap-4">
        <h3 className="font-display text-2xl font-extrabold">{product.plural}</h3>
        <Switch
          on={product.is_active}
          disabled={busy}
          label={`Vender ${product.plural.toLowerCase()}`}
          onChange={() =>
            run(async () => {
              if (isOnlyVisible) throw new Error("Es el único producto encendido: la tienda se quedaría vacía.");
              await saveProduct(product.slug, { is_active: !product.is_active });
            })}
        />
      </header>
      {error && <div className="mt-4"><ErrorMessage error={error} /></div>}

      <div className="mt-2">
        {open === "price" ? (
          <PriceForm {...forms} price={product.price_cents} help="Déjalo vacío para usar el precio de cada diseño." onSave={(text) => run(async () => saveProduct(product.slug, { price_cents: text.trim() ? parsePrice(text) : null }))} />
        ) : (
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {product.price_cents === null ? "Cuesta lo que diga cada diseño" : `Cuesta ${formatMoney(product.price_cents)} con cualquier diseño`}
            <button type="button" className="text-link" onClick={() => show("price")}>
              Cambiar precio<span className="sr-only"> de {product.plural.toLowerCase()}</span>
            </button>
          </p>
        )}
        {open === "custom-price" ? (
          <PriceForm
            {...forms}
            price={product.custom_price_cents}
            help={product.price_cents === null ? "Déjalo vacío si no quieres que suban sus propios diseños." : "Déjalo vacío para cobrar lo mismo que con cualquier diseño."}
            onSave={(text) => run(async () => saveProduct(product.slug, { custom_price_cents: text.trim() ? parsePrice(text) : null }))}
          />
        ) : (
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {customPriceOf(product) === null ? "No acepta diseños de clientes" : `${formatMoney(customPriceOf(product)!)} con un diseño del cliente`}
            <button type="button" className="text-link" onClick={() => show("custom-price")}>
              Cambiar<span className="sr-only"> el precio de {product.plural.toLowerCase()} con un diseño del cliente</span>
            </button>
          </p>
        )}
      </div>

      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
        <Group title="Colores" add="Agregar color" adding={open === "new-color"} onAdd={() => show("new-color")}>
          {colors.map((c) =>
            open === c.id ? (
              <li key={c.id} className="py-3">
                <ColorForm {...forms} color={c} onSave={(values) => run(() => saveColor(c.id, values))} />
              </li>
            ) : (
              <Row
                key={c.id}
                name={c.name}
                swatch={c.hex}
                on={c.is_active}
                busy={busy}
                onEdit={() => show(c.id)}
                onToggle={() => toggle(c, colors, () => saveColor(c.id, { is_active: !c.is_active }))}
              />
            )
          )}
          {open === "new-color" && (
            <li className="py-3">
              <ColorForm {...forms} onSave={(values) => run(() => addColor({ ...values, product: product.slug, position: nextPosition(colors) }))} />
            </li>
          )}
        </Group>
        <Group title="Tallas" add="Agregar talla" adding={open === "new-size"} onAdd={() => show("new-size")}>
          {sizes.map((s) =>
            open === s.code ? (
              <li key={s.code} className="py-3">
                <SizeForm {...forms} size={s} onSave={({ extra_cents }) => run(() => saveSize(s, { extra_cents }))} onError={setError} />
              </li>
            ) : (
              <Row
                key={s.code}
                name={sizeLabel(s.code)}
                detail={s.extra_cents ? `+${formatMoney(s.extra_cents)}` : undefined}
                on={s.is_active}
                busy={busy}
                onEdit={() => show(s.code)}
                onToggle={() => toggle(s, sizes, () => saveSize(s, { is_active: !s.is_active }))}
              />
            )
          )}
          {open === "new-size" && (
            <li className="py-3">
              <SizeForm {...forms} onSave={(values) => run(() => addSize({ ...values, product: product.slug, position: nextPosition(sizes) }))} onError={setError} />
            </li>
          )}
        </Group>
      </div>
    </article>
  );
}

function Group({ title, add, adding, onAdd, children }: { title: string; add: string; adding: boolean; onAdd: () => void; children: ReactNode }) {
  return (
    <div>
      <h4 className="font-semibold">{title}</h4>
      <ul className="mt-1 divide-y divide-line">{children}</ul>
      {!adding && <button type="button" className="text-link mt-3 min-h-11" onClick={onAdd}>{add}</button>}
    </div>
  );
}

type RowProps = { name: string; detail?: string; swatch?: string; on: boolean; busy: boolean; onEdit: () => void; onToggle: () => void };

function Row({ name, detail, swatch, on, busy, onEdit, onToggle }: RowProps) {
  return (
    <li className="flex min-h-13 items-center gap-3 py-1">
      {swatch && <span className="h-7 w-7 shrink-0 rounded-full ring-1 ring-line" style={{ background: swatch }} />}
      <span className={`min-w-0 flex-1 ${on ? "" : "text-muted"}`}>
        {name} {detail && <span className="text-sm text-muted">{detail}</span>}
      </span>
      <button type="button" className="text-link text-sm" onClick={onEdit}>
        Editar<span className="sr-only"> {name}</span>
      </button>
      <Switch on={on} disabled={busy} label={`Vender ${name}`} onChange={onToggle} />
    </li>
  );
}

function FormButtons({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-5">
      <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      <button type="button" className="text-link min-h-11" onClick={onCancel}>Cancelar</button>
    </div>
  );
}

type FormProps = { busy: boolean; onCancel: () => void };

function PriceForm({ price, help, onSave, ...buttons }: FormProps & { price: number | null; help: string; onSave: (text: string) => void }) {
  const [text, setText] = useState(price === null ? "" : pesos(price));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(text);
  };
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-3">
      <Field label="Precio en pesos" inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-sm text-muted">{help}</p>
      <FormButtons {...buttons} />
    </form>
  );
}

function ColorForm({ color, onSave, ...buttons }: FormProps & { color?: AdminColor; onSave: (values: { name: string; hex: string }) => void }) {
  const [name, setName] = useState(color?.name ?? "");
  const [hex, setHex] = useState(color?.hex ?? "#d3105f");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave({ name: name.trim(), hex });
  };
  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
        <Field label="Nombre del color" required maxLength={40} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <label className="block">
          <span className="font-semibold">Tono</span>
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="mt-2 h-12 w-full cursor-pointer rounded-2xl border-2 border-line bg-surface p-1 bajo:mt-1" />
        </label>
      </div>
      <FormButtons {...buttons} />
    </form>
  );
}

type SizeFormProps = FormProps & {
  size?: AdminSize;
  onSave: (values: { code: string; extra_cents: number }) => void;
  onError: (error: Error) => void;
};

function SizeForm({ size, onSave, onError, ...buttons }: SizeFormProps) {
  const [code, setCode] = useState(size?.code ?? "");
  const [extra, setExtra] = useState(size ? pesos(size.extra_cents) : "0");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const extra_cents = parsePesos(extra);
    if (extra_cents === null) return onError(new Error("Escribe el costo extra en pesos, o 0 si no tiene."));
    // The checkout accepts the same characters.
    if (!/^[A-Z0-9][A-Z0-9 ]{0,9}$/i.test(code.trim())) return onError(new Error("La talla lleva hasta 10 letras o números, por ejemplo “XG” o “15 oz”."));
    onSave({ code: code.trim(), extra_cents });
  };
  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        {size
          ? <p className="self-end pb-3 font-semibold">{sizeLabel(size.code)}</p>
          : <Field label="Talla" required maxLength={10} autoFocus value={code} onChange={(e) => setCode(e.target.value)} />}
        <Field label="Costo extra" required inputMode="decimal" autoFocus={!!size} value={extra} onChange={(e) => setExtra(e.target.value)} />
      </div>
      <FormButtons {...buttons} />
    </form>
  );
}
