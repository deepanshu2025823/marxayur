export type NavItem = { href: string; label: string; icon: string; perm: string | string[] };
export type NavGroup = { label: string; items: NavItem[] };

/** Admin sidebar. Items are hidden when the user lacks every listed permission. */
export const ADMIN_NAV: NavGroup[] = [
  {
    label: "Operations",
    items: [
      { href: "/admin/", label: "Dashboard", icon: "dashboard", perm: "dashboard.view" },
      { href: "/admin/bookings/", label: "Bookings", icon: "event_note", perm: ["bookings.view", "bookings.view_own"] },
      { href: "/admin/calendar/", label: "Calendar", icon: "calendar_month", perm: "calendar.view" },
      { href: "/admin/cancellations/", label: "Cancellations", icon: "event_busy", perm: ["bookings.cancel", "bookings.request_cancel"] },
      { href: "/admin/packages/", label: "Packages & Sessions", icon: "inventory_2", perm: "bookings.view" },
      { href: "/admin/package-plans/", label: "Package Plans", icon: "redeem", perm: "services.view" },
      { href: "/admin/customers/", label: "Customers", icon: "people", perm: "customers.view" },
      { href: "/admin/payments/", label: "Payments", icon: "payments", perm: "payments.view" },
      { href: "/admin/promos/", label: "Promo Codes", icon: "local_offer", perm: "promos.view" },
      { href: "/admin/services/", label: "Services & Pricing", icon: "spa", perm: "services.view" },
      { href: "/admin/team/", label: "Doctors & Team", icon: "badge", perm: "team.view" },
      { href: "/admin/schedule/", label: "Hours, Leave & Blocks", icon: "schedule", perm: "schedule.view" },
      { href: "/admin/reports/", label: "Reports", icon: "bar_chart", perm: "reports.view" },
      { href: "/admin/notifications/", label: "Notifications", icon: "notifications", perm: "notifications.view" },
      { href: "/admin/enquiries/", label: "Enquiries", icon: "mail", perm: "enquiries.view" },
      { href: "/admin/subscribers/", label: "Subscribers", icon: "mark_email_read", perm: "subscribers.view" },
    ],
  },
  {
    label: "Website",
    items: [
      { href: "/admin/pages/", label: "Pages", icon: "web", perm: "pages.view" },
      { href: "/admin/posts/", label: "Blog Posts", icon: "article", perm: "posts.view" },
      { href: "/admin/categories/", label: "Blog Categories", icon: "category", perm: "categories.view" },
      { href: "/admin/specialities/", label: "Specialities", icon: "healing", perm: "specialities.view" },
      { href: "/admin/locations/", label: "Clinics", icon: "location_on", perm: "locations.view" },
      { href: "/admin/testimonials/", label: "Testimonials", icon: "reviews", perm: "testimonials.view" },
      { href: "/admin/gallery/", label: "Gallery", icon: "photo_library", perm: "gallery.view" },
      { href: "/admin/menus/", label: "Menus", icon: "menu_open", perm: "menus.view" },
      { href: "/admin/media/", label: "Media Library", icon: "perm_media", perm: "media.view" },
      { href: "/admin/seo/", label: "SEO", icon: "travel_explore", perm: "seo.view" },
      { href: "/admin/redirects/", label: "Redirects", icon: "alt_route", perm: "redirects.view" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/users/", label: "Users & Staff", icon: "manage_accounts", perm: "users.view" },
      { href: "/admin/roles/", label: "Roles & Permissions", icon: "admin_panel_settings", perm: ["roles.view", "permissions.manage"] },
      { href: "/admin/audit/", label: "Audit Log", icon: "history", perm: "audit.view" },
      { href: "/admin/settings/", label: "Settings", icon: "settings", perm: "settings.view" },
    ],
  },
];

/** Mobile bottom bar inside admin (first 4 the user can access + "More"). */
export const ADMIN_BOTTOM = ["/admin/", "/admin/bookings/", "/admin/calendar/", "/admin/customers/", "/admin/pages/", "/admin/enquiries/"];
