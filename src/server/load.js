// 한 달 화면에 필요한 자료를 한 번에 보낸다. 알바생에게는 본인 자료만 보낸다.
import { monthRange } from '../core/time.js';
import { cleanMonth } from './validate.js';
import { readSettings } from './settings.js';

export function loadMonth(ctx, me, p) {
  const month = cleanMonth(p.month);
  const { from, to } = monthRange(month);
  const isOwner = me.role === 'owner';
  const mine = (r) => isOwner || r.memberId === me.id;
  const shifts = ctx.store.all('shifts').filter(mine);
  return {
    me, month, settings: readSettings(ctx),
    members: ctx.store.all('members').filter((m) => m.role === 'worker' && (isOwner || m.id === me.id)),
    devices: ctx.store.all('devices').filter(mine).map(({ tokenHash, ...d }) => d),
    shifts: shifts.filter((s) => s.date >= from && s.date <= to),
    requests: shifts.filter((s) => s.change),
    holidayWeeks: ctx.store.all('weeks').filter(mine),
    adjustments: ctx.store.all('adjustments').filter((a) => mine(a) && a.month === month),
    payslips: ctx.store.all('payslips').filter((s) => mine(s) && s.month === month),
  };
}
