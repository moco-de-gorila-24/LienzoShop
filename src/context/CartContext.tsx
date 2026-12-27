import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CartItem } from "../lib/types";

const STORAGE_KEY = "lienzoshop.cart.v1";
const MAX_QTY = 20;

type CartState = {
  items: CartItem[];
  count: number;
  subtotalCents: number;
  add: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartState | null>(null);

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

function clamp(quantity: number, stock: number) {
  return Math.max(1, Math.min(quantity, stock, MAX_QTY));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  // Actions only use the functional setter, so they never change identity.
  const actions = useMemo(
    () => ({
      add: (item: Omit<CartItem, "quantity">, quantity = 1) =>
        setItems((prev) => {
          const existing = prev.find((i) => i.variantId === item.variantId);
          if (existing) {
            return prev.map((i) =>
              i.variantId === item.variantId
                ? { ...i, ...item, quantity: clamp(i.quantity + quantity, item.stock) }
                : i,
            );
          }
          return [...prev, { ...item, quantity: clamp(quantity, item.stock) }];
        }),
      setQuantity: (variantId: string, quantity: number) =>
        setItems((prev) =>
          prev.map((i) => (i.variantId === variantId ? { ...i, quantity: clamp(quantity, i.stock) } : i)),
        ),
      remove: (variantId: string) => setItems((prev) => prev.filter((i) => i.variantId !== variantId)),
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
