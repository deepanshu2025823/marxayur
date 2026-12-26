/*
 * Consent wording, shown on the site and stored word for word with each consent record (UK GDPR Art. 7 and Art. 9).
 * If the wording changes, new records store the new text; old records keep what the person actually agreed to.
 */
export const CONSENT = {
  terms: "I agree to the cancellation policy, the Terms & Conditions and the Privacy Policy.",
  health:
    "I give my explicit consent for Marx Ayur to use the health information I share (for example conditions, medicines, allergies, pregnancy or injuries) only to plan and deliver my treatment safely. I can withdraw this consent at any time.",
  marketing: "Yes, send me Ayurvedic tips and offers from Marx Ayur by email. I can unsubscribe at any time.",
} as const;

export type ConsentKind = keyof typeof CONSENT;
