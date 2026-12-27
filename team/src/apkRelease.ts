export type ApkRelease = { build: number; runtimeVersion: string; sha256: string };

// Build numbers also advance on JS-only releases. Only a newer native runtime
// requires installation. Neither an old cached response nor OTA can downgrade it.
export function requiredApk(data: unknown, runtime: string | null, build: string | null): ApkRelease | null {
  if (!data || typeof data !== "object") return null;
  const r = data as Partial<ApkRelease> & { applicationId?: string };
  const positive = (v: unknown) => typeof v === "string" && /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v));
  if (r.applicationId !== "ru.kosmetichkaopt.team" || !positive(runtime) || !positive(build) ||
      typeof r.runtimeVersion !== "string" || !positive(r.runtimeVersion) || Number(r.runtimeVersion) <= Number(runtime) ||
      typeof r.build !== "number" || !Number.isSafeInteger(r.build) || r.build <= Number(build) ||
      typeof r.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(r.sha256)) return null;
  return { build: r.build, runtimeVersion: r.runtimeVersion, sha256: r.sha256 };
}
