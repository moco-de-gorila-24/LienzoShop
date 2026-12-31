import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

// Cloudflare Turnstile. Our API (server/auth.ts) checks the token on every sign-in, sign-up and password recovery,
// so passwords can't be guessed by a script, not even by calling the API directly.

type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  execute: (id: string) => void;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

// Without a key it uses Cloudflare's public test key: it always passes, but a real secret rejects its tokens.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "1x00000000000000000000AA";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let script: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile missing")));
    el.onerror = () => {
      el.remove();
      script = null; // so the next attempt loads it again
      reject(new Error("Turnstile blocked or offline"));
    };
    document.head.append(el);
  });
  return script;
}

export type CaptchaHandle = {
  /** A new token, good for one request. Null if the check failed or couldn't load. */
  getToken: () => Promise<string | null>;
};

/** Invisible unless Cloudflare needs the customer to tick a box. */
export function Captcha({ ref }: { ref: Ref<CaptchaHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const answer = useRef<(token: string | null) => void>(() => {});

  useEffect(() => {
    loadTurnstile().catch(() => {}); // ahead of time; getToken reports the failure
    return () => {
      answer.current(null);
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    getToken: async () => {
      try {
        const turnstile = await loadTurnstile();
        if (!box.current) return null;
        return await new Promise<string | null>((resolve) => {
          answer.current = resolve;
          if (widget.current) turnstile.reset(widget.current);
          widget.current ??= turnstile.render(box.current!, {
            sitekey: SITE_KEY,
            execution: "execute",
            appearance: "interaction-only",
            size: "flexible",
            language: "es",
            theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
            callback: (token: string) => answer.current(token),
            "error-callback": () => {
              answer.current(null);
              return true;
            },
            "timeout-callback": () => answer.current(null),
          });
          turnstile.execute(widget.current);
        });
      } catch {
        return null;
      }
    },
  }), []);

  return <div ref={box} className="empty:hidden" />;
}
