/** Only same-site paths are honoured, so a crafted link can't bounce a signed-in student to another site. */
export function safeNext(raw: string | null | undefined): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ? raw : "/";
}
