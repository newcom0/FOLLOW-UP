import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";

export interface SignInError {
  message: string;
  fields?: Record<string, string>;
}

/** One line to sign in with: the email, the password and the button in one round bar (one above the other on a phone). */
export function SignInForm({ busy, error, onStart, onSend }: { busy: boolean; error: SignInError | null; /** The person starts to sign in. */ onStart: () => void; onSend: (email: string, password: string) => void }) {
  const { tr } = useFmt();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const wrong = error?.fields ?? {};
  const describe = (id: string) => ({ "aria-invalid": !!wrong[id] || undefined, "aria-describedby": wrong[id] ? `${id}-error` : undefined });
  const problem = (id: string) =>
    wrong[id] && (
      <p id={`${id}-error`} className="door-wrong">
        {wrong[id]}
      </p>
    );
  // Each label stands in its empty field and moves up out of the way of what is written (the empty placeholder tells the
  // styles which it is).
  return (
    <form
      className="door-form"
      noValidate
      onFocus={onStart}
      onPointerDown={onStart}
      onSubmit={(e) => {
        e.preventDefault();
        onSend(email, password);
      }}
    >
      <div className="door-bar">
        <div className="door-field">
          <input id="identifier" type="email" autoComplete="username" dir="ltr" placeholder=" " value={email} onChange={(e) => setEmail(e.target.value)} {...describe("identifier")} />
          <label htmlFor="identifier">{tr("البريد الإلكتروني", "Email")}</label>
          {problem("identifier")}
        </div>
        <div className="door-field">
          <input id="password" type="password" autoComplete="current-password" dir="ltr" placeholder=" " value={password} onChange={(e) => setPassword(e.target.value)} {...describe("password")} />
          <label htmlFor="password">{tr("كلمة المرور", "Password")}</label>
          {problem("password")}
        </div>
        <button type="submit" disabled={busy} className="door-go">
          {busy ? tr("جارٍ الدخول…", "Signing in…") : tr("دخول", "Sign in")}
        </button>
      </div>
      {error?.message && (
        <p role="alert" className="door-alert">
          {error.message}
        </p>
      )}
    </form>
  );
}
