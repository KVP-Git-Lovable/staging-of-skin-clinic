/**
 * supabase-js hides the friendly message a function sends (for example "AI credits are used
 * up") behind a generic error. This reads the real reply, and explains the case where the
 * function is not deployed yet.
 */
export async function functionErrorMessage(error: unknown, fnName: string, fallback: string): Promise<string> {
  const e = error as { name?: string; message?: string; context?: Response };
  try {
    if (e?.context && typeof e.context.json === "function") {
      const body = await e.context.json();
      if (body?.error) return String(body.error);
    }
  } catch {
    /* use the generic message below */
  }
  const notFound = e?.context && typeof e.context.status === "number" && e.context.status === 404;
  if (notFound || e?.name === "FunctionsFetchError" || /failed to send a request/i.test(e?.message ?? "")) {
    return `Could not reach "${fnName}". It is probably not deployed yet. Ask Lovable to deploy the edge function ${fnName}.`;
  }
  return e?.message || fallback;
}
