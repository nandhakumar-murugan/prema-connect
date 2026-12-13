import test from "node:test";
import assert from "node:assert/strict";
import { validateSafeProfileInput } from "../shared/profile-safety.js";

test("accepts clean learner profile fields", () => {
  const safe = validateSafeProfileInput({
    displayName: "Kavya M.",
    studyFocus: "Compilers & Type Systems",
    bio: "Reading crafting interpreters and practicing OCaml.",
    interests: ["Compilers", "OCaml", "Algorithms"],
    availability: "Weekends",
  });
  assert.equal(safe.displayName, "Kavya M.");
  assert.deepEqual(safe.interests, ["Compilers", "OCaml", "Algorithms"]);
});

test("rejects social links, @handles, emails, phone numbers, and private conversation excerpts", () => {
  const badInputs = [
    { displayName: "Kavya", studyFocus: "ML", bio: "Find me at https://instagram.com/kavya" },
    { displayName: "Kavya", studyFocus: "ML", bio: "DM me @kavya_dev" },
    { displayName: "Kavya", studyFocus: "ML", bio: "Email kavya@example.com" },
    { displayName: "Kavya", studyFocus: "ML", bio: "Call +1 415 555 0199" },
    { displayName: "Kavya", studyFocus: "ML", bio: "Here is my private conversation log" },
    { displayName: "Kavya", studyFocus: "ML", socialLinks: { github: "x" } },
  ];

  for (const payload of badInputs) {
    assert.throws(() => validateSafeProfileInput(payload), /Privacy policy violation/);
  }
});
