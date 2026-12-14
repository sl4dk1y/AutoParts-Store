import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDateInput, getLocalDateInput, parseDateInput } from '../src/date-format.js'

test('переводит дату формы между российским и серверным форматами', () => {
  assert.equal(formatDateInput('2025-03-08'), '08.03.2025')
  assert.equal(parseDateInput('08.03.2025'), '2025-03-08')
})

test('проверяет формат и существование календарной даты', () => {
  assert.throws(() => parseDateInput('2025-03-08'), /ДД\.ММ\.ГГГГ/)
  assert.throws(() => parseDateInput('31.02.2025'), /календарную дату/)
  assert.equal(parseDateInput('29.02.2024'), '2024-02-29')
})

test('использует локальный день для даты цены', () => {
  assert.equal(getLocalDateInput(new Date(2025, 0, 9, 23, 30)), '09.01.2025')
})
