export type SaveResult = { ok: true } | { ok: false; error: string };

export type StartResult =
  | { ok: true; sessionId: string }
  | { ok: false; error: string; openSessionId?: string };

export type ChangeEmployeeResult = { ok: true; employeeName: string } | { ok: false; error: string };

export type ActionResult = { ok: true } | { ok: false; error: string };
