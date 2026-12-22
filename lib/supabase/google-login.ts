export async function startGoogleLogin(): Promise<void> {
  const response = await fetch("/api/auth/google", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  });

  const rawData: unknown = await response.json();

  if (
    !response.ok ||
    rawData === null ||
    typeof rawData !== "object" ||
    Array.isArray(rawData)
  ) {
    throw new Error("Unable to start Google login.");
  }

  const data = rawData as Record<string, unknown>;

  if (
    data.success !== true ||
    typeof data.url !== "string"
  ) {
    throw new Error("Unable to start Google login.");
  }

  const url = new URL(data.url);

  if (
    url.origin !== "https://rhhxzfpzfqufmrujdedd.supabase.co" ||
    url.pathname !== "/auth/v1/authorize" ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid authentication destination.");
  }

  window.location.assign(url.href);
}
