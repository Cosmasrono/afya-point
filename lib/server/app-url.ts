// The address this app is reached at, for links we email and for PayHero's
// payment callback. APP_URL sets it. Online (Vercel), a localhost APP_URL
// copied over from a developer's .env is ignored, since nobody else could open
// it; the site's own production domain is used instead.

function usable(raw: string | undefined): URL | null {
  const value = raw?.trim();
  // "${APP_URL}/…" is only expanded in a .env file, not in Vercel's settings.
  if (!value || value.includes("${")) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const local = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$|\.localhost$/i.test(url.hostname);
    return local && process.env.VERCEL ? null : url;
  } catch {
    return null;
  }
}

/** Origin of the app, e.g. "https://www.example.com". `reqUrl` is the last
 *  resort when nothing is configured. */
export function appOrigin(reqUrl?: string): string | undefined {
  const url =
    usable(process.env.APP_URL) ?? usable(process.env.VERCEL_PROJECT_PRODUCTION_URL) ?? usable(reqUrl);
  return url?.origin;
}

/** Absolute link to a page of this app. */
export function appLink(path: string, reqUrl: string): URL {
  return new URL(path, appOrigin(reqUrl) ?? new URL(reqUrl).origin);
}

/** Where PayHero reports a payment's result. */
export function mpesaCallbackUrl(): string | undefined {
  const configured = usable(process.env.PAYHERO_CALLBACK_URL);
  if (configured) return configured.toString();
  const origin = appOrigin();
  return origin && `${origin}/api/mpesa/callback`;
}
