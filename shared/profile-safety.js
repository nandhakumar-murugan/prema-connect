/**
 * Strict profile safety & privacy validator for Prema Connect.
 *
 * Enforces:
 * - No social links, URLs, @handles, emails, or phone numbers
 * - No private conversation transcripts or chat logs
 * - Safe, bounded learner profile fields only
 */

const FORBIDDEN_PATTERNS = [
  {
    name: "URL or domain",
    regex: /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|org|net|io|me|dev|app|in|co|ai|gg|tv|ly)\b/i,
  },
  {
    name: "Social handle",
    regex: /(?:^|\s)@[a-z0-9_.-]{2,}/i,
  },
  {
    name: "Social platform reference",
    regex: /\b(?:instagram|insta|ig|twitter|x\.com|linkedin|discord|telegram|t\.me|whatsapp|snapchat|facebook|github\.com|tiktok)\b\s*[:/\-=@]/i,
  },
  {
    name: "Email address",
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  },
  {
    name: "Phone number",
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/,
  },
  {
    name: "Private conversation excerpt",
    regex: /\b(?:chat\s*transcript|private\s*conversation|dm\s*log|assistant\s*:\s*|user\s*:\s*)\b/i,
  },
];

const FORBIDDEN_KEYS = new Set([
  "socialLinks",
  "social_links",
  "instagram",
  "twitter",
  "linkedin",
  "discord",
  "telegram",
  "whatsapp",
  "email",
  "phone",
  "conversations",
  "chatHistory",
  "privateMessages",
]);

export function assertNoForbiddenText(value, fieldName) {
  if (typeof value !== "string") return;
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(value)) {
      throw new Error(
        `Privacy policy violation in "${fieldName}": ${rule.name} is not allowed. Prema Connect does not collect or store social links, contact info, or private conversations.`
      );
    }
  }
}

export function validateSafeProfileInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Profile payload must be a JSON object.");
  }

  for (const key of Object.keys(input)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new Error(
        `Privacy policy violation: field "${key}" is not permitted in Prema Connect.`
      );
    }
  }

  const displayName = String(input.displayName ?? "").trim();
  const studyFocus = String(input.studyFocus ?? "").trim();
  const bio = String(input.bio ?? "").trim();
  const availability = String(input.availability ?? "").trim();

  if (displayName.length < 2 || displayName.length > 60) {
    throw new Error("Display name must be between 2 and 60 characters.");
  }
  if (studyFocus.length < 2 || studyFocus.length > 100) {
    throw new Error("Study focus must be between 2 and 100 characters.");
  }
  if (bio.length > 280) {
    throw new Error("Bio must be 280 characters or fewer.");
  }
  if (availability.length > 80) {
    throw new Error("Availability must be 80 characters or fewer.");
  }

  const rawInterests = Array.isArray(input.interests) ? input.interests : [];
  const interests = rawInterests
    .map((item) => String(item ?? "").trim())
    .filter(Boolean)
    .slice(0, 8);

  assertNoForbiddenText(displayName, "displayName");
  assertNoForbiddenText(studyFocus, "studyFocus");
  assertNoForbiddenText(bio, "bio");
  assertNoForbiddenText(availability, "availability");
  for (const tag of interests) {
    if (tag.length > 32) {
      throw new Error("Each interest tag must be 32 characters or fewer.");
    }
    assertNoForbiddenText(tag, "interests");
  }

  return {
    displayName,
    studyFocus,
    bio,
    interests,
    availability: availability || "Flexible study hours",
  };
}
