import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  applyConnectionAction,
  applyLinkSharingAction,
  createConnectionRequest,
  deriveConsentState,
} from "../shared/consent.js";
import { validateSafeProfileInput } from "../shared/profile-safety.js";
import { hashPassword, normalizeUsername, verifyPassword } from "./auth.js";

const SEED_MEMBERS = [
  {
    id: "member-maya",
    username: "maya",
    displayName: "Maya R.",
    studyFocus: "Distributed Systems & Rust",
    bio: "Looking for accountability partners for weekly systems design walkthroughs and paper reading.",
    interests: ["Systems", "Rust", "Consensus", "Algorithms"],
    availability: "Weeknights 7–9 PM IST",
  },
  {
    id: "member-arjun",
    username: "arjun",
    displayName: "Arjun K.",
    studyFocus: "Applied ML & Linear Algebra",
    bio: "Working through matrix calculus and PyTorch fundamentals; happy to co-study quietly or review proofs.",
    interests: ["Machine Learning", "Linear Algebra", "Python", "Math"],
    availability: "Mornings & Weekends",
  },
  {
    id: "member-priya",
    username: "priya",
    displayName: "Priya S.",
    studyFocus: "Full-Stack TypeScript & Security",
    bio: "Preparing for security engineering interviews and building small open-source web tools.",
    interests: ["Web Security", "TypeScript", "Databases", "Testing"],
    availability: "Tue/Thu Evenings",
  },
];

function rowToMember(row) {
  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    studyFocus: row.study_focus,
    bio: row.bio,
    interests: JSON.parse(row.interests_json || "[]"),
    availability: row.availability,
    createdAt: row.created_at,
  };
}

function rowToConnection(row) {
  if (!row) return null;
  const record = {
    id: row.id,
    memberAId: row.member_a_id,
    memberBId: row.member_b_id,
    requestedBy: row.requested_by,
    approvedByA: Boolean(row.approved_by_a),
    approvedByB: Boolean(row.approved_by_b),
    linkSharingApprovedByA: Boolean(row.link_sharing_approved_by_a),
    linkSharingApprovedByB: Boolean(row.link_sharing_approved_by_b),
    status: row.status,
    updatedAt: row.updated_at,
  };
  return {
    ...record,
    consent: deriveConsentState(record),
  };
}

