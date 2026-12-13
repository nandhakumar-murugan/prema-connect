/**
 * Pure two-stage mutual consent state machine for Prema Connect.
 *
 * Stage 1: Mutual connection approval (both A and B must approve).
 * Stage 2: Separate withdrawable link-sharing approval (both A and B must approve
 *          independently while connected; either can withdraw at any time).
 *
 * This prototype never collects, stores, or reveals social-link values.
 */

export const CONNECTION_STATUS = {
  PENDING: "pending",
  CONNECTED: "connected",
  DECLINED: "declined",
  WITHDRAWN: "withdrawn",
};

/**
 * Compute derived consent flags for a connection record.
 */
export function deriveConsentState(record) {
  const isConnected =
    record.status === CONNECTION_STATUS.CONNECTED &&
    Boolean(record.approvedByA) &&
    Boolean(record.approvedByB);

  const linkSharingA = isConnected && Boolean(record.linkSharingApprovedByA);
  const linkSharingB = isConnected && Boolean(record.linkSharingApprovedByB);
  const mutualLinkSharing = linkSharingA && linkSharingB;

  return {
    isConnected,
    linkSharingApprovedByA: linkSharingA,
    linkSharingApprovedByB: linkSharingB,
    mutualLinkSharingApproved: mutualLinkSharing,
    socialLinksStored: false,
    socialLinksDisclosed: false,
  };
}

/**
 * Create a new connection request from requesterId to targetId.
 * Canonicalizes pair ordering so (A, B) and (B, A) map to one record.
 */
export function createConnectionRequest({ id, requesterId, targetId, now = new Date().toISOString() }) {
  if (!requesterId || !targetId) {
    throw new Error("Both requesterId and targetId are required.");
  }
  if (requesterId === targetId) {
    throw new Error("Cannot connect with yourself.");
  }

  const [memberAId, memberBId] =
    requesterId < targetId ? [requesterId, targetId] : [targetId, requesterId];

  const isRequesterA = requesterId === memberAId;

  return {
    id,
    memberAId,
    memberBId,
    requestedBy: requesterId,
    approvedByA: isRequesterA,
    approvedByB: !isRequesterA,
    linkSharingApprovedByA: false,
    linkSharingApprovedByB: false,
    status: CONNECTION_STATUS.PENDING,
    updatedAt: now,
  };
}

/**
 * Apply a connection-level action ('approve' | 'decline' | 'withdraw') by actorId.
 */
export function applyConnectionAction(record, actorId, action, now = new Date().toISOString()) {
  const isA = actorId === record.memberAId;
  const isB = actorId === record.memberBId;
  if (!isA && !isB) {
    throw new Error("Actor is not a member of this connection.");
  }

  const next = { ...record, updatedAt: now };

  if (action === "approve") {
    if (record.status === CONNECTION_STATUS.DECLINED || record.status === CONNECTION_STATUS.WITHDRAWN) {
      // Re-initiating after decline/withdraw resets to pending with only actor's approval
      next.requestedBy = actorId;
      next.approvedByA = isA;
      next.approvedByB = isB;
      next.linkSharingApprovedByA = false;
      next.linkSharingApprovedByB = false;
      next.status = CONNECTION_STATUS.PENDING;
      return next;
    }

    if (isA) next.approvedByA = true;
    if (isB) next.approvedByB = true;
    next.status =
      next.approvedByA && next.approvedByB
        ? CONNECTION_STATUS.CONNECTED
        : CONNECTION_STATUS.PENDING;
    return next;
  }

  if (action === "decline") {
    if (record.status !== CONNECTION_STATUS.PENDING) {
      throw new Error("Only pending requests can be declined.");
    }
    next.approvedByA = false;
    next.approvedByB = false;
    next.linkSharingApprovedByA = false;
    next.linkSharingApprovedByB = false;
    next.status = CONNECTION_STATUS.DECLINED;
    return next;
  }

  if (action === "withdraw") {
    if (isA) next.approvedByA = false;
    if (isB) next.approvedByB = false;
    // Withdrawing connection always revokes link-sharing consent on both sides
    next.linkSharingApprovedByA = false;
    next.linkSharingApprovedByB = false;
    next.status = CONNECTION_STATUS.WITHDRAWN;
    return next;
  }

  throw new Error(`Unsupported connection action: ${action}`);
}

/**
 * Apply a separate link-sharing consent action ('approve' | 'withdraw') by actorId.
 * Requires an active mutual connection.
 */
export function applyLinkSharingAction(record, actorId, action, now = new Date().toISOString()) {
  const isA = actorId === record.memberAId;
  const isB = actorId === record.memberBId;
  if (!isA && !isB) {
    throw new Error("Actor is not a member of this connection.");
  }

  const { isConnected } = deriveConsentState(record);
  if (!isConnected) {
    throw new Error("Both members must approve the connection before link-sharing consent can be set.");
  }

  if (action !== "approve" && action !== "withdraw") {
    throw new Error(`Unsupported link-sharing action: ${action}`);
  }

  const approved = action === "approve";
  return {
    ...record,
    linkSharingApprovedByA: isA ? approved : Boolean(record.linkSharingApprovedByA),
    linkSharingApprovedByB: isB ? approved : Boolean(record.linkSharingApprovedByB),
    updatedAt: now,
  };
}
