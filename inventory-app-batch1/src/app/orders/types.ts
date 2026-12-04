export type OrderActionResult = { ok: true } | { ok: false; error: string };
export type NewOrderResult = { ok: true; orderId: string } | { ok: false; error: string };