export function createPremaDb(dbPath = path.resolve("data", "prema-connect.sqlite")) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      study_focus TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      interests_json TEXT NOT NULL DEFAULT '[]',
      availability TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS accounts (
      username TEXT PRIMARY KEY,
      member_id TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      member_a_id TEXT NOT NULL,
      member_b_id TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      approved_by_a INTEGER NOT NULL DEFAULT 0,
      approved_by_b INTEGER NOT NULL DEFAULT 0,
      link_sharing_approved_by_a INTEGER NOT NULL DEFAULT 0,
      link_sharing_approved_by_b INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(member_a_id, member_b_id)
    );
  `);

  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM members").get();
  if (countRow.cnt === 0) {
    const insertMember = db.prepare(`
      INSERT INTO members (id, display_name, study_focus, bio, interests_json, availability, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const m of SEED_MEMBERS) {
      insertMember.run(
        m.id,
        m.displayName,
        m.studyFocus,
        m.bio,
        JSON.stringify(m.interests),
        m.availability,
        now
      );
    }
  }

  const accCountRow = db.prepare("SELECT COUNT(*) AS cnt FROM accounts").get();
  if (accCountRow.cnt === 0) {
    const insertAccount = db.prepare(`
      INSERT OR IGNORE INTO accounts (username, member_id, password_hash, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    const demoHash = hashPassword("prema-demo-pass");
    for (const m of SEED_MEMBERS) {
      if (db.prepare("SELECT 1 FROM members WHERE id = ?").get(m.id)) {
        insertAccount.run(m.username, m.id, demoHash, now);
      }
    }
  }

  return {
    close() {
      db.close();
    },

    registerAccount({ username, password, ...profileInput }) {
      const normalized = normalizeUsername(username);
      const existingAcc = db
        .prepare("SELECT 1 FROM accounts WHERE username = ?")
        .get(normalized);
      if (existingAcc) {
        const err = new Error("Username is already taken.");
        err.statusCode = 409;
        throw err;
      }
      const passwordHash = hashPassword(password);
      const safe = validateSafeProfileInput(profileInput);
      const id = `member-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO members (id, display_name, study_focus, bio, interests_json, availability, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        safe.displayName,
        safe.studyFocus,
        safe.bio,
        JSON.stringify(safe.interests),
        safe.availability,
        now
      );
      db.prepare(`
        INSERT INTO accounts (username, member_id, password_hash, created_at)
        VALUES (?, ?, ?, ?)
      `).run(normalized, id, passwordHash, now);

      return this.getMember(id);
    },

    authenticateAccount({ username, password }) {
      const normalized = normalizeUsername(username);
      const row = db
        .prepare("SELECT member_id, password_hash FROM accounts WHERE username = ?")
        .get(normalized);
      if (!row || !verifyPassword(password, row.password_hash)) {
        const err = new Error("Invalid username or password.");
        err.statusCode = 401;
        throw err;
      }
      return this.getMember(row.member_id);
    },

    listMembers() {
      const rows = db.prepare("SELECT * FROM members ORDER BY created_at ASC, display_name ASC").all();
      return rows.map(rowToMember);
    },

    getMember(id) {
      const row = db.prepare("SELECT * FROM members WHERE id = ?").get(id);
      return rowToMember(row);
    },

    createMember(input) {
      const safe = validateSafeProfileInput(input);
      const id = `member-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO members (id, display_name, study_focus, bio, interests_json, availability, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        safe.displayName,
        safe.studyFocus,
        safe.bio,
        JSON.stringify(safe.interests),
        safe.availability,
        now
      );
      return this.getMember(id);
    },

    updateMember(id, input) {
      const existing = this.getMember(id);
      if (!existing) {
        const err = new Error("Member not found.");
        err.statusCode = 404;
        throw err;
      }
      const safe = validateSafeProfileInput(input);
      db.prepare(`
        UPDATE members
        SET display_name = ?, study_focus = ?, bio = ?, interests_json = ?, availability = ?
        WHERE id = ?
      `).run(
        safe.displayName,
        safe.studyFocus,
        safe.bio,
        JSON.stringify(safe.interests),
        safe.availability,
        id
      );
      return this.getMember(id);
    },

    listConnectionsForMember(memberId) {
      const rows = db
        .prepare("SELECT * FROM connections WHERE member_a_id = ? OR member_b_id = ? ORDER BY updated_at DESC")
        .all(memberId, memberId);
      return rows.map(rowToConnection);
    },

    getConnection(id) {
      const row = db.prepare("SELECT * FROM connections WHERE id = ?").get(id);
      return rowToConnection(row);
    },

    requestConnection({ requesterId, targetId }) {
      if (!this.getMember(requesterId) || !this.getMember(targetId)) {
        const err = new Error("Both requester and target members must exist.");
        err.statusCode = 404;
        throw err;
      }
      const [memberAId, memberBId] =
        requesterId < targetId ? [requesterId, targetId] : [targetId, requesterId];

      const existingRow = db
        .prepare("SELECT * FROM connections WHERE member_a_id = ? AND member_b_id = ?")
        .get(memberAId, memberBId);

      if (existingRow) {
        const existing = rowToConnection(existingRow);
        if (existing.status === "connected" || existing.status === "pending") {
          return existing;
        }
        const reopened = applyConnectionAction(existing, requesterId, "approve");
        this._saveConnection(reopened);
        return this.getConnection(reopened.id);
      }

      const created = createConnectionRequest({
        id: `conn-${crypto.randomUUID().slice(0, 8)}`,
        requesterId,
        targetId,
      });
      db.prepare(`
        INSERT INTO connections (
          id, member_a_id, member_b_id, requested_by,
          approved_by_a, approved_by_b,
          link_sharing_approved_by_a, link_sharing_approved_by_b,
          status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        created.id,
        created.memberAId,
        created.memberBId,
        created.requestedBy,
        created.approvedByA ? 1 : 0,
        created.approvedByB ? 1 : 0,
        0,
        0,
        created.status,
        created.updatedAt
      );
      return this.getConnection(created.id);
    },

    actOnConnection(connectionId, { actorId, action }) {
      const existing = this.getConnection(connectionId);
      if (!existing) {
        const err = new Error("Connection not found.");
        err.statusCode = 404;
        throw err;
      }
      const updated = applyConnectionAction(existing, actorId, action);
      this._saveConnection(updated);
      return this.getConnection(connectionId);
    },

    actOnLinkSharing(connectionId, { actorId, action }) {
      const existing = this.getConnection(connectionId);
      if (!existing) {
        const err = new Error("Connection not found.");
        err.statusCode = 404;
        throw err;
      }
      const updated = applyLinkSharingAction(existing, actorId, action);
      this._saveConnection(updated);
      return this.getConnection(connectionId);
    },

    _saveConnection(conn) {
      db.prepare(`
        UPDATE connections
        SET requested_by = ?,
            approved_by_a = ?,
            approved_by_b = ?,
            link_sharing_approved_by_a = ?,
            link_sharing_approved_by_b = ?,
            status = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        conn.requestedBy,
        conn.approvedByA ? 1 : 0,
        conn.approvedByB ? 1 : 0,
        conn.linkSharingApprovedByA ? 1 : 0,
        conn.linkSharingApprovedByB ? 1 : 0,
        conn.status,
        conn.updatedAt,
        conn.id
      );
    },
  };
}
