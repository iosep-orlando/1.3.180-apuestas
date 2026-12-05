import { NextRequest } from "next/server";
import { formatDateTime, plural, timeLeft } from "@/lib/format";
import { escapeHtml } from "@/lib/html";
import { SESSION_COOKIE, getSecret, signSession, verifySession } from "@/lib/jwt";
import { homeFor, safeNext } from "@/lib/next-url";
import { adminEmails, roleFor } from "@/lib/roles";
import { proxy } from "@/proxy";

describe("roles por ADMIN_EMAILS", () => {
  const env = { ADMIN_EMAILS: " Admin@El-Bote.test, otra@x.co ,," };
  it("lee la lista sin espacios ni mayúsculas", () => {
    expect(adminEmails(env)).toEqual(["admin@el-bote.test", "otra@x.co"]);
    expect(adminEmails({})).toEqual([]);
  });
  it("admin si está en la lista; si no, apostador", () => {
    expect(roleFor("ADMIN@el-bote.test", env)).toBe("admin");
    expect(roleFor("ana@el-bote.test", env)).toBe("user");
    expect(roleFor("admin@el-bote.test", {})).toBe("user");
  });
});

describe("sesión con rol (jose)", () => {
  it("firma y verifica", async () => {
    const jwt = await signSession({ sub: "u1", email: "a@b.co", role: "admin" });
    expect(await verifySession(jwt)).toEqual({ sub: "u1", email: "a@b.co", role: "admin" });
  });
  it("rechaza un token alterado o con un rol inventado", async () => {
    const jwt = await signSession({ sub: "u1", email: "a@b.co", role: "user" });
    expect(await verifySession(jwt.slice(0, -2) + "xx")).toBeNull();
    const fake = await signSession({ sub: "u1", email: "a@b.co", role: "superadmin" as "admin" });
    expect(await verifySession(fake)).toBeNull();
  });
  it("en producción el secreto es obligatorio", () => {
    expect(() => getSecret({ NODE_ENV: "production" })).toThrow(/JWT_SECRET/);
    expect(getSecret({ NODE_ENV: "development" }).length).toBeGreaterThan(10);
  });
});

describe("adónde ir después de entrar", () => {
  it("cada rol a su inicio, y solo a páginas que le tocan", () => {
    expect(homeFor("admin")).toBe("/admin");
    expect(homeFor("user")).toBe("/mi-cuenta");
    expect(safeNext("/partidos/64f0c0ffee00000000000001", "user")).toBe("/partidos/64f0c0ffee00000000000001");
    expect(safeNext("/admin/partidos/x", "admin")).toBe("/admin/partidos/x");
    expect(safeNext("/admin", "user")).toBe("/mi-cuenta");
    expect(safeNext("/mi-cuenta", "admin")).toBe("/admin");
    expect(safeNext("https://malo.test", "user")).toBe("/mi-cuenta");
    expect(safeNext("//malo.test/partidos", "user")).toBe("/mi-cuenta");
    expect(safeNext(undefined, "admin")).toBe("/admin");
  });
});

describe("proxy.ts", () => {
  const request = (path: string, cookie?: string) =>
    new NextRequest(new URL(path, "http://localhost:3000"), { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} });
  const location = (r: Response) => r.headers.get("location");

  it("sin sesión, al login recordando adónde iba", async () => {
    expect(location(await proxy(request("/mi-cuenta")))).toBe("http://localhost:3000/login?next=%2Fmi-cuenta");
    expect(location(await proxy(request("/admin/partidos/1")))).toContain("/login?next=%2Fadmin%2Fpartidos%2F1");
  });
  it("un apostador no entra a /admin; el admin no tiene «Mi cuenta»", async () => {
    const user = await signSession({ sub: "u1", email: "a@b.co", role: "user" });
    const admin = await signSession({ sub: "u2", email: "c@d.co", role: "admin" });
    expect(location(await proxy(request("/admin", user)))).toBe("http://localhost:3000/mi-cuenta");
    expect(location(await proxy(request("/mi-cuenta", user)))).toBeNull();
    expect(location(await proxy(request("/admin", admin)))).toBeNull();
    expect(location(await proxy(request("/mi-cuenta", admin)))).toBe("http://localhost:3000/admin");
  });
  it("con sesión, el login lleva al inicio del rol; una sesión alterada se borra", async () => {
    const admin = await signSession({ sub: "u1", email: "a@b.co", role: "admin" });
    expect(location(await proxy(request("/login", admin)))).toBe("http://localhost:3000/admin");
    expect(location(await proxy(request("/login")))).toBeNull();
    const r = await proxy(request("/mi-cuenta", "basura"));
    expect(location(r)).toContain("/login");
    expect(r.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=;`);
  });
});

describe("formatos", () => {
  it("fechas en hora de Madrid (con horario de verano), plurales y escapado", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime("2026-12-06T20:00:00Z")).toMatch(/6 dic.*21:00/); // invierno: UTC+1
    expect(formatDateTime("2026-07-06T19:00:00Z")).toMatch(/6 jul.*21:00/); // verano: UTC+2
    expect(plural(1, "apuesta", "apuestas")).toBe("1 apuesta");
    expect(plural(3, "apuesta", "apuestas")).toBe("3 apuestas");
    expect(timeLeft(65 * 60_000)).toBe("1 h 5 min");
    expect(timeLeft(30_000)).toBe("menos de 1 min");
    expect(timeLeft(-1)).toBe("0 min");
    expect(timeLeft(26 * 3600_000)).toBe("1 d 2 h");
    expect(timeLeft(8 * 60_000)).toBe("8 min");
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
