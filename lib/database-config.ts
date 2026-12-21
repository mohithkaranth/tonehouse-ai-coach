// Keep the transport policy explicit; pg connection-string ssl options can
// otherwise overwrite the TLS configuration supplied to Pool.
export function databaseConfig(value: string, env: NodeJS.ProcessEnv = process.env) {
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Unsupported database URL.");
  const host = url.hostname;
  const local = !env.VERCEL && env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(host);
  const isolated = !env.VERCEL && env.COACH_ISOLATED_AUDIT === "1" && host === "coach-audit-db" && url.pathname === "/coach_audit";
  const mode = url.searchParams.get("sslmode");
  if (["sslcert", "sslkey", "sslrootcert"].some(key => url.searchParams.has(key))) {
    throw new Error("Unsupported connection-string certificate options.");
  }
  url.searchParams.delete("sslmode");
  url.searchParams.delete("ssl");
  url.searchParams.delete("uselibpqcompat");
  const ssl = (local || isolated) && mode === "disable" ? false : { rejectUnauthorized: true };
  return { connectionString: url.toString(), ssl };
}
