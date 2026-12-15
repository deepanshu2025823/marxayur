import { cn } from "@/lib/utils";

/** Google Material Icons (ligature font). Pass the icon name, e.g. <Icon name="spa" />. */
export function Icon({ name, className, title }: { name: string; className?: string; title?: string }) {
  return (
    <span className={cn("mi", className)} aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title}>
      {name}
    </span>
  );
}
