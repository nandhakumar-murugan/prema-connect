import test from "node:test";
import assert from "node:assert/strict";
import { createPremaDb } from "../server/db.js";
import { createApp } from "../server/app.js";

async function startTestServer() {
  const db = createPremaDb(":memory:");
  const app = createApp({ db });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

function extractCookie(res) {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "Expected Set-Cookie header");
  return raw.split(";")[0];
}

test("health, manus-routes, auth enforcement, and mutual consent API flow", async () => {
  const ctx = await startTestServer();
  try {
    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.privacy.socialLinksStored, false);
    assert.equal(health.privacy.privateConversationsAccessed, false);

    const routesRes = await fetch(`${ctx.baseUrl}/manus-routes.json`);
    assert.equal(routesRes.status, 200);
    assert.deepEqual(await routesRes.json(), {
      routes: [{ path: "/", title: "Prema Connect" }],
    });

    // Unauthenticated access is rejected
    const unauthMembers = await fetch(`${ctx.baseUrl}/api/members`);
    assert.equal(unauthMembers.status, 401);
    const unauthConns = await fetch(`${ctx.baseUrl}/api/connections`);
    assert.equal(unauthConns.status, 401);

    // Registering with unsafe bio is rejected
    const badReg = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "badactor",
        password: "password123",
        displayName: "Bad Actor",
        studyFocus: "Testing",
        bio: "Reach me at https://x.com/bad",
      }),
    });
    assert.equal(badReg.status, 400);

    // Sign in as Maya and Arjun
    const mayaLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "maya", password: "prema-demo-pass" }),
    });
    assert.equal(mayaLogin.status, 200);
    const mayaCookie = extractCookie(mayaLogin);
    const { member: maya } = await mayaLogin.json();

    const arjunLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "arjun", password: "prema-demo-pass" }),
    });
    assert.equal(arjunLogin.status, 200);
    const arjunCookie = extractCookie(arjunLogin);
    const { member: arjun } = await arjunLogin.json();

    // Maya cannot edit Arjun's profile
    const forbiddenEdit = await fetch(`${ctx.baseUrl}/api/members/${arjun.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: mayaCookie },
      body: JSON.stringify({
        displayName: "Spoofed",
        studyFocus: "Testing",
      }),
    });
    assert.equal(forbiddenEdit.status, 403);

    // Maya requests connection with Arjun
    const reqRes = await fetch(`${ctx.baseUrl}/api/connections/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: mayaCookie },
      body: JSON.stringify({ targetId: arjun.id }),
    });
    assert.equal(reqRes.status, 201);
    const { connection: pending } = await reqRes.json();
    assert.equal(pending.status, "pending");

    // Arjun approves connection
    const approveRes = await fetch(`${ctx.baseUrl}/api/connections/${pending.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: arjunCookie },
      body: JSON.stringify({ action: "approve" }),
    });
    const { connection: connected } = await approveRes.json();
    assert.equal(connected.status, "connected");
    assert.equal(connected.consent.mutualLinkSharingApproved, false);

    // Separate link-sharing approval from both sides
    const ls1 = await fetch(`${ctx.baseUrl}/api/connections/${pending.id}/link-sharing`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: mayaCookie },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal((await ls1.json()).connection.consent.mutualLinkSharingApproved, false);

    const ls2 = await fetch(`${ctx.baseUrl}/api/connections/${pending.id}/link-sharing`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: arjunCookie },
      body: JSON.stringify({ action: "approve" }),
    });
    assert.equal((await ls2.json()).connection.consent.mutualLinkSharingApproved, true);

    // Maya withdraws link-sharing consent
    const lsWithdraw = await fetch(`${ctx.baseUrl}/api/connections/${pending.id}/link-sharing`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: mayaCookie },
      body: JSON.stringify({ action: "withdraw" }),
    });
    assert.equal((await lsWithdraw.json()).connection.consent.mutualLinkSharingApproved, false);

    assert.ok(maya.id !== arjun.id);
  } finally {
    await ctx.close();
  }
});
