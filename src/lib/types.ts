export type Category = {
  id: string;
  name: string;
  slug: string;
};

export type Variant = {
  id: string;
  name: string;
  price_cents: number;
  compare_at_cents: number | null;
  stock: number;
  position: number;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string;
  images: string[];
  category_id: string | null;
  product_variants: Variant[];
};

export type OrderStatus = "pending" | "paid" | "fulfilled" | "cancelled" | "refunded";

export type OrderItem = {
  product_name: string;
  variant_name: string;
  unit_price_cents: number;
  quantity: number;
};

export type Order = {
  id: string;
  status: OrderStatus;
  email: string | null;
  currency: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  created_at: string;
  order_items: OrderItem[];
};

export type CartItem = {
  variantId: string;
  quantity: number;
  productName: string;
  productSlug: string;
  variantName: string;
  priceCents: number;
  image: string | null;
  stock: number;
};
