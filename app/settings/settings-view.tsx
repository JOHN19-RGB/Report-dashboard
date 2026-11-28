"use client";

import { ArrowRight, Check, Copy, KeyRound, Link2, LoaderCircle, LogOut, Menu, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import TeamSidebar from "../components/team-sidebar";
import { MENUS, type MenuKey } from "../lib/access";
import type { PublicUser } from "../../db/app-users";
import "../account.css";

type Status = { kind: "ok" | "error"; text: string } | null;
type Invite = { email: string; url: string; expiresAt: string };
type UsersResponse = { users: PublicUser[]; invite?: Invite };

async function call<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Алдаа гарлаа.");
  return data;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Алдаа гарлаа.");
const roleLabel = (role: string) => (role === "admin" ? "Админ" : "Хэрэглэгч");
// Fixed format so server and browser render the same text (locale formatting differs between them).
const formatDate = (value: string) => (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : "Тодорхойгүй");
const toggle = (list: MenuKey[], key: MenuKey) => (list.includes(key) ? list.filter(item => item !== key) : [...list, key]);
const initial = (value: string) => value.slice(0, 1).toUpperCase();

function StatusLine({ status, id }: { status: Status; id?: string }) {
  return <p id={id} className={`status ${status ? `status--${status.kind}` : ""}`} role={status?.kind === "error" ? "alert" : "status"}>{status?.text}</p>;
}

/** Shown once, under its person's row: only the link's hash is stored, so it cannot be displayed again later. */
function InviteWell({ invite, onClose }: { invite: Invite; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(invite.url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return <div className="access-well" role="status">
    <p>Энэ линкийг {invite.email} хаяг руу илгээнэ үү. Тэр линкээр орж нууц үгээ үүсгэнэ. {formatDate(invite.expiresAt)} хүртэл нэг удаа ажиллана, дахин харагдахгүй.</p>
    <input className="input" value={invite.url} readOnly onFocus={event => event.target.select()} aria-label={`${invite.email} урилгын линк`} />
    <div className="access-well-actions">
      <button type="button" className="btn" onClick={copy}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied ? "Хуулсан" : "Линк хуулах"}</button>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Линкийг хаах"><X size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}

export default function SettingsView({ me, initialUsers }: { me: PublicUser; initialUsers: PublicUser[] }) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [name, setName] = useState(me.name);
  const [savedName, setSavedName] = useState(me.name);
  const [profileStatus, setProfileStatus] = useState<Status>(null);
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [passwordStatus, setPasswordStatus] = useState<Status>(null);
  const [users, setUsers] = useState(initialUsers);
  const [newUser, setNewUser] = useState<{ email: string; name: string; role: string; access: MenuKey[] }>({ email: "", name: "", role: "member", access: [] });
  const [usersStatus, setUsersStatus] = useState<Status>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const isAdmin = me.role === "admin";
  const myMenus = MENUS.filter(menu => isAdmin || me.access.includes(menu.key));

  async function run(key: string, action: () => Promise<void>, setStatus: (status: Status) => void) {
    setBusy(key);
    setStatus(null);
    try { await action(); } catch (error) { setStatus({ kind: "error", text: errorText(error) }); } finally { setBusy(null); }
  }

  const saveProfile = (event: FormEvent) => {
    event.preventDefault();
    void run("profile", async () => {
      const result = await call<{ name: string }>("/api/settings/profile", "PATCH", { name });
      setSavedName(result.name);
      setProfileStatus({ kind: "ok", text: "Нэр хадгалагдлаа." });
    }, setProfileStatus);
  };

  const changePassword = (event: FormEvent) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirm) return setPasswordStatus({ kind: "error", text: "Шинэ нууц үг таарахгүй байна." });
    void run("password", async () => {
      await call("/api/settings/password", "POST", passwords);
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setPasswordStatus({ kind: "ok", text: "Нууц үг солигдлоо." });
    }, setPasswordStatus);
  };

  const addUser = (event: FormEvent) => {
    event.preventDefault();
    void run("add", async () => {
      const result = await call<UsersResponse>("/api/settings/users", "POST", newUser);
      setUsers(result.users);
      setInvite(result.invite ?? null);
      setUsersStatus({ kind: "ok", text: `${newUser.email} нэмэгдлээ. Доорх урилгын линкийг илгээнэ үү.` });
      setNewUser({ email: "", name: "", role: "member", access: [] });
    }, setUsersStatus);
  };

  const patchUser = (key: string, body: Record<string, unknown>, message: string) => void run(key, async () => {
    const result = await call<UsersResponse>("/api/settings/users", "PATCH", body);
    setUsers(result.users);
    if (result.invite) setInvite(result.invite);
    setUsersStatus({ kind: "ok", text: message });
  }, setUsersStatus);

  const changeRole = (email: string, role: string) => patchUser(`role:${email}`, { email, role }, `${email}: эрх шинэчлэгдлээ.`);
  const changeAccess = (email: string, access: MenuKey[]) => {
    setUsers(current => current.map(user => (user.email === email ? { ...user, access } : user)));
    patchUser(`access:${email}`, { email, access }, `${email}: хандах цэс шинэчлэгдлээ.`);
  };
  const newInvite = (email: string) => patchUser(`invite:${email}`, { email, newInvite: true }, `${email}: шинэ урилгын линк үүслээ, өмнөх линк хүчингүй боллоо.`);
  const resetPassword = (email: string) => {
    if (!window.confirm(`${email} хэрэглэгчийн нууц үгийг шинэчлэх үү? Одоогийн нууц үг ажиллахаа больж, шинэ урилгын линк үүснэ.`)) return;
    patchUser(`reset:${email}`, { email, resetPassword: true }, `${email}: нууц үг шинэчлэгдлээ. Урилгын линкийг илгээнэ үү.`);
  };

  const removeUser = (email: string) => {
    if (!window.confirm(`${email} хэрэглэгчийг устгах уу?`)) return;
    void run(`delete:${email}`, async () => {
      const result = await call<UsersResponse>(`/api/settings/users?email=${encodeURIComponent(email)}`, "DELETE");
      setUsers(result.users);
      if (invite?.email === email) setInvite(null);
      setUsersStatus({ kind: "ok", text: `${email} устгагдлаа.` });
    }, setUsersStatus);
  };

  async function signOut() {
    setBusy("logout");
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.assign("/login");
  }

  const columns = 3 + MENUS.length;

  return <div className="app-shell">
    <TeamSidebar section="settings" open={mobileMenu} onClose={() => setMobileMenu(false)} />
    <main className="main-content acct" data-theme="cody-account">
      <header className="topbar">
        <div className="topbar-left">
          <button className="icon-button menu-button" onClick={() => setMobileMenu(true)} aria-label="Цэс нээх"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Cody</span><ArrowRight size={14} /><strong>Settings</strong></div>
        </div>
        <div className="topbar-actions">
          <span className="acct-who"><span className="acct-avatar" aria-hidden="true">{initial(savedName || me.email)}</span>{me.email}</span>
          <button type="button" className="btn btn--quiet" onClick={signOut} disabled={busy === "logout"} aria-busy={busy === "logout" || undefined}><LogOut size={14} aria-hidden="true" />Гарах</button>
        </div>
      </header>

      <div className="settings">
        <header className="settings-head">
          <h1>Settings</h1>
          <p>Өөрийн бүртгэл, нууц үг{isAdmin ? ", хэрэглэгчид болон тэдний хандах цэсийг" : "ээ"} эндээс удирдана.</p>
        </header>

        {isAdmin && <section className="settings-people" aria-labelledby="people-title">
          <div className="settings-people-head">
            <h2 id="people-title">Хэрэглэгч ба хандах эрх</h2>
            <p>Зөвхөн энд бүртгэгдсэн имэйлүүд нэвтэрнэ. Чагталсан цэс л тухайн хүнд харагдаж нээгдэнэ, админ бүх цэсийг харна. Шинэ хүнд урилгын линк илгээхэд тэр нууц үгээ өөрөө үүсгэнэ.</p>
          </div>

          <form id="add-user" onSubmit={addUser} hidden />
          <div className="access-scroll">
          <table className="access">
            <thead>
              <tr>
                <th scope="col">Хэрэглэгч</th>
                <th scope="col">Эрх</th>
                {MENUS.map(menu => <th key={menu.key} scope="col" className="access-menu">{menu.label}</th>)}
                <th scope="col" className="access-actions"><span className="visually-hidden">Үйлдэл</span></th>
              </tr>
            </thead>
            <tbody>
              {users.flatMap(user => {
                const self = user.email === me.email;
                const admin = user.role === "admin";
                const rows = [<tr key={user.email} className={self ? "is-self" : undefined}>
                  <td>
                    <div className="access-person">
                      <span className="acct-avatar" aria-hidden="true">{initial(user.name || user.email)}</span>
                      <div>
                        <strong>{user.name}{self && <em> (та)</em>}</strong>
                        <span>{user.email}</span>
                        {user.pending && <span className="access-pending">Урилга хүлээгдэж байна</span>}
                      </div>
                    </div>
                  </td>
                  <td className="access-role-cell">
                    <select className="input access-role" value={user.role} onChange={event => changeRole(user.email, event.target.value)} disabled={busy !== null || self} aria-label={`${user.email} эрх`}>
                      <option value="member">Хэрэглэгч</option>
                      <option value="admin">Админ</option>
                    </select>
                  </td>
                  {admin
                    ? <td className="access-all" colSpan={MENUS.length}>Бүх цэс</td>
                    : MENUS.map(menu => <td key={menu.key} className="access-menu">
                      <label className="access-check">
                        <input type="checkbox" className="check" checked={user.access.includes(menu.key)} disabled={busy !== null} onChange={() => changeAccess(user.email, toggle(user.access as MenuKey[], menu.key))} />
                        <span className="access-check-text">{menu.label}<span className="visually-hidden">, {user.email}</span></span>
                      </label>
                    </td>)}
                  <td className="access-actions">
                    {user.pending
                      ? <button type="button" className="icon-btn" onClick={() => newInvite(user.email)} disabled={busy !== null} aria-label={`${user.email}: шинэ урилгын линк`} title="Шинэ урилгын линк"><Link2 size={16} aria-hidden="true" /></button>
                      : <button type="button" className="icon-btn" onClick={() => resetPassword(user.email)} disabled={busy !== null || self} aria-label={`${user.email}: нууц үг шинэчлэх`} title="Нууц үг шинэчлэх"><KeyRound size={16} aria-hidden="true" /></button>}
                    <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeUser(user.email)} disabled={busy !== null || self} aria-label={`${user.email}: устгах`} title="Устгах"><Trash2 size={16} aria-hidden="true" /></button>
                  </td>
                </tr>];
                if (invite?.email === user.email) rows.push(<tr key={`${user.email}-invite`} className="access-invite"><td colSpan={columns}><InviteWell invite={invite} onClose={() => setInvite(null)} /></td></tr>);
                return rows;
              })}
            </tbody>
            <tfoot>
              <tr className="access-add-title">
                <td colSpan={columns}><h3 id="add-title">Хэрэглэгч нэмэх</h3></td>
              </tr>
              <tr aria-labelledby="add-title">
                <td>
                  <div className="access-add-fields">
                    <label className="field"><span>Имэйл</span><input className="input" form="add-user" type="email" name="email" inputMode="email" value={newUser.email} onChange={event => setNewUser({ ...newUser, email: event.target.value })} placeholder="name@cody.mn" required /></label>
                    <label className="field"><span>Нэр</span><input className="input" form="add-user" name="name" value={newUser.name} onChange={event => setNewUser({ ...newUser, name: event.target.value })} placeholder="Заавал биш" /></label>
                  </div>
                </td>
                <td className="access-role-cell">
                  <select className="input access-role" form="add-user" value={newUser.role} onChange={event => setNewUser({ ...newUser, role: event.target.value })} aria-label="Шинэ хэрэглэгчийн эрх">
                    <option value="member">Хэрэглэгч</option>
                    <option value="admin">Админ</option>
                  </select>
                </td>
                {newUser.role === "admin"
                  ? <td className="access-all" colSpan={MENUS.length}>Бүх цэс</td>
                  : MENUS.map(menu => <td key={menu.key} className="access-menu">
                    <label className="access-check">
                      <input type="checkbox" className="check" form="add-user" checked={newUser.access.includes(menu.key)} onChange={() => setNewUser({ ...newUser, access: toggle(newUser.access, menu.key) })} />
                      <span className="access-check-text">{menu.label}<span className="visually-hidden">, шинэ хэрэглэгч</span></span>
                    </label>
                  </td>)}
                <td className="access-actions" />
              </tr>
            </tfoot>
          </table>
          </div>

          <div className="settings-people-foot">
            <StatusLine status={usersStatus} />
            <button type="submit" form="add-user" className="btn" disabled={busy === "add"} aria-busy={busy === "add" || undefined}>{busy === "add" && <LoaderCircle size={14} className="spin" aria-hidden="true" />}Нэмээд линк үүсгэх</button>
          </div>
        </section>}

        <section className="settings-row" aria-labelledby="profile-title">
          <div className="settings-intro">
            <h2 id="profile-title">Миний бүртгэл</h2>
            <p>Нэвтрэх имэйл, харагдах нэр болон танд нээлттэй цэсүүд.</p>
          </div>
          <form className="settings-form" onSubmit={saveProfile}>
            <label className="field"><span>Имэйл</span><input className="input" value={me.email} readOnly /></label>
            <label className="field"><span>Нэр</span><input className="input" name="name" value={name} onChange={event => setName(event.target.value)} autoComplete="name" required /></label>
            <dl className="settings-facts">
              <dt>Эрх</dt><dd>{roleLabel(me.role)}</dd>
              <dt>Бүртгүүлсэн</dt><dd className="num">{formatDate(me.createdAt)}</dd>
              <dt>Хандах цэс</dt>
              <dd>{myMenus.length
                ? <ul className="settings-menu-links">{myMenus.map(menu => <li key={menu.key}><a href={menu.href}>{menu.label}</a></li>)}</ul>
                : "Танд одоогоор цэс нээгдээгүй байна. Админд хандана уу."}</dd>
            </dl>
            <div className="settings-form-foot">
              <StatusLine status={profileStatus} />
              <button type="submit" className="btn btn--quiet" disabled={busy === "profile" || !name.trim() || name.trim() === savedName} aria-busy={busy === "profile" || undefined}>{busy === "profile" && <LoaderCircle size={14} className="spin" aria-hidden="true" />}Нэр хадгалах</button>
            </div>
          </form>
        </section>

        <section className="settings-row" aria-labelledby="password-title">
          <div className="settings-intro">
            <h2 id="password-title">Нууц үг солих</h2>
            <p>Шинэ нууц үг дор хаяж 8 тэмдэгттэй байна.</p>
          </div>
          <form className="settings-form" onSubmit={changePassword}>
            <label className="field field--full"><span>Одоогийн нууц үг</span><input className="input" type="password" name="currentPassword" value={passwords.currentPassword} onChange={event => setPasswords({ ...passwords, currentPassword: event.target.value })} autoComplete="current-password" required /></label>
            <label className="field"><span>Шинэ нууц үг</span><input className="input" type="password" name="newPassword" value={passwords.newPassword} onChange={event => setPasswords({ ...passwords, newPassword: event.target.value })} autoComplete="new-password" minLength={8} required /></label>
            <label className="field"><span>Шинэ нууц үг давтах</span><input className="input" type="password" name="confirm" value={passwords.confirm} onChange={event => setPasswords({ ...passwords, confirm: event.target.value })} autoComplete="new-password" minLength={8} required /></label>
            <div className="settings-form-foot">
              <StatusLine status={passwordStatus} />
              <button type="submit" className="btn btn--quiet" disabled={busy === "password" || !passwords.currentPassword || !passwords.newPassword} aria-busy={busy === "password" || undefined}>{busy === "password" && <LoaderCircle size={14} className="spin" aria-hidden="true" />}Нууц үг солих</button>
            </div>
          </form>
        </section>

      </div>
    </main>
  </div>;
}
