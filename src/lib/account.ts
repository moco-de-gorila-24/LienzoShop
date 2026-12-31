import { apiOr, apiSays } from "./http";
import type { Address, Card, Profile } from "./types";

export const fetchProfile = () => apiOr<Profile>("No pudimos cargar tus datos. Intenta de nuevo.", "/me");

export async function saveProfile(profile: { full_name: string; phone: string | null }): Promise<void> {
  await apiOr("No se guardaron tus datos. Intenta de nuevo.", "/me", "PATCH", profile);
}

export const fetchAddresses = () => apiOr<Address[]>("No pudimos cargar tus direcciones. Intenta de nuevo.", "/addresses");

/** Without an id it creates a new address. The database keeps exactly one default. */
export async function saveAddress({ id, ...address }: Omit<Address, "id" | "is_default"> & { id?: string }): Promise<void> {
  const message = "No se guardó la dirección. Revisa los datos e intenta de nuevo.";
  if (id) await apiOr(message, `/addresses/${id}`, "PATCH", address);
  else await apiOr(message, "/addresses", "POST", address);
}

export async function makeDefaultAddress(id: string): Promise<void> {
  await apiOr("No se pudo cambiar la dirección principal. Intenta de nuevo.", `/addresses/${id}/default`, "POST");
}

export async function removeAddress(id: string): Promise<void> {
  await apiOr("No se eliminó la dirección. Intenta de nuevo.", `/addresses/${id}`, "DELETE");
}

export const fetchCards = async () =>
  (await apiSays<{ cards: Card[] }>("No pudimos cargar tus tarjetas. Intenta de nuevo.", "/cards")).cards;

/** Returns the Stripe page where the card is typed. */
export const startAddingCard = async () =>
  (await apiSays<{ url: string }>("No pudimos abrir la página para agregar tu tarjeta.", "/cards", "POST")).url;

export async function removeCard(id: string): Promise<void> {
  await apiSays("No se eliminó la tarjeta. Intenta de nuevo.", `/cards/${encodeURIComponent(id)}`, "DELETE");
}

const BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  carnet: "Carnet",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
};

export const cardName = (brand: string, last4: string) => `${BRANDS[brand] ?? "Tarjeta"} •••• ${last4}`;

/** A card is good through the last day of its month. */
export const isExpired = (month: number, year: number) => new Date(year, month, 1) <= new Date();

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
