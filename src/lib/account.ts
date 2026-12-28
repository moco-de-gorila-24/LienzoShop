import { functionError } from "./api";
import { supabase } from "./supabase";
import type { Address, Card, Profile } from "./types";

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from("profiles").select("full_name, phone, created_at").eq("id", userId).single();
  if (error) throw new Error("No pudimos cargar tus datos. Intenta de nuevo.");
  return data;
}

export async function saveProfile(userId: string, profile: { full_name: string; phone: string | null }): Promise<void> {
  const { error } = await supabase.from("profiles").update(profile).eq("id", userId);
  if (error) throw new Error("No se guardaron tus datos. Intenta de nuevo.");
}

export async function fetchAddresses(): Promise<Address[]> {
  const { data, error } = await supabase
    .from("addresses")
    .select("id, recipient, phone, street, neighborhood, details, postal_code, city, state, is_default")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("No pudimos cargar tus direcciones. Intenta de nuevo.");
  return data;
}

/** Without an id it creates a new address. The database keeps exactly one default. */
export async function saveAddress({ id, ...address }: Omit<Address, "id" | "is_default"> & { id?: string }): Promise<void> {
  const { error } = id
    ? await supabase.from("addresses").update(address).eq("id", id)
    : await supabase.from("addresses").insert(address);
  if (error) throw new Error("No se guardó la dirección. Revisa los datos e intenta de nuevo.");
}

export async function makeDefaultAddress(id: string): Promise<void> {
  const { error } = await supabase.from("addresses").update({ is_default: true }).eq("id", id);
  if (error) throw new Error("No se pudo cambiar la dirección principal. Intenta de nuevo.");
}

export async function removeAddress(id: string): Promise<void> {
  const { error } = await supabase.from("addresses").delete().eq("id", id);
  if (error) throw new Error("No se eliminó la dirección. Intenta de nuevo.");
}

export async function fetchCards(): Promise<Card[]> {
  const { data, error } = await supabase.functions.invoke<{ cards: Card[] }>("cards", { method: "GET" });
  if (error || !data) throw await functionError(error, "No pudimos cargar tus tarjetas. Intenta de nuevo.");
  return data.cards;
}

/** Returns the Stripe page where the card is typed. */
export async function startAddingCard(): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ url: string }>("cards", { method: "POST" });
  if (error || !data?.url) throw await functionError(error, "No pudimos abrir la página para agregar tu tarjeta.");
  return data.url;
}

export async function removeCard(id: string): Promise<void> {
  const { error } = await supabase.functions.invoke(`cards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  if (error) throw await functionError(error, "No se eliminó la tarjeta. Intenta de nuevo.");
}

/** The 10 digits of a Mexican phone number, or null. Accepts spaces, dashes and the +52 prefix. */
export function parsePhone(text: string): string | null {
  const digits = text.replace(/\D/g, "").replace(/^521?(?=\d{10}$)/, "");
  return digits.length === 10 ? digits : null;
}

export const formatPhone = (digits: string) => digits.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

/** The codes are the ones Stripe uses in Mexican addresses. */
export const STATES: [code: string, name: string][] = [
  ["Ags.", "Aguascalientes"], ["B.C.", "Baja California"], ["B.C.S.", "Baja California Sur"], ["Camp.", "Campeche"],
  ["Chis.", "Chiapas"], ["Chih.", "Chihuahua"], ["CDMX", "Ciudad de México"], ["Coah.", "Coahuila"], ["Col.", "Colima"],
  ["Dgo.", "Durango"], ["Méx.", "Estado de México"], ["Gto.", "Guanajuato"], ["Gro.", "Guerrero"], ["Hgo.", "Hidalgo"],
  ["Jal.", "Jalisco"], ["Mich.", "Michoacán"], ["Mor.", "Morelos"], ["Nay.", "Nayarit"], ["N.L.", "Nuevo León"],
  ["Oax.", "Oaxaca"], ["Pue.", "Puebla"], ["Qro.", "Querétaro"], ["Q.R.", "Quintana Roo"], ["S.L.P.", "San Luis Potosí"],
  ["Sin.", "Sinaloa"], ["Son.", "Sonora"], ["Tab.", "Tabasco"], ["Tamps.", "Tamaulipas"], ["Tlax.", "Tlaxcala"],
  ["Ver.", "Veracruz"], ["Yuc.", "Yucatán"], ["Zac.", "Zacatecas"],
];
