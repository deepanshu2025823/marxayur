/** Light sanitiser for admin-authored HTML: removes scripts/iframes/styles, inline handlers and javascript: URLs. */
export function sanitizeHtml(html: string | null | undefined) {
  if (!html) return "";
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|meta|link|input)[^>]*\/?>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"');
}

/** True if string contains block-level HTML tags */
export const hasBlockHtml = (s: string) => /<(p|ul|ol|h[1-6]|div|table|blockquote)[\s>]/i.test(s);
