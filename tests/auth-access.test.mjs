import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const { canAccessPath, homePath, normalizeAccess } = await load("../app/lib/access.ts");
const auth = await load("../app/lib/auth.ts");

const member = access => ({ role: "member", access });

test("members reach only the menus ticked for them, pages and APIs alike", () => {
  const customers = member(["customer-file"]);
  for (const path of ["/customer-file", "/customer-file/quotes/view", "/api/customer-sites", "/api/customer-quotes", "/settings", "/api/settings/profile"]) {
    assert.equal(canAccessPath(customers, path), true, path);
  }
  for (const path of ["/", "/clickup", "/dev/master", "/dev/all-project", "/api/clickup", "/api/clickup/dev", "/api/summarize", "/api/summarize/dev", "/api/unknown"]) {
    assert.equal(canAccessPath(customers, path), false, path);
  }
});

test("Dev.Master may read CX ClickUp data for its comparison; Dev.All project may not", () => {
  assert.equal(canAccessPath(member(["dev-master"]), "/api/clickup"), true);
  assert.equal(canAccessPath(member(["dev-master"]), "/api/summarize/comparison"), true);
  assert.equal(canAccessPath(member(["dev-all-project"]), "/api/clickup"), false);
  assert.equal(canAccessPath(member(["dev-all-project"]), "/api/clickup/dev"), true);
  assert.equal(canAccessPath(member(["dev-all-project"]), "/api/summarize/dev/all-project"), true);
  assert.equal(canAccessPath(member(["dev-all-project"]), "/api/summarize/dev"), false);
});

test("admins see everything; home is the first allowed menu, else Settings", () => {
  assert.equal(canAccessPath({ role: "admin", access: [] }, "/dev/master"), true);
  assert.equal(homePath(member(["dev-all-project", "customer-file"])), "/dev/all-project");
  assert.equal(homePath(member([])), "/settings");
  assert.deepEqual(normalizeAccess(["customer-file", "bogus", "cx"]), ["cx", "customer-file"]);
});

test("session tokens are signed and expire", async () => {
  const user = { email: "a@cody.mn", name: "A", role: "member" };
  const token = await auth.createSessionToken(user, "secret");
  assert.equal((await auth.readSessionToken(token, "secret")).email, "a@cody.mn");
  assert.equal(await auth.readSessionToken(token, "other-secret"), null);
  assert.equal(await auth.readSessionToken(`${token}x`, "secret"), null);
  assert.equal(await auth.readSessionToken(token, "secret", Date.now() + (auth.SESSION_MAX_AGE + 1) * 1000), null);
});

test("passwords hash with a salt and verify", async () => {
  const hash = await auth.hashPassword("correct horse");
  assert.notEqual(hash, await auth.hashPassword("correct horse"));
  assert.equal(await auth.verifyPassword("correct horse", hash), true);
  assert.equal(await auth.verifyPassword("wrong", hash), false);
  assert.equal(await auth.verifyPassword("anything", ""), false);
});

test("invite links store only a hash and return to same-origin paths only", async () => {
  const invite = await auth.createInvite();
  assert.equal(invite.hash, await auth.hashInviteToken(invite.token));
  assert.notEqual(invite.hash, invite.token);
  assert.equal(auth.safeReturnPath("//evil.example"), "/");
  assert.equal(auth.safeReturnPath("/customer-file?tab=1"), "/customer-file?tab=1");
});
