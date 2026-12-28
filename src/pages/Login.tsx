import { useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

// Keep in step with auth.minimum_password_length and auth.password_requirements in supabase/config.jsonc.
const RULES = [
  { text: "8 caracteres", passes: (p: string) => p.length >= 8 },
  { text: "Una letra", passes: (p: string) => /[a-z]/i.test(p) },
  { text: "Un número", passes: (p: string) => /[0-9]/.test(p) },
];

const ERRORS: Record<string, string> = {
  invalid_credentials: "El correo o la contraseña no son correctos.",
  user_already_exists: "Ya hay una cuenta con ese correo. Entra con tu contraseña.",
  email_exists: "Ya hay una cuenta con ese correo. Entra con tu contraseña.",
  email_address_invalid: "Ese correo no es válido. Revísalo.",
  validation_failed: "Ese correo no es válido. Revísalo.",
  email_not_confirmed: "Falta confirmar tu correo. Abre el enlace que te enviamos.",
  weak_password: "Esa contraseña no es segura. Usa al menos 8 caracteres, con letras y números.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

/** Open while the password can be read. The upper lid flips down onto the lower one to close. */
function EyeIcon({ open }: { open: boolean }) {
  const move = "origin-center transition duration-300 ease-in-out";
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 overflow-visible" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7" className={`${move} ${open ? "" : "-scale-y-100"}`} />
      <path d="M2 12s3.6 7 10 7 10-7 10-7" />
      <circle cx="12" cy="12" r="3" className={`${move} ${open ? "" : "translate-y-1 scale-y-0 opacity-0"}`} />
      <path d="M12 19v3M6 17l-1.5 2.5M18 17l1.5 2.5" className={`${move} ${open ? "-translate-y-1 opacity-0" : ""}`} />
    </svg>
  );
}

const INPUT = "min-h-12 w-full rounded-2xl border-2 border-line px-4";

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: "new-password" | "current-password";
  describedBy?: string;
};

function PasswordField({ id, label, value, onChange, visible, onToggle, autoComplete, describedBy }: PasswordFieldProps) {
  const action = visible ? "Ocultar contraseña" : "Mostrar contraseña";
  return (
    <>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <div className="relative mt-2 bajo:mt-1">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          autoComplete={autoComplete}
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT} pr-13 [&::-ms-reveal]:hidden`}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={action}
          title={action}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-2xl text-muted hover:text-ink"
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </>
  );
}

/** A requirement whose circle fills in and gets its check mark once it is met. */
function Check({ met, children }: { met: boolean; children: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 transition-colors duration-300 ${met ? "text-green-700 dark:text-green-400" : "text-muted"}`}>
      <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="8" cy="8" r="7" />
        <circle cx="8" cy="8" r="7" fill="currentColor" className={`origin-center transition duration-300 ease-out ${met ? "" : "scale-0"}`} />
        <path
          d="m4.8 8.3 2.2 2.2 4.3-4.6"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={met ? 0 : 1}
          strokeWidth="2"
          className={`stroke-surface transition-all duration-300 ${met ? "delay-150" : "opacity-0"}`}
        />
      </svg>
      {children}
      {met && <span className="sr-only"> (cumplido)</span>}
    </span>
  );
}

export function Login() {
  const { session } = useAuth();
  const [params] = useSearchParams();
  // Only known pages, so a crafted link can't send people elsewhere after signing in.
  const toCart = params.get("volver") === "carrito";
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (session) return <Navigate to={toCart ? "/carrito" : "/cuenta"} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isNew && !RULES.every((r) => r.passes(password))) return setError("A tu contraseña le falta algo. Revisa la lista.");
    if (isNew && repeated !== password) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    setError("");
    const { data, error } = isNew
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    // On success the session changes and the redirect above takes over.
    if (error) setError(ERRORS[error.code ?? ""] ?? "No pudimos conectar con tu cuenta. Intenta de nuevo.");
    // Only when the Supabase project has "Confirm email" turned on.
    else if (!data.session) setError(ERRORS.email_not_confirmed);
    setLoading(false);
  };

  const switchMode = () => {
    setIsNew(!isNew);
    setRepeated("");
    setError("");
  };

  const matches = repeated !== "" && repeated === password;
  // Not while it is still being typed and right so far.
  const differs = !password.startsWith(repeated);
  const toggle = () => setVisible(!visible);
  // The last error no longer applies once a password changes.
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError("");
  };

  return (
    <div className="panel mx-auto my-6 max-w-md sm:p-10 bajo:my-0 bajo:px-8 bajo:py-5">
      <h1 className="text-4xl">{isNew ? "Crear cuenta" : "Entrar"}</h1>
      {toCart && <p className="mt-2 text-muted">Después sigues con tu pago. Tu carrito te espera.</p>}
      <form onSubmit={submit} className="mt-6 space-y-4 bajo:mt-3 bajo:space-y-3">
        <label className="block">
          <span className="font-semibold">Correo electrónico</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`mt-2 bajo:mt-1 ${INPUT}`}
          />
        </label>
        <div>
          <PasswordField
            id="password"
            label="Contraseña"
            value={password}
            onChange={edit(setPassword)}
            visible={visible}
            onToggle={toggle}
            autoComplete={isNew ? "new-password" : "current-password"}
            describedBy={isNew ? "password-rules" : undefined}
          />
          {isNew && (
            <ul id="password-rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {RULES.map((r) => (
                <li key={r.text}><Check met={r.passes(password)}>{r.text}</Check></li>
              ))}
            </ul>
          )}
        </div>
        {isNew && (
          <div>
            <PasswordField
              id="repeated"
              label="Repite la contraseña"
              value={repeated}
              onChange={edit(setRepeated)}
              visible={visible}
              onToggle={toggle}
              autoComplete="new-password"
              describedBy="password-match"
            />
            <p id="password-match" aria-live="polite" className="mt-2 flex h-5 items-center text-sm">
              {differs
                ? <span className="text-red-700 dark:text-red-300">No coinciden</span>
                : <Check met={matches}>{matches ? "Coinciden" : "Deben coincidir"}</Check>}
            </p>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <button disabled={loading} className="btn w-full">
          {loading ? "Un momento…" : isNew ? "Crear cuenta" : "Entrar"}
        </button>
      </form>
      <p className="mt-5 text-center bajo:mt-3">
        {isNew ? "¿Ya tienes cuenta?" : "¿Primera vez aquí?"}{" "}
        <button type="button" onClick={switchMode} className="text-link">
          {isNew ? "Entrar" : "Crear cuenta"}
        </button>
      </p>
    </div>
  );
}
