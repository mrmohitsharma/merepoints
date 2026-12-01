import { Q } from '../db/db.service';

/** Lock and return timings for one shop: the shop's own value if Super Admin set one, else the platform default. */
export interface PointsTimings { lockHours: number; returnWindowDays: number; autoConfirmHours: number; escalateHours: number }

export const TIMING_KEYS = {
  lockHours: { column: 'points_lock_hours', setting: 'points_lock_hours', fallback: 24 },
  returnWindowDays: { column: 'return_window_days', setting: 'return_window_days', fallback: 30 },
  autoConfirmHours: { column: 'return_auto_confirm_hours', setting: 'return_auto_confirm_hours', fallback: 24 },
  escalateHours: { column: 'return_escalate_hours', setting: 'return_escalate_hours', fallback: 48 },
} as const;

export async function timingsFor(q: Q, shopId: number): Promise<PointsTimings & { overrides: Partial<PointsTimings> }> {
  const r = (await q.query(
    `SELECT s.points_lock_hours, s.return_window_days, s.return_auto_confirm_hours, s.return_escalate_hours,
            (SELECT jsonb_object_agg(key, value) FROM platform_settings
              WHERE key IN ('points_lock_hours','return_window_days','return_auto_confirm_hours','return_escalate_hours')) AS platform
       FROM shops s WHERE s.id = $1`, [shopId],
  )).rows[0] ?? { platform: {} };
  const out: any = { overrides: {} };
  for (const [k, m] of Object.entries(TIMING_KEYS)) {
    const own = r[m.column];
    const plat = r.platform?.[m.setting];
    out[k] = own != null ? Number(own) : plat != null ? Number(plat) : m.fallback;
    if (own != null) out.overrides[k] = Number(own);
  }
  return out;
}
