import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { Captcha, type CaptchaHandle } from "../components/Captcha";
import { INPUT, Notice } from "../components/Form";
import { authError } from "../lib/authErrors";
import { supabase } from "../lib/supabase";

/** Asks for the email that carries the link to NewPassword. */
export function ForgotPassword() {
  const typed = (useLocation().state as { email?: string } | null)?.email;
  const [email, setEmail] = useState(typed ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const captcha = useRef<CaptchaHandle>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    setError("");
    const captchaToken = await captcha.current?.getToken();
    if (!captchaToken) {
      setError(authError({ code: "captcha_failed" }));
      setStatus("idle");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      captchaToken,
      redirectTo: `${window.location.origin}/nueva-contrasena`,
    });
    if (error) setError(authError(error));
    setStatus(error ? "idle" : "sent");
  };

  return (
    <div className="panel mx-auto my-6 max-w-md sm:p-10 bajo:my-0 bajo:p-8">
      <h1 className="text-4xl">Recuperar contraseña</h1>
      {status === "sent" ? (
        <div className="mt-6">
          {/* The same answer whether or not the account exists, so nobody can find out who is a customer. */}
          <Notice>
            Si <strong className="break-all">{email}</strong> tiene una cuenta, le enviamos un enlace para poner una
            contraseña nueva. Vence en 1 hora. Revisa también el correo no deseado.
          </Notice>
          <button type="button" onClick={() => setStatus("idle")} className="text-link mt-5">Usar otro correo</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <p className="text-muted">Escribe el correo de tu cuenta y te enviamos un enlace para poner una nueva.</p>
          <label className="block">
            <span className="font-semibold">Correo electrónico</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`mt-2 ${INPUT}`}
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <Captcha ref={captcha} />
          <button disabled={status === "sending"} className="btn w-full">
            {status === "sending" ? "Enviando…" : "Enviar enlace"}
          </button>
        </form>
      )}
      <p className="mt-5 text-center"><Link to="/entrar" className="text-link">Volver a entrar</Link></p>
    </div>
  );
}
