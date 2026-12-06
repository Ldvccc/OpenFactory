// Server only. Routes that act with the server's secrets (human token, model and Exa keys) must not be
// callable from another website the operator happens to open (CSRF): a cross-site `fetch` with
// `mode: "no-cors"` still reaches the route. Browsers tell us where a request comes from; tools such as
// curl send neither header and are accepted (they cannot be driven by a web page).

export function rejectCrossSite(req: Request): Response | null {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return forbidden();
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    try {
      if (new URL(origin).host !== host) return forbidden();
    } catch {
      return forbidden();
    }
  }
  return null;
}

function forbidden() {
  return Response.json({ ok: false, error: "Cross-site request refused." }, { status: 403 });
}
