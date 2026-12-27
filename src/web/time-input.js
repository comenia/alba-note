// 시각을 숫자판으로 입력: 숫자를 다 누르면 콜론을 넣고 다음 칸으로 넘어간다
import { readTime, isTimeComplete } from '../core/time.js';
import { field, val, $ } from './ui.js';

const NEXT_FIELD = { start: 'end' };

export function timeField(id, label, value) {
  return field(id, label, `class="time" type="text" inputmode="numeric" maxlength="5" autocomplete="off" required placeholder="${id === 'start' ? '0907' : '1430'}" ${val(value)}`);
}

export function onTimeTyped(input, inputType) {
  if (!inputType?.startsWith('insert') || !isTimeComplete(input.value)) return;
  const time = readTime(input.value);
  input.setCustomValidity(time ? '' : '시각을 확인해 주세요. 예: 0907, 1430');
  if (!time) return input.reportValidity();
  input.value = time;
  const next = NEXT_FIELD[input.id] && $(`#${NEXT_FIELD[input.id]}`);
  if (next) { next.focus(); next.select(); }
}

// 칸을 떠날 때 "9"처럼 짧게 적은 것도 09:00으로 맞춘다
export function onTimeLeft(input) {
  const time = readTime(input.value);
  input.setCustomValidity(time || !input.value ? '' : '시각을 확인해 주세요. 예: 0907, 1430');
  if (time) input.value = time;
}
