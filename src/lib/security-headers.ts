/** Response headers for ASVS 5.0 web frontend controls. Production CSP stays strict; Vite HMR needs a looser policy. */
export function securityHeaders(
  requestUrl: string,
  isProd: boolean,
  scriptNonce?: string,
): Record<string, string> {
  let https = false;
  try {
    https = new URL(requestUrl).protocol === "https:";
  } catch {
    https = false;
  }
  const headers: Record<string, string> = {
    "Content-Security-Policy": contentSecurityPolicy(isProd, scriptNonce),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Permitted-Cross-Domain-Policies": "none",
    "X-Robots-Tag": "noindex",
  };
  if (https) headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  return headers;
}

function contentSecurityPolicy(isProd: boolean, scriptNonce?: string) {
  const script = isProd
    ? `script-src 'self'${scriptNonce ? ` 'nonce-${scriptNonce}'` : ""}`
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  const connect = isProd ? "connect-src 'self'" : "connect-src 'self' ws: wss: http: https:";
  return [
    "default-src 'self'",
    script,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    connect,
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}

export function createScriptNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Lets the framework's inline startup script run without opening every inline script. */
export function stampInlineScriptNonce(html: string, nonce: string) {
  return html.replace(/<script\b([^>]*)>/gi, (full, attrs: string) => {
    if (/\bsrc\s*=/i.test(attrs) || /\bnonce\s*=/i.test(attrs)) return full;
    return `<script nonce="${nonce}"${attrs}>`;
  });
}

export async function withSecurityHeaders(response: Response, request: Request, isProd: boolean) {
  const headers = new Headers(response.headers);
  const isHtml = (headers.get("content-type") ?? "").includes("text/html");
  const scriptNonce = isProd && isHtml ? createScriptNonce() : undefined;
  let body: BodyInit | null = response.body;
  if (scriptNonce) {
    body = stampInlineScriptNonce(await response.text(), scriptNonce);
    headers.delete("content-length");
  }
  for (const [name, value] of Object.entries(securityHeaders(request.url, isProd, scriptNonce)))
    headers.set(name, value);
  if (isHtml) headers.set("Cache-Control", "no-store");
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
