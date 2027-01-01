// The customers' own artwork: they upload it, an admin approves it and then they can buy it.
import { apiOr, apiSays } from "./http";
import { supabase } from "./supabase";
import type { AdminCustomDesign, CustomDesign } from "./types";

const TYPES: Record<string, string> = { "image/png": "png", "image/svg+xml": "svg" };
export const CUSTOM_ACCEPT = Object.keys(TYPES).join(",");

/** Below this many pixels on its shorter side, a PNG looks blurry when printed. */
const GOOD_PIXELS = 1500;

/** What is wrong with the file, or null. The bucket and the API check the same. */
export function fileProblem(file: File): string | null {
  if (!TYPES[file.type]) return "Tu diseño debe ser un archivo PNG o SVG.";
  if (file.size > 20 * 1024 * 1024) return "El archivo pesa más de 20 MB.";
  return null;
}

/** Null for an SVG, which has no pixels. */
export const isSmall = (d: { width: number | null; height: number | null }) =>
  d.width !== null && d.height !== null && Math.min(d.width, d.height) < GOOD_PIXELS;

export const fetchMyDesigns = () =>
  apiOr<CustomDesign[]>("No pudimos cargar tus diseños. Intenta de nuevo.", "/custom-designs");

export async function sendDesign(name: string, file: File): Promise<void> {
  const failed = "No se pudo subir tu diseño. Intenta de nuevo.";
  const upload = await apiSays<{ id: string; path: string; token: string }>(
    failed, "/custom-designs", "POST", { name, extension: TYPES[file.type], rights: true },
  );
  // Straight to storage: Vercel doesn't accept files this big.
  const { error } = await supabase.storage.from("custom-designs")
    .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
  if (error) {
    console.error(error);
    throw new Error(failed);
  }
  await apiSays(failed, `/custom-designs/${upload.id}/submit`, "POST");
}

export async function removeMyDesign(id: string): Promise<void> {
  await apiSays("No se eliminó el diseño. Intenta de nuevo.", `/custom-designs/${id}`, "DELETE");
}

export type ReviewView = "pending" | "approved" | "rejected";

export const fetchDesignsToReview = (view: ReviewView) =>
  apiOr<AdminCustomDesign[]>("No pudimos cargar los diseños. Intenta de nuevo.", `/admin/custom-designs?view=${view}`);

/** With a reason it is rejected. Returns whether the customer got the email. */
export const reviewDesign = async (id: string, reason: string | null) =>
  (await apiSays<{ emailed: boolean }>(
    "No se guardó tu respuesta. Intenta de nuevo.", `/admin/custom-designs/${id}/review`, "POST",
    reason === null ? { status: "approved" } : { status: "rejected", reason },
  )).emailed;
