"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

/**
 * <img> that never shows a broken-image icon. If loading fails it renders `fallback`
 * (or a neutral placeholder with a retry button) instead.
 */
export function SafeImg({
  src,
  alt = "",
  className,
  fallback,
  loading = "lazy",
}: {
  src: string;
  alt?: string;
  className?: string;
  fallback?: React.ReactNode;
  loading?: "lazy" | "eager";
}) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  if (failed) {
    if (fallback) return <>{fallback}</>;
    return (
      <span className={cn("grid place-items-center bg-gray-100 text-gray-400", className)}>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFailed(false);
            setAttempt((a) => a + 1);
          }}
          className="flex flex-col items-center gap-1 rounded-lg p-2 text-xs hover:text-ink"
          title="Image failed to load — click to retry"
        >
          <Icon name="broken_image" className="text-3xl" />
          Retry
        </button>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={attempt}
      src={attempt ? `${src}${src.includes("?") ? "&" : "?"}r=${attempt}` : src}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
