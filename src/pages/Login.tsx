import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { Captcha, type CaptchaHandle } from "../components/Captcha";
import { INPUT } from "../components/Form";
import { NewPasswordFields, PasswordField, passwordProblem } from "../components/Password";
import { useAuth } from "../context/AuthContext";
import { authError, login, NOT_A_PERSON, register } from "../lib/auth";

const RETURN_TO: Record<string, { path: string; note: string } | undefined> = {
  carrito: { path: "/carrito", note: "Después sigues con tu pago. Tu carrito te espera." },
  personalizar: { path: "/personalizar", note: "Después subes tu diseño." },
};

export function Login() {
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  // Only known pages, so a crafted link can't send people elsewhere after signing in.
  const back = RETURN_TO[params.get("volver") ?? ""];
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const captcha = useRef<CaptchaHandle>(null);

  if (user) return <Navigate to={back?.path ?? "/cuenta"} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = isNew ? passwordProblem(password, repeated) : null;
    if (problem) return setError(problem);
    setLoading(true);
    setError("");
    const token = await captcha.current?.getToken();
    if (!token) {
      setError(NOT_A_PERSON);
      setLoading(false);
      return;
    }
    try {
      // With a user, the redirect above takes over.
      setUser(await (isNew ? register : login)({ email, password, captcha: token }));
    } catch (e) {
      setError(authError(e));
      setLoading(false);
    }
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
      {back && <p className="mt-2 text-muted">{back.note}</p>}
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
