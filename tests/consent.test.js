import test from "node:test";
import assert from "node:assert/strict";
import {
  applyConnectionAction,
  applyLinkSharingAction,
  CONNECTION_STATUS,
  createConnectionRequest,
  deriveConsentState,
} from "../shared/consent.js";

test("connection requires mutual approval before becoming connected", () => {
  const req = createConnectionRequest({
    id: "conn-1",
    requesterId: "member-b",
    targetId: "member-a",
  });
  assert.equal(req.memberAId, "member-a");
  assert.equal(req.memberBId, "member-b");
  assert.equal(req.status, CONNECTION_STATUS.PENDING);
  assert.equal(deriveConsentState(req).isConnected, false);

  assert.throws(
    () => applyLinkSharingAction(req, "member-a", "approve"),
    /Both members must approve the connection/
  );

  const connected = applyConnectionAction(req, "member-a", "approve");
  assert.equal(connected.status, CONNECTION_STATUS.CONNECTED);
  const state = deriveConsentState(connected);
  assert.equal(state.isConnected, true);
  assert.equal(state.mutualLinkSharingApproved, false);
  assert.equal(state.socialLinksStored, false);
  assert.equal(state.socialLinksDisclosed, false);
});

test("link sharing requires separate mutual approval and can be withdrawn anytime", () => {
  const req = createConnectionRequest({
    id: "conn-2",
    requesterId: "member-a",
    targetId: "member-b",
  });
  const connected = applyConnectionAction(req, "member-b", "approve");

  const oneSide = applyLinkSharingAction(connected, "member-a", "approve");
  assert.equal(deriveConsentState(oneSide).linkSharingApprovedByA, true);
  assert.equal(deriveConsentState(oneSide).linkSharingApprovedByB, false);
  assert.equal(deriveConsentState(oneSide).mutualLinkSharingApproved, false);

  const bothSides = applyLinkSharingAction(oneSide, "member-b", "approve");
  assert.equal(deriveConsentState(bothSides).mutualLinkSharingApproved, true);

  const withdrawnLink = applyLinkSharingAction(bothSides, "member-a", "withdraw");
  assert.equal(deriveConsentState(withdrawnLink).isConnected, true);
  assert.equal(deriveConsentState(withdrawnLink).linkSharingApprovedByA, false);
  assert.equal(deriveConsentState(withdrawnLink).linkSharingApprovedByB, true);
  assert.equal(deriveConsentState(withdrawnLink).mutualLinkSharingApproved, false);
});

test("withdrawing connection resets both link-sharing flags", () => {
  const req = createConnectionRequest({
    id: "conn-3",
    requesterId: "member-a",
    targetId: "member-b",
  });
  const connected = applyConnectionAction(req, "member-b", "approve");
  const linkA = applyLinkSharingAction(connected, "member-a", "approve");
  const linkBoth = applyLinkSharingAction(linkA, "member-b", "approve");

  const severed = applyConnectionAction(linkBoth, "member-b", "withdraw");
  assert.equal(severed.status, CONNECTION_STATUS.WITHDRAWN);
  assert.equal(severed.linkSharingApprovedByA, false);
  assert.equal(severed.linkSharingApprovedByB, false);
  assert.equal(deriveConsentState(severed).mutualLinkSharingApproved, false);
});
