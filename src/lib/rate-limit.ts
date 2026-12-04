import { sql } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import type { IncrementResponse, Options, Store } from "express-rate-limit";
import { limits } from "../config/limits.ts";
import { db } from "../db/index.ts";
export class PgRateLimitStore implements Store {
  prefix: string;
  windowMs: number;
  constructor(prefix: string, windowMs: number = limits.rate.windowMs) {
    this.prefix = prefix;
    this.windowMs = windowMs;
  }
  init(options: Options): void {
    this.windowMs = options.windowMs;
  }
  async increment(key: string): Promise<IncrementResponse> {
    const k = `${this.prefix}:${key}`;
    const res = await db.execute<{ count: number; reset_at: Date }>(sql`
      insert into rate_limits (key, count, reset_at) values (${k}, 1, now() + ${this.windowMs} * interval '1 millisecond')
      on conflict (key) do update set
        count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
        reset_at = case when rate_limits.reset_at <= now() then now() + ${this.windowMs} * interval '1 millisecond' else rate_limits.reset_at end
      returning count, reset_at`);
    const row = res.rows[0];
    if (!row) throw new Error("rate limit upsert returned no row");
    return { totalHits: row.count, resetTime: new Date(row.reset_at) };
  }
  async decrement(key: string): Promise<void> {
    await db.execute(
      sql`update rate_limits set count = greatest(count - 1, 0) where key = ${`${this.prefix}:${key}`}`,
    );
  }
  async resetKey(key: string): Promise<void> {
    await db.execute(
      sql`delete from rate_limits where key = ${`${this.prefix}:${key}`}`,
    );
  }
}
export const limiter = (
  name: string,
  limit: number,
  windowMs: number = limits.rate.windowMs,
) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    store: new PgRateLimitStore(name, windowMs),
    message: "Too many requests. Wait a minute and try again.",
  });
