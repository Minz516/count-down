// In a file of its own, without Deno in it, so that tests/digest-access.spec.ts can run it in Node.

/** Whether a call may start the daily job. A job without a secret stays closed, not open. */
export function mayStart(given: string | null, secret: string | undefined): boolean {
  return Boolean(secret) && given === secret;
}
