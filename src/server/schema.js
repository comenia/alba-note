// 저장하는 표와 칸. 글자 외의 값은 형식을 적어 두면 저장·읽기 때 바뀐다.
export const TABLES = {
  stores: { id: 'text', storeName: 'text', fiveOrMore: 'json', posOn: 'json', payday: 'number', rates: 'json', createdAt: 'text' },
  members: { id: 'text', storeId: 'text', role: 'text', name: 'text', email: 'text', phone: 'text', birth: 'text', bank: 'text', status: 'text', hiredOn: 'text', wages: 'json', weeklyMin: 'number', deduction: 'text', createdAt: 'text', pinHash: 'text', pinTries: 'number', pinLockedUntil: 'text' },
  devices: { id: 'text', storeId: 'text', memberId: 'text', tokenHash: 'text', label: 'text', createdAt: 'text', kind: 'text' },
  codes: { id: 'text', storeId: 'text', memberId: 'text', codeHash: 'text', kind: 'text', expiresAt: 'text', createdAt: 'text', tries: 'number' },
  shifts: { id: 'text', storeId: 'text', memberId: 'text', date: 'text', start: 'text', end: 'text', memo: 'text', createdBy: 'text', change: 'json', source: 'text' },
  punches: { id: 'text', storeId: 'text', memberId: 'text', date: 'text', start: 'text', at: 'text' },
  edits: { id: 'text', storeId: 'text', shiftId: 'text', memberId: 'text', date: 'text', by: 'text', at: 'text', before: 'json', after: 'json' },
  weeks: { id: 'text', storeId: 'text', memberId: 'text', weekStart: 'text' },
  adjustments: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', label: 'text', amount: 'number' },
  payslips: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', sentAt: 'text', net: 'number', slip: 'json' },
};

// 표 이름으로 칸을 찾는다. shifts_2026 같은 연도별 표는 shifts와 칸이 같다.
export const isArchive = (table) => /_\d{4}$/.test(table);
export const columnsOf = (table) => TABLES[table.replace(/_\d{4}$/, '')];

export function encodeCell(type, value) {
  if (value === undefined || value === null) return '';
  return type === 'json' ? JSON.stringify(value) : String(value);
}
export function decodeCell(type, text) {
  if (type === 'json') return text === '' ? null : JSON.parse(text);
  return type === 'number' ? Number(text || 0) : String(text);
}
