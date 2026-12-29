import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { Field, Notice } from "../../components/Form";
import { OrderCard, orderNumber } from "../../components/OrderSummary";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchOrders, retryShippedEmail, saveTracking, shipOrder, type OrderView } from "../../lib/admin";
import { formatDate } from "../../lib/format";
import type { AdminOrder } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";

const VIEWS: { id: OrderView; text: string; empty: string }[] = [
  { id: "por-enviar", text: "Por enviar", empty: "No hay pedidos por enviar." },
  { id: "enviados", text: "Enviados", empty: "Aún no has enviado pedidos." },
  { id: "en-proceso", text: "Pago en proceso", empty: "No hay pagos por confirmarse." },
  { id: "cancelados", text: "Cancelados", empty: "No hay pedidos cancelados ni reembolsados." },
];
const PAGE = 30;

export function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.id === params.get("ver")) ?? VIEWS[0];

  return (
    <section>
      <h2 className="sr-only">Pedidos</h2>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Qué pedidos ver">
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
      <OrderList key={view.id} view={view} />
    </section>
  );
}

function OrderList({ view }: { view: (typeof VIEWS)[number] }) {
  const [limit, setLimit] = useState(PAGE);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const result = useAsync(() => fetchOrders(view.id, limit), [limit, version]);

  const done = (message: string) => {
    setNotice(message);
    setVersion((v) => v + 1);
  };

  if (result.error) return <ErrorMessage error={result.error} />;
  if (!result.data) return <Loading />;
  const { orders, total } = result.data;

  return (
    <>
      {notice && <div className="mb-4"><Notice>{notice}</Notice></div>}
      <p className="mb-3 text-muted">{total === 0 ? view.empty : `${total} ${total === 1 ? "pedido" : "pedidos"}`}</p>
      <div className="space-y-3">
        {orders.map((o, i) => (
          <OrderCard key={o.id} order={o} open={i === 0} who={o.shipping_address?.name ?? o.email ?? undefined}>
            <OrderActions order={o} onDone={done} />
          </OrderCard>
        ))}
      </div>
      {orders.length < total && (
        <button type="button" className="btn mt-5" disabled={result.loading} onClick={() => setLimit(limit + PAGE)}>
          {result.loading ? "Cargando…" : "Ver más"}
        </button>
      )}
    </>
  );
}

function OrderActions({ order, onDone }: { order: AdminOrder; onDone: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const phone = order.shipping_address?.phone;
  const tracking = [order.shipping_carrier, order.tracking_number && `guía ${order.tracking_number}`].filter(Boolean).join(", ");

  const run = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setEditing(false);
      onDone(message);
    } catch (e) {
      setError(e as Error);
    }
    setBusy(false);
  };

  return (
    <div className="mt-4 space-y-4 border-t border-line pt-4">
      <p className="flex flex-wrap gap-x-5 gap-y-1 break-all">
        {order.email && <a className="text-link" href={`mailto:${order.email}`}>{order.email}</a>}
        {phone && <a className="text-link" href={`tel:${phone}`}>{phone}</a>}
      </p>
      {order.status === "processing" && (
        <p className="text-muted">El dinero aún no se confirma. No lo prepares todavía: pasará solo a “Por enviar”.</p>
      )}
      {order.status === "paid" && (
        <TrackingForm
          order={order}
          busy={busy}
          submit="Marcar como enviado"
          help="El cliente recibirá un correo con estos datos."
          onSave={(t) => run(() => shipOrder(order.id, t), `El ${orderNumber(order).toLowerCase()} ya está marcado como enviado.`)}
        />
      )}
      {order.status === "fulfilled" && !editing && (
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <p>{tracking || "Sin número de guía"}</p>
          <button type="button" className="text-link" onClick={() => setEditing(true)}>Cambiar guía</button>
          {order.shipped_email_at ? (
            <p className="text-sm text-muted">Correo enviado el {formatDate(order.shipped_email_at)}</p>
          ) : (
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => run(() => retryShippedEmail(order.id), "Le enviamos el correo al cliente.")}
            >
              {busy ? "Enviando…" : "El correo no ha salido: enviarlo"}
            </button>
          )}
        </div>
      )}
      {order.status === "fulfilled" && editing && (
        <TrackingForm
          order={order}
          busy={busy}
          submit="Guardar guía"
          help="El cliente la verá en su cuenta. No se envía otro correo."
          onSave={(t) => run(() => saveTracking(order.id, t), "Se guardó la guía.")}
          onCancel={() => setEditing(false)}
        />
      )}
      {error && <ErrorMessage error={error} />}
    </div>
  );
}

type TrackingFormProps = {
  order: AdminOrder;
  busy: boolean;
  submit: string;
  help: string;
  onSave: (tracking: { shipping_carrier: string | null; tracking_number: string | null }) => void;
  onCancel?: () => void;
};

function TrackingForm({ order, busy, submit, help, onSave, onCancel }: TrackingFormProps) {
  const [carrier, setCarrier] = useState(order.shipping_carrier ?? "");
  const [number, setNumber] = useState(order.tracking_number ?? "");
  const list = `paqueterias-${order.id}`;

  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave({ shipping_carrier: carrier.trim() || null, tracking_number: number.trim() || null });
  };

  return (
    <form onSubmit={save} className="grid gap-4 rounded-2xl bg-fondo/50 p-4 sm:grid-cols-2">
      <Field label="Paquetería" maxLength={60} list={list} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
      <datalist id={list}>
        {["Estafeta", "DHL", "FedEx", "Paquetexpress", "Redpack", "Correos de México"].map((c) => <option key={c} value={c} />)}
      </datalist>
      <Field label="Número de guía" maxLength={60} autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-2">
        <button className="btn" disabled={busy}>{busy ? "Guardando…" : submit}</button>
        {onCancel && <button type="button" className="text-link min-h-11" onClick={onCancel}>Cancelar</button>}
        <p className="text-sm text-muted">{help}</p>
      </div>
    </form>
  );
}
