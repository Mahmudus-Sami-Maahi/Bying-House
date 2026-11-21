import type { operations } from "@/lib/api/schema";

/** Shapes the admin UI renders, taken from the generated API types (never hand-written). */
type Json<O, S extends number> = O extends { responses: Record<S, { content: { "application/json": infer B } }> } ? B : never;

export type AdminUser = Json<operations["adminGetUser"], 200>["data"];
export type AdminUserList = Json<operations["adminListUsers"], 200>;
export type Role = Json<operations["adminListRoles"], 200>["data"][number];
export type AdminSession = Json<operations["adminListSessions"], 200>["data"][number];
