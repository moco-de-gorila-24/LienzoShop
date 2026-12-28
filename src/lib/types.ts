export type Design = {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  price_cents: number;
};

export type Product = {
  slug: string;
  name: string;
  plural: string;
  material: string;
  /** Null: use the price of each design. */
  price_cents: number | null;
};

export type ProductColor = {
  id: string;
  product: string;
  name: string;
  hex: string;
};

export type ProductSize = {
  product: string;
  code: string;
  extra_cents: number;
};

export type OrderStatus = "pending" | "paid" | "fulfilled" | "cancelled" | "refunded";

export type OrderItem = {
  product_name: string;
  design_name: string;
  design_image_url: string;
  color_name: string;
  color_hex: string;
  size: string;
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
  key: string; // designId|colorId|size
  productSlug: string;
  productName: string;
  designId: string;
  designSlug: string;
  designName: string;
  imageUrl: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  size: string;
  priceCents: number;
  quantity: number;
};
