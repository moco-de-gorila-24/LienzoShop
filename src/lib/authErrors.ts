/** Supabase Auth error codes, in the customer's words. */
const ERRORS: Record<string, string> = {
  invalid_credentials: "El correo o la contraseña no son correctos.",
  user_already_exists: "Ya hay una cuenta con ese correo. Entra con tu contraseña.",
  email_exists: "Ya hay una cuenta con ese correo. Entra con tu contraseña.",
  email_address_invalid: "Ese correo no es válido. Revísalo.",
  validation_failed: "Ese correo no es válido. Revísalo.",
  email_not_confirmed: "Falta confirmar tu correo. Abre el enlace que te enviamos.",
  weak_password: "Esa contraseña no es segura. Usa al menos 8 caracteres, con letras y números.",
  captcha_failed: "No pudimos comprobar que eres una persona. Recarga la página e intenta de nuevo.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
  same_password: "La contraseña nueva debe ser distinta de la anterior.",
  over_email_send_rate_limit: "Ya enviamos varios correos. Espera un rato y vuelve a intentar.",
};

export function authError(error: { code?: string }): string {
  return ERRORS[error.code ?? ""] ?? "No pudimos conectar con tu cuenta. Intenta de nuevo.";
}
