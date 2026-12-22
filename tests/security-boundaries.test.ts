import { describe, expect, it } from "vitest";
import { databaseConfig } from "@/lib/database-config";
import { getLesson, listLessons } from "@/lib/lessons";
import { isSameCoachOrigin, readBoundedBody } from "@/lib/request-security";

describe("security boundaries", () => {
  it("verifies remote database certificates regardless of weaker URL options", () => {
    const prod = {NODE_ENV:"production", VERCEL:"1"} as const;
    const config = databaseConfig("postgresql://user:pass@db.example/database?sslmode=disable&uselibpqcompat=true", prod);
    expect(config.ssl).toEqual({rejectUnauthorized:true});
    expect(new URL(config.connectionString).searchParams.has("sslmode")).toBe(false);
    expect(databaseConfig("postgresql://u:p@coach-audit-db/coach_audit?sslmode=disable", {COACH_ISOLATED_AUDIT:"1",NODE_ENV:"production"}).ssl).toBe(false);
    expect(databaseConfig("postgresql://u:p@remote.example/coach_audit?sslmode=disable", {COACH_ISOLATED_AUDIT:"1",NODE_ENV:"production"}).ssl).toEqual({rejectUnauthorized:true});
    expect(databaseConfig("postgresql://u:p@coach-audit-db/coach_audit?sslmode=disable", {...prod,COACH_ISOLATED_AUDIT:"1"}).ssl).toEqual({rejectUnauthorized:true});
  });
  it("rejects traversal and permits existing lesson IDs", () => {
    for (const id of ["../package","../../package","lesson-1/../../package","lesson-1.json","%2e%2e"]) expect(() => getLesson(id)).toThrow();
    const lesson = listLessons()[0];
    expect(lesson).toBeDefined();
    expect(getLesson(lesson.id).id).toBe(lesson.id);
  });
  it("enforces origin on paid and billing requests", () => {
    const req = (origin?:string, site?:string) => new Request("https://coach.example/api/coach",{method:"POST",headers:{...(origin?{Origin:origin}:{}),...(site?{"Sec-Fetch-Site":site}:{})}});
    expect(isSameCoachOrigin(req("https://coach.example","same-origin"),"https://coach.example")).toBe(true);
    for (const r of [req(),req("https://other.example"),req("https://coach.example","cross-site"),req("https://coach.example","same-site")]) expect(isSameCoachOrigin(r,"https://coach.example")).toBe(false);
  });
  it("bounds actual bytes and advertised content length", async () => {
    const req = (body:string, length?:string) => new Request("https://coach.example/api/coach",{method:"POST",body,headers:length?{"Content-Length":length}:{}});
    expect(await readBoundedBody(req("abc"),4)).toBe("abc");
    expect(await readBoundedBody(req("abc","9999"),4)).toBeNull();
    expect(await readBoundedBody(req("ééé"),4)).toBeNull();
    expect(await readBoundedBody(req("aaaaa"),4)).toBeNull();
  });
});
