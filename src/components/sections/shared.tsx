import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";
import { hasBlockHtml, sanitizeHtml } from "@/lib/html";
import type { Bg, Btn } from "@/lib/sections";

const bgCls: Record<Bg, string> = {
  default: "bg-white",
  muted: "bg-brand-50/60",
  cream: "bg-cream",
  brand: "bg-brand-800 text-white",
  dark: "bg-ink text-white",
};

export function Shell({ id, bg = "default", children, className, tight }: { id?: string; bg?: Bg; children: ReactNode; className?: string; tight?: boolean }) {
  return (
    <section id={id} className={cn("relative scroll-mt-24", bgCls[bg], tight ? "py-10 sm:py-14" : "py-14 sm:py-20 lg:py-24", className)}>
      <div className="container-x">{children}</div>
    </section>
  );
}

export function Heading({
  eyebrow,
  title,
  intro,
  align = "center",
  dark,
  as: As = "h2",
  className,
}: {
  eyebrow?: string;
  title?: string;
  intro?: string;
  align?: "center" | "left";
  dark?: boolean;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  if (!eyebrow && !title && !intro) return null;
  return (
    <div className={cn("mb-10 max-w-3xl sm:mb-14", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <p className={cn("eyebrow", align === "center" && "justify-center", dark && "!text-gold-300")}>{eyebrow}</p>}
      {title && <As className={cn("h-section mt-3", dark && "!text-white")}>{title}</As>}
      {intro && <Html html={intro} className={cn("lead mt-4", dark && "!text-brand-100")} />}
    </div>
  );
}

/** Renders admin HTML. Wraps plain strings in <p>. */
export function Html({ html, className, as: As = "div" }: { html?: string | null; className?: string; as?: "div" | "span" }) {
  if (!html) return null;
  const clean = sanitizeHtml(html);
  if (As === "span" || !hasBlockHtml(clean)) {
    return As === "span" ? <span className={className} dangerouslySetInnerHTML={{ __html: clean }} /> : <p className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
  }
  return <div className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
}

export function isExternal(href: string) {
  return /^(https?:)?\/\//.test(href) || /^(mailto|tel|sms):/.test(href);
}

export function SmartLink({ href, children, className, newTab, ...rest }: { href: string; children: ReactNode; className?: string; newTab?: boolean; "aria-label"?: string }) {
  if (isExternal(href) || newTab) {
    return (
      <a href={href} className={className} target={newTab || /^https?:/.test(href) ? "_blank" : undefined} rel={/^https?:/.test(href) ? "noopener noreferrer" : undefined} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href || "/"} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function Buttons({ buttons, className, center, dark }: { buttons?: Btn[]; className?: string; center?: boolean; dark?: boolean }) {
  if (!buttons?.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-3", center && "justify-center", className)}>
      {buttons.map((b, i) => {
        const v = b.variant || (i === 0 ? "primary" : "outline");
        const cls =
          v === "outline" && dark ? "btn border border-white/60 text-white hover:bg-white hover:text-brand-800" : v === "whatsapp" ? "btn btn-whatsapp" : `btn btn-${v}`;
        const icon = b.icon || (v === "whatsapp" ? "chat" : /wa\.me/.test(b.href) ? "chat" : undefined);
        return (
          <SmartLink key={i} href={b.href || "#"} newTab={b.newTab} className={cls}>
            {icon && <Icon name={icon} />}
            {b.label}
            {!icon && i === 0 && <Icon name="arrow_forward" className="transition group-hover:translate-x-0.5" />}
          </SmartLink>
        );
      })}
    </div>
  );
}
