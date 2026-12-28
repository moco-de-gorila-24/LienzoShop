import { formatDate, formatMoney, sizeLabel, statusLabel } from "../lib/format";
import type { Order } from "../lib/types";

export function OrderSummary({ order }: { order: Order }) {
  return (
    <article className="panel">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl">Pedido #{order.id.slice(0, 8).toUpperCase()}</h2>
        <span className="text-sm text-muted">
          {formatDate(order.created_at)} · <strong className="text-ink">{statusLabel[order.status]}</strong>
        </span>
      </header>
      <ul className="mt-4 divide-y divide-line text-sm">
        {order.order_items.map((item, i) => (
          <li key={i} className="flex justify-between gap-4 py-2">
            <span className="flex items-center gap-2">
              <span className="h-4 w-4 shrink-0 rounded-full ring-1 ring-ink/25" style={{ background: item.color_hex }} />
              <span>
                {item.quantity} × {item.product_name} “{item.design_name}”{" "}
                <span className="text-muted">({item.color_name} · {sizeLabel(item.size)})</span>
              </span>
            </span>
            <span>{formatMoney(item.unit_price_cents * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(order.subtotal_cents)}</dd></div>
        <div className="flex justify-between">
          <dt>Envío</dt><dd>{order.shipping_cents === 0 ? "Gratis" : formatMoney(order.shipping_cents)}</dd>
        </div>
        <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatMoney(order.total_cents)}</dd></div>
      </dl>
    </article>
  );
}
