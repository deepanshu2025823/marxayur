/**
 * Permission catalogue. Keys are "<module>.<action>".
 * Seeded into the Permission table; Super Admin can toggle any of them per role or per user.
 * `permissions.manage` is hard-reserved for SUPER_ADMIN and is never grantable.
 */

export type ModuleDef = { key: string; label: string; group: string; actions: string[] };

export const ACTION_LABELS: Record<string, string> = {
  view: "View",
  view_own: "View own (assigned)",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  confirm: "Confirm",
  reschedule: "Reschedule",
  cancel: "Cancel & approve cancellations",
  request_cancel: "Request a cancellation",
  reschedule_anytime: "Reschedule within 24 hours",
  complete: "Complete",
  assign_doctor: "Assign Doctor",
  update_status: "Update Status",
  manage: "Manage Settings",
  export: "Export / Download",
  send: "Send",
  view_payment: "See payment info",
  view_notes: "See customer notes (health details)",
};

export const MODULES: ModuleDef[] = [
  // Operations
  { key: "dashboard", label: "Dashboard", group: "Operations", actions: ["view"] },
  {
    key: "bookings",
    label: "Bookings",
    group: "Operations",
    actions: ["view", "view_own", "create", "edit", "delete", "confirm", "reschedule", "reschedule_anytime", "cancel", "request_cancel", "complete", "assign_doctor", "update_status", "export", "view_payment", "view_notes"],
  },
  { key: "calendar", label: "Calendar", group: "Operations", actions: ["view"] },
  { key: "customers", label: "Customers", group: "Operations", actions: ["view", "create", "edit", "delete", "export"] },
  { key: "payments", label: "Payments", group: "Operations", actions: ["view", "create", "edit", "delete", "export"] },
  { key: "promos", label: "Promo Codes", group: "Operations", actions: ["view", "create", "edit", "delete"] },
  { key: "services", label: "Services & Pricing", group: "Operations", actions: ["view", "create", "edit", "delete"] },
  { key: "schedule", label: "Working Hours & Blocked Time", group: "Operations", actions: ["view", "manage"] },
  { key: "reports", label: "Reports", group: "Operations", actions: ["view", "export"] },
  { key: "notifications", label: "Notifications", group: "Operations", actions: ["view", "manage", "send"] },
  { key: "enquiries", label: "Enquiries", group: "Operations", actions: ["view", "edit", "delete", "export"] },
  { key: "subscribers", label: "Subscribers", group: "Operations", actions: ["view", "delete", "export"] },
  // Website / CMS
  { key: "pages", label: "Pages", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "posts", label: "Blog Posts", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "categories", label: "Blog Categories", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "specialities", label: "Specialities", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "team", label: "Team", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "locations", label: "Clinics / Locations", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "testimonials", label: "Testimonials", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "gallery", label: "Gallery", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "menus", label: "Menus & Navigation", group: "Website", actions: ["view", "create", "edit", "delete"] },
  { key: "media", label: "Media Library", group: "Website", actions: ["view", "create", "delete"] },
  { key: "seo", label: "SEO", group: "Website", actions: ["view", "edit"] },
  { key: "redirects", label: "Redirects", group: "Website", actions: ["view", "manage"] },
  // System
  { key: "users", label: "Users & Staff", group: "System", actions: ["view", "create", "edit", "delete"] },
  { key: "roles", label: "Roles", group: "System", actions: ["view"] },
  { key: "audit", label: "Audit Log", group: "System", actions: ["view", "export"] },
  { key: "settings", label: "Site Settings", group: "System", actions: ["view", "manage"] },
];

export const ALL_PERMISSIONS = MODULES.flatMap((m) =>
  m.actions.map((a) => ({ key: `${m.key}.${a}`, module: m.key, action: a, label: `${m.label}: ${ACTION_LABELS[a] ?? a}` })),
);

export type PermissionKey = string;

const all = ALL_PERMISSIONS.map((p) => p.key);
const cms = ["pages", "posts", "categories", "specialities", "team", "locations", "testimonials", "gallery", "menus", "media"];

export const DEFAULT_ROLES: { key: string; name: string; level: number; description: string; perms: string[] }[] = [
  { key: "SUPER_ADMIN", name: "Super Admin", level: 100, description: "Full system and permission control.", perms: all },
  {
    key: "ADMIN",
    name: "Admin",
    level: 80,
    description: "Runs bookings for every branch. Cannot manage users, permissions or whole packages.",
    perms: all.filter((k) => k !== "bookings.view_own" && k !== "bookings.request_cancel" && k !== "bookings.delete" && k !== "bookings.view_notes" && !k.startsWith("users.") && !k.startsWith("roles.")),
  },
  {
    key: "RECEPTIONIST",
    name: "Receptionist",
    level: 50,
    description: "Front desk for one branch. Requests cancellations; an Admin approves them.",
    perms: [
      "dashboard.view",
      "bookings.view", "bookings.create", "bookings.edit", "bookings.confirm", "bookings.reschedule", "bookings.request_cancel",
      "bookings.update_status", "bookings.assign_doctor", "bookings.view_payment",
      "calendar.view",
      "customers.view", "customers.create", "customers.edit",
      "payments.view", "payments.create",
      "notifications.send",
      "enquiries.view", "enquiries.edit",
    ],
  },
  {
    key: "STAFF",
    name: "Staff / Operations",
    level: 30,
    description: "View assigned bookings & schedules; update permitted details.",
    perms: ["bookings.view_own", "bookings.update_status", "calendar.view"],
  },
  {
    key: "DOCTOR",
    name: "Doctor",
    level: 20,
    description: "Read-only access to own assigned bookings (Doctor Panel), including the client's health notes.",
    perms: ["bookings.view_own", "bookings.view_notes"],
  },
];

export const CMS_MODULES = cms;

/** Permissions that only Super Admin may hold — never grantable. */
export const RESERVED = new Set<string>(["permissions.manage"]);
