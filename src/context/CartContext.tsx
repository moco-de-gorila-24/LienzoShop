import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CartItem } from "../lib/types";

const STORAGE_KEY = "lienzoshop.cart.v2";
const MAX_QTY = 20;

type NewItem = Omit<CartItem, "key" | "quantity">;

type CartState = {
  items: CartItem[];
  count: number;
  subtotalCents: number;
  add: (item: NewItem, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartState | null>(null);

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const items = raw ? (JSON.parse(raw) as CartItem[]) : [];
    // Carts saved before there were other products only had shirts.
    return items.map((i) => ({ ...i, productSlug: i.productSlug ?? "camiseta", productName: i.productName ?? "Camiseta" }));
  } catch {
    return [];
  }
}

const clamp = (quantity: number) => Math.max(1, Math.min(quantity, MAX_QTY));

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  // Actions only use the functional setter, so they never change identity.
  const actions = useMemo(
    () => ({
      add: (item: NewItem, quantity = 1) =>
        setItems((prev) => {
          // colorId is unique per product, so it also keeps a shirt and a mug apart.
          const key = `${item.designId}|${item.colorId}|${item.size}`;
          const existing = prev.find((i) => i.key === key);
          if (existing) {
            return prev.map((i) => (i.key === key ? { ...i, ...item, quantity: clamp(i.quantity + quantity) } : i));
          }
          return [...prev, { ...item, key, quantity: clamp(quantity) }];
        }),
      setQuantity: (key: string, quantity: number) =>
        setItems((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: clamp(quantity) } : i))),
      remove: (key: string) => setItems((prev) => prev.filter((i) => i.key !== key)),
      clear: () => setItems((prev) => (prev.length ? [] : prev)),
    }),
    [],
  );

  const value = useMemo<CartState>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotalCents: items.reduce((n, i) => n + i.priceCents * i.quantity, 0),
      ...actions,
    }),
    [items, actions],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
