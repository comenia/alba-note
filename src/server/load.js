// 고른 달과 앞 2달, 뒤 1달을 한 번에 보내 달력을 바로 넘길 수 있게 한다. 알바생에게는 본인 자료만 보낸다.
import { addMonths, monthRange } from '../core/time.js';
import { cleanMonth } from './validate.js';
import { rowsBetween } from './archive.js';
import { hidePin } from './pin.js';
import { hidePrivate, isOwnerPos } from './owner-pos.js';
import { readSettings } from './settings.js';

export function loadMonth(ctx, me, p) {
  const month = cleanMonth(p.month);
  const months = [-2, -1, 0, 1].map((n) => addMonths(month, n));
  const from = monthRange(months[0]).from, to = monthRange(months[3]).to;
  const isOwner = me.role === 'owner';
  const mine = (r) => isOwner || r.memberId === me.id;
  const show = (m) => (me.viaPos ? hidePrivate(hidePin(m)) : hidePin(m));
  const shifts = rowsBetween(ctx, 'shifts', from, to).filter(mine);
  return {
    me: show(me), month, months, settings: readSettings(ctx),
    members: ctx.store.all('members').filter((m) => m.role === 'worker' && (isOwner || m.id === me.id)).map(show),
    devices: ctx.store.all('devices').filter((d) => mine(d) && !me.viaPos && !isOwnerPos(d)).map(({ tokenHash, ...d }) => d),
    shifts: shifts.filter((s) => s.date >= from && s.date <= to),
    edits: rowsBetween(ctx, 'edits', from, to).filter((e) => mine(e) && e.date >= from && e.date <= to),
    requests: shifts.filter((s) => s.change),
    punches: ctx.store.all('punches').filter(mine),
    holidayWeeks: ctx.store.all('weeks').filter(mine),
    adjustments: ctx.store.all('adjustments').filter((a) => mine(a) && months.includes(a.month)),
    payslips: rowsBetween(ctx, 'payslips', from, to).filter((s) => mine(s) && months.includes(s.month)),
  };
}
