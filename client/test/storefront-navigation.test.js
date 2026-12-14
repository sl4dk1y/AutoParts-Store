import assert from 'node:assert/strict'
import test from 'node:test'
import { buildStorefrontLocation, isPlainLeftClick } from '../src/storefront-navigation.js'

test('ссылка на карточку сохраняет поиск, удаляет режим управления и добавляет id', () => {
  const result = buildStorefrontLocation(
    { pathname: '/', search: '?view=management&filter=active', hash: '#catalog' },
    'фильтр & ремень',
    42,
  )

  assert.equal(result, '/?filter=active&q=%D1%84%D0%B8%D0%BB%D1%8C%D1%82%D1%80+%26+%D1%80%D0%B5%D0%BC%D0%B5%D0%BD%D1%8C&item=42#catalog')
})

test('пустые поиск и id удаляются из адреса', () => {
  const result = buildStorefrontLocation(
    { pathname: '/', search: '?q=старый&item=42', hash: '' },
    '',
  )

  assert.equal(result, '/')
})

test('обычный щелчок разрешено обработать внутри приложения', () => {
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: false }), true)
})

test('модифицированный или уже отменённый щелчок остаётся браузерной навигацией', () => {
  assert.equal(isPlainLeftClick({ button: 1, defaultPrevented: false }), false)
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: true }), false)
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: false, metaKey: true }), false)
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: false, ctrlKey: true }), false)
})
