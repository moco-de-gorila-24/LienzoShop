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
  /** With the customer's own artwork. Null: the same as price_cents. */
  custom_price_cents: number | null;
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

export type OrderStatus = "pending" | "processing" | "paid" | "fulfilled" | "cancelled" | "refunded";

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

/** As Stripe collected it when paying. */
export type ShippingAddress = {
  name: string | null;
  phone?: string | null;
  address: { line1: string | null; line2: string | null; city: string | null; state: string | null; postal_code: string | null } | null;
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
  /** Only in the customer's own history. */
  shipping_address?: ShippingAddress | null;
  shipping_carrier?: string | null;
  tracking_number?: string | null;
  order_items: OrderItem[];
};

// The admin panel also sees what is hidden from the store.
export type AdminOrder = Order & { shipped_email_at: string | null };
export type AdminDesign = Design & { is_active: boolean; position: number };
export type AdminProduct = Product & { is_active: boolean };
export type AdminColor = ProductColor & { is_active: boolean; position: number };
export type AdminSize = ProductSize & { is_active: boolean; position: number };

export type CustomDesign = {
  id: string;
  name: string;
  status: "pending" | "approved" | "rejected";
  /** Why it was rejected. */
  reason: string | null;
  image_url: string;
  /** Pixels; null for an SVG. */
  width: number | null;
  height: number | null;
  created_at: string;
  reviewed_at: string | null;
};
export type AdminCustomDesign = CustomDesign & { email: string };

export type Profile = { full_name: string | null; phone: string | null; created_at: string };

export type Address = {
  id: string;
  recipient: string;
  /** 10 digits */
  phone: string;
  street: string;
  neighborhood: string;
  details: string;
  postal_code: string;
  city: string;
  state: string;
  is_default: boolean;
};

/** What Stripe tells us about a saved card. */
export type Card = { id: string; brand: string; last4: string; exp_month: number; exp_year: number };

export type CartItem = {
  key: string; // designId|colorId|size
  productSlug: string;
  productName: string;
  /** The customer's own artwork, instead of one from the catalog. */
  custom?: boolean;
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
