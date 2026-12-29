import type { ReactNode } from "react";
import { formatDate, formatMoney, sizeLabel, statusLabel } from "../lib/format";
import type { Order, OrderItem, OrderStatus } from "../lib/types";

export const orderNumber = (order: Order) => `Pedido #${order.id.slice(0, 8).toUpperCase()}`;

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  processing: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  paid: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  fulfilled: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  cancelled: "bg-fondo text-ink",
  refunded: "bg-fondo text-ink",
};

const STATUS_HELP: Partial<Record<OrderStatus, string>> = {
  processing: "Tu pago aún no se confirma. Si elegiste OXXO, puede tardar en reflejarse después de que pagues en la tienda.",
  paid: "Recibimos tu pago y estamos preparando tu pedido.",
  fulfilled: "Tu pedido ya va en camino.",
  cancelled: "Este pedido se canceló.",
  refunded: "Te devolvimos el dinero de este pedido.",
};

function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap ${STATUS_STYLE[status]}`}>
      {statusLabel[status]}
    </span>
  );
}

/** The design on the color it was ordered in. */
function Thumbnail({ item }: { item: OrderItem }) {
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl p-1.5 ring-1 ring-line" style={{ background: item.color_hex }}>
      <img src={item.design_image_url} alt="" className="h-full w-full object-contain" />
    </span>
  );
}

function OrderDetails({ order, art }: { order: Order; art?: boolean }) {
  const shipping = order.shipping_address;
  const address = shipping?.address;
  return (
    <>
      <ul className="divide-y divide-line">
        {order.order_items.map((item, i) => (
          <li key={i} className="flex items-center gap-3 py-3">
            <Thumbnail item={item} />
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-semibold">{item.product_name} “{item.design_name}”</p>
              <p className="text-sm text-muted">
                {item.color_name} · {sizeLabel(item.size)} · {item.quantity} {item.quantity === 1 ? "pieza" : "piezas"}
              </p>
              {art && (
                <a href={item.design_image_url} target="_blank" rel="noreferrer" className="text-link text-sm">
                  Abrir arte<span className="sr-only"> de {item.design_name}</span>
                </a>
              )}
            </div>
            <span>{formatMoney(item.unit_price_cents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-between gap-x-10 gap-y-5 border-t border-line pt-4 text-sm">
        {address && (
          <div>
            <h3 className="font-semibold">Enviar a</h3>
            <address className="mt-1 text-muted not-italic">
              {shipping.name}<br />
              {[address.line1, address.line2].filter(Boolean).join(", ")}<br />
              {[address.postal_code, address.city, address.state].filter(Boolean).join(", ")}
            </address>
          </div>
        )}
        <dl className="ml-auto w-full space-y-1 sm:w-56">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(order.subtotal_cents)}</dd></div>
          <div className="flex justify-between">
            <dt>Envío</dt><dd>{order.shipping_cents === 0 ? "Gratis" : formatMoney(order.shipping_cents)}</dd>
          </div>
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatMoney(order.total_cents)}</dd></div>
        </dl>
      </div>
    </>
  );
}

/** The whole order, for the page after paying. */
export function OrderSummary({ order }: { order: Order }) {
  return (
    <article className="panel">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl">{orderNumber(order)}</h2>
          <p className="text-sm text-muted">{formatDate(order.created_at)}</p>
        </div>
        <StatusBadge status={order.status} />
      </header>
      <OrderDetails order={order} />
    </article>
  );
}

type OrderCardProps = {
  order: Order;
  open: boolean;
  /** For the admin panel: who bought it, and what to do with the order instead of the help for the customer. */
  who?: string;
  children?: ReactNode;
};

/** One row of a list of orders. It opens to show the details. */
export function OrderCard({ order, open, who, children }: OrderCardProps) {
  const pieces = order.order_items.reduce((n, i) => n + i.quantity, 0);
  return (
    <details open={open} className="group rounded-3xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-extrabold">{orderNumber(order)}</h3>
          {who && <p className="truncate">{who}</p>}
          <p className="text-sm text-muted">
            {formatDate(order.created_at)} · {pieces} {pieces === 1 ? "pieza" : "piezas"} · {formatMoney(order.total_cents)}
          </p>
        </div>
        <StatusBadge status={order.status} />
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="border-t border-line px-4 pt-3 pb-5 sm:px-6">
        {!children && (
          <>
            {STATUS_HELP[order.status] && <p className="text-muted">{STATUS_HELP[order.status]}</p>}
            {order.shipping_carrier && <p>Paquetería: {order.shipping_carrier}</p>}
            {order.tracking_number && <p className="break-all">Número de guía: {order.tracking_number}</p>}
          </>
        )}
        <OrderDetails order={order} art={!!children} />
        {children}
      </div>
    </details>
  );
}
