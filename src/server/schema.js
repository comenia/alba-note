// 저장하는 표와 칸. 글자 외의 값은 형식을 적어 두면 저장·읽기 때 바뀐다.
export const TABLES = {
  stores: { id: 'text', storeName: 'text', fiveOrMore: 'json', payday: 'number', rates: 'json', createdAt: 'text' },
  members: { id: 'text', storeId: 'text', role: 'text', name: 'text', email: 'text', phone: 'text', birth: 'text', bank: 'text', status: 'text', wages: 'json', weeklyMin: 'number', deduction: 'text', createdAt: 'text' },
  devices: { id: 'text', storeId: 'text', memberId: 'text', tokenHash: 'text', label: 'text', createdAt: 'text' },
  codes: { id: 'text', storeId: 'text', memberId: 'text', codeHash: 'text', kind: 'text', expiresAt: 'text', createdAt: 'text', tries: 'number' },
  shifts: { id: 'text', storeId: 'text', memberId: 'text', date: 'text', start: 'text', end: 'text', breakMin: 'number', memo: 'text', createdBy: 'text', change: 'json' },
  weeks: { id: 'text', storeId: 'text', memberId: 'text', weekStart: 'text' },
  adjustments: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', label: 'text', amount: 'number' },
  payslips: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', sentAt: 'text', net: 'number', slip: 'json' },
};

export function encodeCell(type, value) {
  if (value === undefined || value === null) return '';
  return type === 'json' ? JSON.stringify(value) : String(value);
}
export function decodeCell(type, text) {
  if (type === 'json') return text === '' ? null : JSON.parse(text);
  return type === 'number' ? Number(text || 0) : String(text);
}
