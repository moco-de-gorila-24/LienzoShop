// The tables as Drizzle sees them. supabase/migrations is what creates them: a change there has to be copied here.
// Properties keep the column names, so what the API returns matches src/lib/types.ts.
import { relations } from "drizzle-orm";
import { boolean, integer, jsonb, pgEnum, pgSchema, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** Not reachable from Supabase's public API, nor with queryAs: only server/auth.ts uses these. */
const hidden = pgSchema("private");
const expiresAt = () => timestamp({ withTimezone: true }).notNull();

export const users = hidden.table("users", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  password_hash: text(),
  created_at: createdAt(),
});

export const sessions = hidden.table("sessions", {
  token_hash: text().primaryKey(),
  user_id: uuid().notNull(),
  expires_at: expiresAt(),
});

export const passwordResets = hidden.table("password_resets", {
  token_hash: text().primaryKey(),
  user_id: uuid().notNull(),
  expires_at: expiresAt(),
});

export const authAttempts = hidden.table("auth_attempts", {
  key: text().notNull(),
  created_at: createdAt(),
});

export const profiles = pgTable("profiles", {
  id: uuid().primaryKey(),
  full_name: text(),
  phone: text(),
  is_admin: boolean().notNull().default(false),
  created_at: createdAt(),
});

export const addresses = pgTable("addresses", {
  id: uuid().primaryKey().defaultRandom(),
  user_id: uuid().notNull(),
  recipient: text().notNull(),
  phone: text().notNull(),
  street: text().notNull(),
  neighborhood: text().notNull(),
  details: text().notNull().default(""),
  postal_code: text().notNull(),
  city: text().notNull(),
  state: text().notNull(),
  is_default: boolean().notNull().default(false),
  created_at: createdAt(),
});

export const products = pgTable("products", {
  slug: text().primaryKey(),
  name: text().notNull(),
  plural: text().notNull(),
  material: text().notNull(),
  price_cents: integer(),
  custom_price_cents: integer(),
  is_active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
});

export const designs = pgTable("designs", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  description: text().notNull().default(""),
  image_url: text().notNull(),
  price_cents: integer().notNull(),
  is_active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
});

export const productColors = pgTable("product_colors", {
  id: uuid().primaryKey().defaultRandom(),
  product: text().notNull(),
  name: text().notNull(),
  hex: text().notNull(),
  is_active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
});

export const productSizes = pgTable("product_sizes", {
  product: text().notNull(),
  code: text().notNull(),
  extra_cents: integer().notNull().default(0),
  is_active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.product, t.code] })]);

export const customDesignStatus = pgEnum("custom_design_status", ["uploading", "pending", "approved", "rejected"]);

export const customDesigns = pgTable("custom_designs", {
  id: uuid().primaryKey().defaultRandom(),
  user_id: uuid().notNull(),
  email: text().notNull(),
  name: text().notNull(),
  path: text().notNull().unique(),
  width: integer(),
  height: integer(),
  status: customDesignStatus().notNull().default("uploading"),
  reason: text(),
  created_at: createdAt(),
  reviewed_at: timestamp({ withTimezone: true }),
});

export const orderStatus = pgEnum("order_status", ["pending", "processing", "paid", "fulfilled", "cancelled", "refunded"]);

export const orders = pgTable("orders", {
  id: uuid().primaryKey().defaultRandom(),
  user_id: uuid(),
  email: text(),
  status: orderStatus().notNull().default("pending"),
  currency: text().notNull().default("mxn"),
  subtotal_cents: integer().notNull().default(0),
  shipping_cents: integer().notNull().default(0),
  total_cents: integer().notNull().default(0),
  stripe_payment_intent_id: text(),
  shipping_address: jsonb(),
  shipping_carrier: text(),
  tracking_number: text(),
  shipped_email_at: timestamp({ withTimezone: true }),
  created_at: createdAt(),
});

export const orderItems = pgTable("order_items", {
  id: uuid().primaryKey().defaultRandom(),
  order_id: uuid().notNull(),
  product_name: text().notNull(),
  design_name: text().notNull(),
  design_image_url: text().notNull(),
  color_name: text().notNull(),
  color_hex: text().notNull(),
  size: text().notNull(),
  unit_price_cents: integer().notNull(),
  quantity: integer().notNull(),
});

export const ordersRelations = relations(orders, ({ many }) => ({ order_items: many(orderItems) }));
export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.order_id], references: [orders.id] }),
}));
