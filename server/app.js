import fs from "node:fs";
import path from "node:path";
import express from "express";
import { clearSessionCookie, getSessionMemberId, setSessionCookie } from "./auth.js";

export function createApp({ db, distDir = path.resolve("dist") } = {}) {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  function requireAuth(req, res, next) {
    const memberId = getSessionMemberId(req);
    if (!memberId) {
      return res.status(401).json({ error: "Authentication required. Please sign in." });
    }
    const member = db.getMember(memberId);
    if (!member) {
      clearSessionCookie(res);
      return res.status(401).json({ error: "Session is no longer valid. Please sign in again." });
    }
    req.sessionMember = member;
    return next();
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "prema-connect",
      mode: "local-sqlite",
      privacy: {
        socialLinksStored: false,
        socialLinksDisclosed: false,
        privateConversationsAccessed: false,
      },
    });
  });

  app.get("/manus-routes.json", (_req, res) => {
    res.json({
      routes: [{ path: "/", title: "Prema Connect" }],
    });
  });

  app.get("/api/auth/me", (req, res) => {
    const memberId = getSessionMemberId(req);
    if (!memberId) {
      return res.json({ member: null });
    }
    const member = db.getMember(memberId);
    if (!member) {
      clearSessionCookie(res);
      return res.json({ member: null });
    }
    return res.json({ member });
  });

  app.post("/api/auth/register", (req, res) => {
    try {
      const member = db.registerAccount(req.body || {});
      setSessionCookie(res, member.id);
      res.status(201).json({ member });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    try {
      const member = db.authenticateAccount(req.body || {});
      setSessionCookie(res, member.id);
      res.json({ member });
    } catch (err) {
      res.status(err.statusCode || 401).json({ error: err.message });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get("/api/members", requireAuth, (_req, res) => {
    res.json({ members: db.listMembers() });
  });

  app.put("/api/members/:id", requireAuth, (req, res) => {
    if (req.sessionMember.id !== req.params.id) {
      return res.status(403).json({ error: "You can only edit your own profile." });
    }
    try {
      const member = db.updateMember(req.params.id, req.body);
      return res.json({ member });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.get("/api/connections", requireAuth, (req, res) => {
    const memberId = req.sessionMember.id;
    const membersById = new Map(db.listMembers().map((m) => [m.id, m]));
    const connections = db.listConnectionsForMember(memberId).map((conn) => {
      const peerId = conn.memberAId === memberId ? conn.memberBId : conn.memberAId;
      return {
        ...conn,
        peer: membersById.get(peerId) || null,
      };
    });
    return res.json({ connections });
  });

  app.post("/api/connections/request", requireAuth, (req, res) => {
    try {
      const { targetId } = req.body || {};
      const connection = db.requestConnection({
        requesterId: req.sessionMember.id,
        targetId,
      });
      res.status(201).json({ connection });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post("/api/connections/:id/action", requireAuth, (req, res) => {
    try {
      const { action } = req.body || {};
      const connection = db.actOnConnection(req.params.id, {
        actorId: req.sessionMember.id,
        action,
      });
      res.json({ connection });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post("/api/connections/:id/link-sharing", requireAuth, (req, res) => {
    try {
      const { action } = req.body || {};
      const connection = db.actOnLinkSharing(req.params.id, {
        actorId: req.sessionMember.id,
        action,
      });
      res.json({ connection });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)|\/manus-routes\.json$).*/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  return app;
}
