"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MENUS, type MenuKey } from "../lib/access";
import "../account.css";

type Mode = "login" | "setup" | "invite";

// What each menu holds, in the dashboard's own tab names. Shown on the navy panel beside the form.
const MENU_HOLDS: Record<MenuKey, string> = {
  cx: "Гүйцэтгэлийн тайлан, ClickUp таск",
  "dev-master": "Dev багийн тайлан, CX-тэй харьцуулалт",
  "dev-all-project": "Бүх төслийн явц",
  "customer-file": "Сайт, төлбөр, холбоо барих, үнийн санал",
};

/**
 * login: email + password. setup: create the first admin. invite: set a password through a Settings invite link
 * (`inviteToken`, for `inviteEmail`); the panel then lists the menus that invite opens.
 */
export default function LoginForm({ next, mode, unavailable = false, inviteToken = "", inviteEmail = "", inviteMenus }: {
  next: string;
  mode: Mode;
  unavailable?: boolean;
  inviteToken?: string;
  inviteEmail?: string;
  inviteMenus?: MenuKey[];
}) {
  const setup = mode === "setup";
  const create = mode === "invite";
  const [email, setEmail] = useState(inviteEmail);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (create && password !== confirm) return setError("Нууц үг таарахгүй байна.");
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(setup ? "/api/auth/setup" : create ? "/api/auth/set-password" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(create ? { token: inviteToken, password } : { email, name, password }),
      });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Нэвтрэх үед алдаа гарлаа.");
      // Full navigation so every server component re-renders with the new session cookie.
      window.location.assign(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Нэвтрэх үед алдаа гарлаа.");
      setBusy(false);
    }
  }

  const title = setup ? "Админ бүртгэл үүсгэх" : create ? "Нууц үгээ үүсгэнэ үү" : "Нэвтрэх";
  const lead = setup
    ? "Одоогоор бүртгэлтэй хэрэглэгч алга. Эхний админ хэрэглэгчийг үүсгэнэ үү. Бусдыг Settings хэсгээс нэмнэ."
    : create
      ? "Танд dashboard-д нэвтрэх эрх олгогдлоо. Нэвтрэхдээ ашиглах нууц үгээ үүсгэнэ үү (дор хаяж 8 тэмдэгт)."
      : "Ажлын имэйлээрээ нэвтэрнэ үү.";
  const menus = create && inviteMenus ? MENUS.filter(menu => inviteMenus.includes(menu.key)) : MENUS;

  return <main className="acct signin" data-theme="cody-account">
    <div className="signin-side">
      <a className="signin-mark" href="/login" aria-label="Cody, нэвтрэх хуудас"><img src="/cody-logo-ink.svg" alt="" width="112" height="44" /></a>

      <form className="signin-form" onSubmit={submit} noValidate>
        <h1>{title}</h1>
        <p className="signin-lead">{lead}</p>

        {unavailable && <p className="signin-alert" role="alert">Хэрэглэгчийн сан эсвэл AUTH_SECRET тохируулаагүй байна.</p>}

        {setup && <label className="field">
          <span>Нэр</span>
          <input className="input" name="name" value={name} onChange={event => setName(event.target.value)} autoComplete="name" />
        </label>}

        <label className="field">
          <span>Имэйл</span>
          <input className="input" type="email" name="email" inputMode="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" placeholder="name@cody.mn" required autoFocus={!create} readOnly={create} aria-invalid={error && !create ? true : undefined} />
        </label>

        <label className="field">
          <span>{create ? "Шинэ нууц үг" : "Нууц үг"}</span>
          <span className="signin-pass">
            <input className="input" type={showPassword ? "text" : "password"} name="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={setup || create ? "new-password" : "current-password"} placeholder={setup || create ? "Дор хаяж 8 тэмдэгт" : undefined} required autoFocus={create} aria-invalid={error ? true : undefined} aria-describedby="signin-status" />
            <button type="button" className="icon-btn" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Нууц үг нуух" : "Нууц үг харах"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
          </span>
        </label>

        {create && <label className="field">
          <span>Нууц үг давтах</span>
          <input className="input" type={showPassword ? "text" : "password"} name="confirm" value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="new-password" required aria-invalid={error ? true : undefined} />
        </label>}

        <p id="signin-status" className="status status--error" role="alert">{error}</p>

        <button className="btn btn--wide" type="submit" disabled={busy || unavailable} aria-busy={busy || undefined}>
          {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
          {setup ? "Бүртгэл үүсгээд нэвтрэх" : create ? "Нууц үг үүсгээд нэвтрэх" : "Нэвтрэх"}
        </button>

        {mode === "login" && <p className="signin-note">Нууц үгээ мартсан бол админаас шинэ урилгын линк авч, нууц үгээ дахин үүсгэнэ.</p>}
        {create && <p className="signin-note">Нууц үгтэй бол <a href="/login">энд нэвтэрнэ үү</a>.</p>}
      </form>

      <p className="signin-foot">Cody B2C ажлын тайлан</p>
    </div>

    <aside className="signin-panel" aria-label={create ? "Танд нээгдэх цэсүүд" : "Dashboard-ийн цэсүүд"}>
      <p className="signin-title">Ажлын тайлан 2026</p>
      <div className="signin-menu-group">
        {create && <p className="signin-caption">{menus.length ? "Энэ урилгаар танд нээгдэх цэсүүд:" : "Админ танд цэс нээх хүртэл зөвхөн Settings харагдана."}</p>}
        {menus.length > 0 && <dl className="signin-menus">
          {menus.map(menu => <div key={menu.key}><dt>{menu.label}</dt><dd>{MENU_HOLDS[menu.key]}</dd></div>)}
        </dl>}
      </div>
    </aside>
  </main>;
}
