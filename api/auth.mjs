// Chuyển tiếp /api/auth/* sang Neon Auth để cookie phiên thuộc đúng tên miền của web.
// Không dùng rewrite thẳng: Vercel gắn thêm x-forwarded-host và Neon Auth trả lỗi INVALID_HOSTNAME.
const UPSTREAM = "https://ep-withered-breeze-bs98zqt2.neonauth.c-7.ap-southeast-1.aws.neon.tech/neondb/auth";

const REQUEST_HEADERS = ["accept", "authorization", "content-type", "cookie", "origin", "referer", "user-agent", "x-neon-client-info"];
const SKIP_RESPONSE_HEADERS = ["connection", "content-encoding", "content-length", "keep-alive", "set-cookie", "transfer-encoding"];

// Cookie trả về trở thành cookie của chính web (Safari không chặn).
function firstPartyCookie(cookie) {
  return cookie
    .replace(/;\s*Domain=[^;]*/gi, "")
    .replace(/;\s*Partitioned/gi, "")
    .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
}

async function proxy(request) {
  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? url.pathname.replace(/^\/api\/auth\/?/, "");
  url.searchParams.delete("path");
  if (!/^[\w-]+(\/[\w-]+)*$/.test(path)) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const upstream = await fetch(`${UPSTREAM}/${path}${url.search}`, {
    method: request.method,
    headers,
    body: request.method === "GET" ? undefined : await request.arrayBuffer(),
    redirect: "manual",
  });

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, name) => {
    if (!SKIP_RESPONSE_HEADERS.includes(name)) responseHeaders.set(name, value);
  });
  for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", firstPartyCookie(cookie));
  responseHeaders.set("cache-control", "no-store");

  const empty = [204, 304].includes(upstream.status);
  return new Response(empty ? null : await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
}

export const GET = proxy;
export const POST = proxy;
