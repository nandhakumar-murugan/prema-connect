import { useEffect, useMemo, useState } from "react";
import { api } from "./api.js";

function StatusBadge({ status, mutualLink }) {
  if (mutualLink) {
    return <span className="badge badge-teal">Mutual Link-Sharing Approved</span>;
  }
  const map = {
    connected: ["badge-green", "Connected (Mutual)"],
    pending: ["badge-amber", "Pending Mutual Approval"],
    declined: ["badge-muted", "Declined"],
    withdrawn: ["badge-muted", "Withdrawn"],
  };
  const [cls, label] = map[status] || ["badge-muted", status];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export default function App() {
  const [activeMember, setActiveMember] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [registerForm, setRegisterForm] = useState({
    username: "",
    password: "",
    displayName: "",
    studyFocus: "",
    bio: "",
    interestsText: "",
    availability: "Flexible study hours",
  });

  const [members, setMembers] = useState([]);
  const [connections, setConnections] = useState([]);
  const [health, setHealth] = useState(null);
  const [tab, setTab] = useState("discover");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: "",
    studyFocus: "",
    bio: "",
    interestsText: "",
    availability: "",
  });

  async function refreshSessionAndData() {
    const [healthRes, meRes] = await Promise.all([api.getHealth(), api.getMe()]);
    setHealth(healthRes);
    setActiveMember(meRes.member);
    setAuthChecked(true);

    if (meRes.member) {
      const [membersRes, connRes] = await Promise.all([
        api.listMembers(),
        api.listConnections(),
      ]);
      setMembers(membersRes.members);
      setConnections(connRes.connections);
    } else {
      setMembers([]);
      setConnections([]);
    }
  }

  useEffect(() => {
    refreshSessionAndData().catch((e) => {
      setError(e.message);
      setAuthChecked(true);
    });
  }, []);

  useEffect(() => {
    if (!activeMember) return;
    setProfileForm({
      displayName: activeMember.displayName,
      studyFocus: activeMember.studyFocus,
      bio: activeMember.bio,
      interestsText: activeMember.interests.join(", "),
      availability: activeMember.availability,
    });
  }, [activeMember]);

  const connectionsByPeerId = useMemo(() => {
    const map = new Map();
    for (const c of connections) {
      if (c.peer) map.set(c.peer.id, c);
    }
    return map;
  }, [connections]);

  async function runAction(fn, successMsg) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    await runAction(async () => {
      await api.login(loginForm.username, loginForm.password);
      await refreshSessionAndData();
    }, "Signed in.");
  }

  async function handleRegister(e) {
    e.preventDefault();
    await runAction(async () => {
      await api.register({
        username: registerForm.username,
        password: registerForm.password,
        displayName: registerForm.displayName,
        studyFocus: registerForm.studyFocus,
        bio: registerForm.bio,
        interests: registerForm.interestsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        availability: registerForm.availability,
      });
      await refreshSessionAndData();
    }, "Account created and signed in.");
  }

  async function handleLogout() {
    await runAction(async () => {
      await api.logout();
      setTab("discover");
      await refreshSessionAndData();
    }, "Signed out.");
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!activeMember) return;
    await runAction(async () => {
      await api.updateMember(activeMember.id, {
        displayName: profileForm.displayName,
        studyFocus: profileForm.studyFocus,
        bio: profileForm.bio,
        interests: profileForm.interestsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        availability: profileForm.availability,
      });
      await refreshSessionAndData();
    }, "Updated safe member profile.");
  }

  const peers = activeMember
    ? members.filter((m) => m.id !== activeMember.id)
    : [];

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <div className="brand-row">
            <h1>Prema Connect</h1>
            <span className="pill">Independent Prototype</span>
          </div>
          <p className="subtitle">
            Mutual-consent peer discovery · Zero social-link storage · Zero private conversation access
          </p>
        </div>

        {activeMember && (
          <div className="switcher">
            <span className="signed-in-label">
              Signed in as <strong>{activeMember.displayName}</strong>
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={handleLogout}
            >
              Sign Out
            </button>
          </div>
        )}
      </header>

      <section className="privacy-banner" aria-label="Privacy guarantees">
        <strong>Privacy Guarantees Active:</strong>{" "}
        {health
          ? `socialLinksStored=${String(health.privacy.socialLinksStored)}, socialLinksDisclosed=${String(
              health.privacy.socialLinksDisclosed
            )}, privateConversationsAccessed=${String(health.privacy.privateConversationsAccessed)}`
          : "Checking privacy invariants..."}
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert alert-ok" role="status">
          {notice}
        </div>
      )}

      {!authChecked ? (
        <div className="empty">Checking session...</div>
      ) : !activeMember ? (
        <section className="card auth-card">
          <div className="tabs">
            <button
              type="button"
              className={authMode === "login" ? "tab active" : "tab"}
              onClick={() => {
                setError("");
                setAuthMode("login");
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={authMode === "register" ? "tab active" : "tab"}
              onClick={() => {
                setError("");
                setAuthMode("register");
              }}
            >
              Create Account
            </button>
          </div>

          {authMode === "login" ? (
            <>
              <p className="muted-note">
                Sign in with your username and password. Local demo accounts (<code>maya</code>,{" "}
                <code>arjun</code>, <code>priya</code>) use password <code>prema-demo-pass</code>.
              </p>
              <div className="actions" style={{ marginBottom: "12px" }}>
                {["maya", "arjun", "priya"].map((u) => (
                  <button
                    key={u}
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setLoginForm({ username: u, password: "prema-demo-pass" })}
                  >
                    Fill {u}
                  </button>
                ))}
              </div>
              <form onSubmit={handleLogin} className="form">
                <label>
                  Username
                  <input
                    required
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    placeholder="e.g., maya"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    required
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    placeholder="Enter password"
                  />
                </label>
                <div className="actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    Sign In
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <p className="muted-note">
                Create a privacy-safe account (no email, phone, or social links collected).
              </p>
              <form onSubmit={handleRegister} className="form">
                <label>
                  Username (lowercase letters, numbers, - or _)
                  <input
                    required
                    value={registerForm.username}
                    onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })}
                    placeholder="e.g., kavya"
                  />
                </label>
                <label>
                  Password (min 6 characters)
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={registerForm.password}
                    onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                  />
                </label>
                <label>
                  Display Name
                  <input
                    required
                    value={registerForm.displayName}
                    onChange={(e) => setRegisterForm({ ...registerForm, displayName: e.target.value })}
                    placeholder="e.g., Kavya M."
                  />
                </label>
                <label>
                  Study Focus
                  <input
                    required
                    value={registerForm.studyFocus}
                    onChange={(e) => setRegisterForm({ ...registerForm, studyFocus: e.target.value })}
                    placeholder="e.g., Compilers & Type Systems"
                  />
                </label>
                <label>
                  Bio (no URLs, @handles, or private chats)
                  <textarea
                    rows={2}
                    value={registerForm.bio}
                    onChange={(e) => setRegisterForm({ ...registerForm, bio: e.target.value })}
                  />
                </label>
                <label>
                  Interests (comma-separated)
                  <input
                    value={registerForm.interestsText}
                    onChange={(e) => setRegisterForm({ ...registerForm, interestsText: e.target.value })}
                    placeholder="Systems, Algorithms"
                  />
                </label>
                <label>
                  Availability
                  <input
                    value={registerForm.availability}
                    onChange={(e) => setRegisterForm({ ...registerForm, availability: e.target.value })}
                  />
                </label>
                <div className="actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    Create Safe Account
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      ) : (
        <>
          <nav className="tabs" aria-label="Primary navigation">
            <button
              type="button"
              className={tab === "discover" ? "tab active" : "tab"}
              onClick={() => setTab("discover")}
            >
              Discover Peers ({peers.length})
            </button>
            <button
              type="button"
              className={tab === "connections" ? "tab active" : "tab"}
              onClick={() => setTab("connections")}
            >
              Connections &amp; Consent ({connections.length})
            </button>
            <button
              type="button"
              className={tab === "profile" ? "tab active" : "tab"}
              onClick={() => setTab("profile")}
            >
              My Safe Profile
            </button>
          </nav>

          {tab === "discover" && (
            <section className="grid">
              {peers.map((peer) => {
                const conn = connectionsByPeerId.get(peer.id);
                return (
                  <article key={peer.id} className="card">
                    <div className="card-head">
                      <div>
                        <h2>{peer.displayName}</h2>
                        <div className="focus">{peer.studyFocus}</div>
                      </div>
                      {conn && (
                        <StatusBadge
                          status={conn.status}
                          mutualLink={conn.consent?.mutualLinkSharingApproved}
                        />
                      )}
                    </div>
                    <p className="bio">{peer.bio || "No bio provided."}</p>
                    <div className="tags">
                      {peer.interests.map((tag) => (
                        <span key={tag} className="tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="meta">Availability: {peer.availability}</div>
                    <div className="actions">
                      {(!conn || conn.status === "declined" || conn.status === "withdrawn") && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              await api.requestConnection(peer.id);
                              await refreshSessionAndData();
                            }, `Connection request sent to ${peer.displayName}.`)
                          }
                        >
                          Request Connection
                        </button>
                      )}
                      {conn && conn.status === "pending" && conn.requestedBy !== activeMember.id && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await api.actOnConnection(conn.id, "approve");
                                await refreshSessionAndData();
                              }, `Approved connection with ${peer.displayName}.`)
                            }
                          >
                            Approve Connection
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await api.actOnConnection(conn.id, "decline");
                                await refreshSessionAndData();
                              }, `Declined request from ${peer.displayName}.`)
                            }
                          >
                            Decline
                          </button>
                        </>
                      )}
                      {conn && conn.status === "pending" && conn.requestedBy === activeMember.id && (
                        <span className="muted-note">Waiting for {peer.displayName} to approve</span>
                      )}
                      {conn && conn.status === "connected" && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setTab("connections")}
                        >
                          Manage Link-Sharing Consent
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {tab === "connections" && (
            <section className="stack">
              {connections.length === 0 && (
                <div className="empty">
                  No connections yet for {activeMember.displayName}. Visit Discover Peers to send a request.
                </div>
              )}
              {connections.map((conn) => {
                const isA = activeMember.id === conn.memberAId;
                const myLinkApproved = isA
                  ? conn.linkSharingApprovedByA
                  : conn.linkSharingApprovedByB;
                const peerLinkApproved = isA
                  ? conn.linkSharingApprovedByB
                  : conn.linkSharingApprovedByA;
                const peerName = conn.peer?.displayName || "Peer";

                return (
                  <article key={conn.id} className="card">
                    <div className="card-head">
                      <div>
                        <h2>{peerName}</h2>
                        <div className="focus">{conn.peer?.studyFocus}</div>
                      </div>
                      <StatusBadge
                        status={conn.status}
                        mutualLink={conn.consent?.mutualLinkSharingApproved}
                      />
                    </div>

                    <div className="consent-box">
                      <h3>Stage 1 · Mutual Connection</h3>
                      <p className="muted-note">
                        {conn.status === "connected"
                          ? `Both ${activeMember.displayName} and ${peerName} approved this connection.`
                          : conn.status === "pending"
                          ? conn.requestedBy === activeMember.id
                            ? `Waiting for ${peerName} to approve.`
                            : `${peerName} requested to connect with you.`
                          : `Connection is ${conn.status}.`}
                      </p>
                      <div className="actions">
                        {conn.status === "pending" && conn.requestedBy !== activeMember.id && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  await api.actOnConnection(conn.id, "approve");
                                  await refreshSessionAndData();
                                }, `Connected with ${peerName}.`)
                              }
                            >
                              Approve Connection
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  await api.actOnConnection(conn.id, "decline");
                                  await refreshSessionAndData();
                                }, `Declined connection with ${peerName}.`)
                              }
                            >
                              Decline
                            </button>
                          </>
                        )}
                        {(conn.status === "pending" || conn.status === "connected") && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await api.actOnConnection(conn.id, "withdraw");
                                await refreshSessionAndData();
                              }, `Withdrew connection with ${peerName} and revoked link-sharing consent.`)
                            }
                          >
                            Withdraw Connection
                          </button>
                        )}
                      </div>
                    </div>

                    {conn.status === "connected" && (
                      <div className="consent-box">
                        <h3>Stage 2 · Separate Withdrawable Link-Sharing Consent</h3>
                        <div className="flag-row">
                          <span>
                            Your approval:{" "}
                            <strong>{myLinkApproved ? "Approved" : "Not approved"}</strong>
                          </span>
                          <span>
                            {peerName}&apos;s approval:{" "}
                            <strong>{peerLinkApproved ? "Approved" : "Not approved"}</strong>
                          </span>
                          <span>
                            Mutual status:{" "}
                            <strong>
                              {conn.consent.mutualLinkSharingApproved
                                ? "Mutually Approved"
                                : "Not Mutual"}
                            </strong>
                          </span>
                        </div>
                        <p className="muted-note">
                          Even when mutually approved, this prototype collects, stores, and reveals no social-link values.
                        </p>
                        <div className="actions">
                          {!myLinkApproved ? (
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  await api.actOnLinkSharing(conn.id, "approve");
                                  await refreshSessionAndData();
                                }, `Approved link-sharing consent with ${peerName}.`)
                              }
                            >
                              Approve Link Sharing
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  await api.actOnLinkSharing(conn.id, "withdraw");
                                  await refreshSessionAndData();
                                }, `Withdrew link-sharing consent with ${peerName}.`)
                              }
                            >
                              Withdraw Link-Sharing Consent
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {tab === "profile" && (
            <section className="card">
              <div className="card-head">
                <h2>Edit {activeMember.displayName}</h2>
              </div>
              <p className="muted-note">
                Privacy guardrail: URLs, @handles, emails, phone numbers, and private conversation excerpts are automatically rejected.
              </p>
              <form onSubmit={handleSaveProfile} className="form">
                <label>
                  Display Name
                  <input
                    required
                    value={profileForm.displayName}
                    onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                  />
                </label>
                <label>
                  Study Focus
                  <input
                    required
                    value={profileForm.studyFocus}
                    onChange={(e) => setProfileForm({ ...profileForm, studyFocus: e.target.value })}
                  />
                </label>
                <label>
                  Bio (max 280 chars, no links or handles)
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                  />
                </label>
                <label>
                  Interests (comma-separated)
                  <input
                    value={profileForm.interestsText}
                    onChange={(e) => setProfileForm({ ...profileForm, interestsText: e.target.value })}
                  />
                </label>
                <label>
                  Availability
                  <input
                    value={profileForm.availability}
                    onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.value })}
                  />
                </label>
                <div className="actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    Save Safe Profile
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}
