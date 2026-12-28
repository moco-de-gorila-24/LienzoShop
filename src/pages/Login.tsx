import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Captcha, type CaptchaHandle } from "../components/Captcha";
import { INPUT } from "../components/Form";
import { NewPasswordFields, PasswordField, passwordProblem } from "../components/Password";
import { useAuth } from "../context/AuthContext";
import { authError } from "../lib/authErrors";
import { supabase } from "../lib/supabase";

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
  const captcha = useRef<CaptchaHandle>(null);

  if (session) return <Navigate to={toCart ? "/carrito" : "/cuenta"} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = isNew ? passwordProblem(password, repeated) : null;
    if (problem) return setError(problem);
    setLoading(true);
    setError("");
    const captchaToken = await captcha.current?.getToken();
    if (!captchaToken) {
      setError(authError({ code: "captcha_failed" }));
      setLoading(false);
      return;
    }
    const credentials = { email, password, options: { captchaToken } };
    const { data, error } = isNew
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials);
    // On success the session changes and the redirect above takes over.
    if (error) setError(authError(error));
    // Only when the Supabase project has "Confirm email" turned on.
    else if (!data.session) setError(authError({ code: "email_not_confirmed" }));
    setLoading(false);
  };

  const switchMode = () => {
    setIsNew(!isNew);
    setRepeated("");
    setError("");
  };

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
        {isNew ? (
          <NewPasswordFields
            password={password}
            repeated={repeated}
            onPassword={edit(setPassword)}
            onRepeated={edit(setRepeated)}
            visible={visible}
            onToggle={toggle}
          />
        ) : (
          <div>
            <PasswordField
              id="password"
              label="Contraseña"
              value={password}
              onChange={edit(setPassword)}
              visible={visible}
              onToggle={toggle}
              autoComplete="current-password"
            />
            <Link to="/recuperar" state={{ email }} className="text-link mt-3 inline-block text-sm">¿Olvidaste tu contraseña?</Link>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <Captcha ref={captcha} />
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
