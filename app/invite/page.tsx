import { MENU_KEYS } from "../lib/access";
import { userForInvite } from "../lib/auth-server";
import LoginForm from "../login/login-form";
import "../account.css";

export const dynamic = "force-dynamic";

// One-time link from Settings: the invited (or reset) user sets their own password here and is signed in.
export default async function InvitePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.slice(0, 200) : "";
  const user = await userForInvite(token).catch(() => null);

  if (!user) {
    return <main className="acct signin" data-theme="cody-account">
      <div className="signin-side">
        <a className="signin-mark" href="/login" aria-label="Cody, нэвтрэх хуудас"><img src="/cody-logo-ink.svg" alt="" width="112" height="44" /></a>
        <div className="signin-form">
          <h1>Линк хүчингүй байна</h1>
          <p className="signin-lead">Энэ урилгын линк ашиглагдсан, хугацаа нь дууссан (7 хоног) эсвэл шинэ линкээр солигдсон байна. Админаас шинэ линк авна уу.</p>
          <a className="btn btn--wide" href="/login">Нэвтрэх хуудас руу</a>
        </div>
        <p className="signin-foot">Cody B2C ажлын тайлан</p>
      </div>
      <aside className="signin-panel" aria-hidden="true">
        <p className="signin-title">Ажлын тайлан 2026</p>
      </aside>
    </main>;
  }
  return <LoginForm next="/" mode="invite" inviteToken={token} inviteEmail={user.email} inviteMenus={user.role === "admin" ? MENU_KEYS : user.access} />;
}
