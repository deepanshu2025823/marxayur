/*
 * Health intake form (consultation form) the client fills in after booking.
 * The questions live here so the website form, the server check and the staff view all use the same list.
 * Answers are stored encrypted (see intake-server.ts) and only practitioners / Super Admins can read them.
 * When the clinic sends their own form, change the sections below and raise INTAKE_VERSION.
 */
export const INTAKE_VERSION = 1;

type Base = { key: string; label: string; hint?: string; required?: boolean };
export type IntakeField =
  | (Base & { type: "text" | "tel" | "date" | "textarea"; max?: number })
  | (Base & { type: "radio"; options: string[] })
  | (Base & { type: "checks"; options: string[] });
export type IntakeSection = { title: string; icon: string; intro?: string; fields: IntakeField[] };
export type IntakeAnswers = Record<string, string | string[]>;

export const NONE_OF_THESE = "None of these";

export const INTAKE_SECTIONS: IntakeSection[] = [
  {
    title: "About you",
    icon: "person",
    fields: [
      { key: "dob", label: "Date of birth", type: "date", required: true },
      { key: "guardian", label: "If you are under 18: name of your parent or guardian", type: "text", hint: "A parent or guardian must agree to treatment for anyone under 18.", max: 160 },
      { key: "gp", label: "GP name and surgery", type: "text", hint: "Optional. Only used if we need to check something with your doctor, and only with your permission.", max: 200 },
      { key: "emergencyName", label: "Emergency contact name", type: "text", required: true, max: 160 },
      { key: "emergencyPhone", label: "Emergency contact phone", type: "tel", required: true, max: 40 },
    ],
  },
  {
    title: "Your visit",
    icon: "spa",
    fields: [
      { key: "reason", label: "What would you like help with?", type: "textarea", required: true, max: 2000 },
      { key: "howLong", label: "How long have you had this?", type: "text", max: 200 },
      { key: "painAreas", label: "Any areas of pain, or areas we should avoid during treatment?", type: "textarea", max: 1000 },
    ],
  },
  {
    title: "Medical history",
    icon: "medical_information",
    intro: "Some treatments are not suitable with certain conditions. Please tick anything that applies to you now or in the past.",
    fields: [
      {
        key: "conditions",
        label: "Conditions",
        type: "checks",
        options: [
          "High blood pressure",
          "Low blood pressure",
          "Heart condition or pacemaker",
          "Diabetes",
          "Epilepsy or seizures",
          "Asthma or breathing problems",
          "Cancer (now or in the past)",
          "Blood clots, DVT or varicose veins",
          "Skin condition, rash or open wounds",
          "Arthritis or osteoporosis",
          "Back or neck problems",
          "Migraines or headaches",
          "Kidney or liver condition",
          "Thyroid condition",
          "Anxiety, depression or another mental health condition",
          "Infectious condition",
          "Surgery in the last 6 months",
          NONE_OF_THESE,
        ],
      },
      { key: "conditionDetails", label: "Details of anything ticked, and any other diagnosis", type: "textarea", max: 2000 },
      { key: "injuries", label: "Operations, injuries or fractures in the last 2 years", type: "textarea", max: 1000 },
    ],
  },
  {
    title: "Medicines and allergies",
    icon: "medication",
    fields: [
      { key: "medicines", label: "Medicines you take", type: "textarea", hint: "Include the pill, blood thinners, insulin and anything prescribed. Write “None” if you take none.", required: true, max: 1500 },
      { key: "supplements", label: "Herbal remedies or supplements", type: "textarea", max: 1000 },
      { key: "allergies", label: "Allergies", type: "textarea", hint: "For example oils, nuts, sesame, herbs, latex, fragrances or foods. Write “None” if you have none.", required: true, max: 1000 },
    ],
  },
  {
    title: "Pregnancy",
    icon: "pregnant_woman",
    fields: [{ key: "pregnancy", label: "Does any of these apply to you?", type: "radio", required: true, options: ["No", "I am pregnant", "I may be pregnant or am trying", "I am breastfeeding", "Not applicable"] }],
  },
  {
    title: "Lifestyle",
    icon: "self_improvement",
    intro: "These help your practitioner understand your constitution (Prakriti).",
    fields: [
      { key: "sleep", label: "Sleep", type: "radio", options: ["Good", "Light or broken", "Hard to fall asleep", "I sleep too much"] },
      { key: "digestion", label: "Digestion", type: "radio", options: ["Regular", "Constipation", "Loose or irregular", "Acidity or bloating"] },
      { key: "stress", label: "Stress level", type: "radio", options: ["Low", "Medium", "High"] },
      { key: "diet", label: "Diet", type: "radio", options: ["Vegetarian", "Vegan", "Non-vegetarian", "Other"] },
      { key: "previousAyurveda", label: "Have you had Ayurvedic treatment before?", type: "radio", options: ["Yes", "No"] },
      { key: "other", label: "Anything else your practitioner should know?", type: "textarea", max: 2000 },
    ],
  },
];

export const INTAKE_DECLARATION = "The information I have given is correct and complete to the best of my knowledge. I will tell the clinic if my health or medicines change before my treatment.";

export const ALL_FIELDS = INTAKE_SECTIONS.flatMap((s) => s.fields);

/** Age in whole years on a given day (yyyy-mm-dd strings). */
export function ageOn(dob: string, today: string) {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  if (!y || !ty) return null;
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Reads and checks the form. Returns the answers, or the errors per field. */
export function parseIntake(get: (k: string) => string, getAll: (k: string) => string[], today: string): { answers: IntakeAnswers; errors: Record<string, string> } {
  const answers: IntakeAnswers = {};
  const errors: Record<string, string> = {};
  for (const f of ALL_FIELDS) {
    if (f.type === "checks") {
      let v = getAll(f.key).filter((x) => f.options.includes(x));
      if (v.includes(NONE_OF_THESE) && v.length > 1) v = v.filter((x) => x !== NONE_OF_THESE);
      if (v.length) answers[f.key] = v;
      continue;
    }
    const v = get(f.key).trim();
    if (!v) {
      if (f.required) errors[f.key] = "Please answer this question";
      continue;
    }
    if (f.type === "radio" && !f.options.includes(v)) {
      errors[f.key] = "Please choose one of the options";
      continue;
    }
    const max = "max" in f && f.max ? f.max : 200;
    answers[f.key] = v.slice(0, max);
  }
  const dob = typeof answers.dob === "string" ? answers.dob : "";
  if (dob) {
    const age = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? ageOn(dob, today) : null;
    if (age == null || age < 0 || age > 120) errors.dob = "Please enter a valid date of birth";
    else if (age < 18 && !answers.guardian) errors.guardian = "Please give the name of your parent or guardian";
  }
  if (get("declaration") !== "on") errors.declaration = "Please confirm your answers are correct";
  if (get("healthConsent") !== "on") errors.healthConsent = "Please give your consent so we can use this information";
  return { answers, errors };
}

/** Questions and answers in form order, for the staff view. */
export function intakeRows(a: IntakeAnswers) {
  return INTAKE_SECTIONS.map((s) => ({
    title: s.title,
    icon: s.icon,
    rows: s.fields.map((f) => ({ key: f.key, label: f.label, value: Array.isArray(a[f.key]) ? (a[f.key] as string[]).join(", ") : ((a[f.key] as string) ?? "") })).filter((r) => r.value),
  })).filter((s) => s.rows.length);
}
