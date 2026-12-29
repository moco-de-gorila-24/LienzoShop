import { INPUT } from "./Form";

// Keep in step with auth.minimum_password_length and auth.password_requirements in supabase/config.jsonc.
const RULES = [
  { text: "8 caracteres", passes: (p: string) => p.length >= 8 },
  { text: "Una letra", passes: (p: string) => /[a-z]/i.test(p) },
  { text: "Un número", passes: (p: string) => /[0-9]/.test(p) },
];

/** What is still wrong with a new password, or null when it can be used. */
export function passwordProblem(password: string, repeated: string): string | null {
  if (!RULES.every((r) => r.passes(password))) return "A tu contraseña le falta algo. Revisa la lista.";
  return repeated === password ? null : "Las contraseñas no coinciden.";
}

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

export function PasswordField({ id, label, value, onChange, visible, onToggle, autoComplete, describedBy }: PasswordFieldProps) {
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

type NewPasswordProps = {
  password: string;
  repeated: string;
  onPassword: (value: string) => void;
  onRepeated: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
};

/** A password and its repetition, with the requirements checked off while typing. */
export function NewPasswordFields({ password, repeated, onPassword, onRepeated, visible, onToggle }: NewPasswordProps) {
  const matches = repeated !== "" && repeated === password;
  // Not while it is still being typed and right so far.
  const differs = !password.startsWith(repeated);
  return (
    <>
      <div>
        <PasswordField
          id="password"
          label="Contraseña"
          value={password}
          onChange={onPassword}
          visible={visible}
          onToggle={onToggle}
          autoComplete="new-password"
          describedBy="password-rules"
        />
        <ul id="password-rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {RULES.map((r) => (
            <li key={r.text}><Check met={r.passes(password)}>{r.text}</Check></li>
          ))}
        </ul>
      </div>
      <div>
        <PasswordField
          id="repeated"
          label="Repite la contraseña"
          value={repeated}
          onChange={onRepeated}
          visible={visible}
          onToggle={onToggle}
          autoComplete="new-password"
          describedBy="password-match"
        />
        <p id="password-match" aria-live="polite" className="mt-2 flex h-5 items-center text-sm">
          {differs
            ? <span className="text-red-700 dark:text-red-300">No coinciden</span>
            : <Check met={matches}>{matches ? "Coinciden" : "Deben coincidir"}</Check>}
        </p>
      </div>
    </>
  );
}
