// Who the one developer account is — no database, so session checks (which
// also run in the proxy) can use it. See lib/server/developer.ts.
//
//   DEVELOPER_EMAIL=dev.cossi001@gmail.com   (optional; this is the default)

/** A well-formed ObjectId that no real record will ever have, so any lookup
 *  made with the developer's id quietly finds nothing instead of failing. */
export const DEVELOPER_ID = "000000000000000000000000";

const DEFAULT_DEVELOPER_EMAIL = "dev.cossi001@gmail.com";

/** The developer's email — the one identity that is the developer account. */
export function developerEmail(): string {
  return (process.env.DEVELOPER_EMAIL?.trim() || DEFAULT_DEVELOPER_EMAIL).toLowerCase();
}

/** Is this sign-in name (or a staff account's email/username) reserved for
 *  the developer? Staff accounts may never use one. */
export function isDeveloperIdentity(value: string | null | undefined): boolean {
  const v = value?.trim().toLowerCase();
  return Boolean(v) && v === developerEmail();
}
