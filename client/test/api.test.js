import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, createApi } from '../src/api.js'

const item = {
  i_item_ID: 1,
  i_name_ID: 'Фильтр',
  i_number: 'A-1',
  manufacturer: '',
  category: '',
  description: '',
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('reads JSON lists and passes an AbortSignal to Fetch', async () => {
  const controller = new AbortController()
  let call
  const client = createApi({
    baseUrl: 'http://localhost:3001',
    fetchImpl: async (url, options) => {
      call = { url, options }
      return jsonResponse([item])
    },
  })

  assert.deepEqual(await client.items.list('A 1', controller.signal), [item])
  assert.equal(call.url, 'http://localhost:3001/api/items?q=A+1')
  assert.equal(call.options.signal, controller.signal)
})

test('encodes catalog filters and exposes the car and price-change routes', async () => {
  const calls = []
  const car = { car_id: 8, brand: 'Лада', model: 'Гранта', year_from: 2011, year_to: null }
  const changedPrice = {
    ph_record: 2, ph_item_ID: 1, ph_date: '2025-01-31', ph_old_price: null, ph_new_price: '1250.50'
  }
  const client = createApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options })
    if (url.includes('/api/items')) return jsonResponse([item])
    if (url.includes('/api/cars')) return jsonResponse([car])
    return jsonResponse(changedPrice, 201)
  } })

  assert.deepEqual(await client.items.list('', undefined, { brand: 'Лада', model: 'Гранта' }), [item])
  assert.match(calls[0].url, /brand=%D0%9B%D0%B0%D0%B4%D0%B0&model=%D0%93%D1%80%D0%B0%D0%BD%D1%82%D0%B0/)
  assert.deepEqual(await client.cars.list(), [car])
  assert.equal((await client.priceHistory.change({ ph_item_ID: 1, ph_date: '2025-01-31', ph_new_price: '1250.50' })).ph_old_price, null)
  assert.equal(calls[2].url, '/api/price-history/change')
  assert.equal(calls[2].options.method, 'POST')
})

test('returns null for an HTTP 204 response', async () => {
  const client = createApi({ fetchImpl: async () => new Response(null, { status: 204 }) })
  assert.equal(await client.items.remove(1), null)
})

test('preserves public API errors and cascade details', async () => {
  const client = createApi({
    fetchImpl: async () => jsonResponse({
      error: { code: 'CASCADE_CONFIRMATION_REQUIRED', message: 'Подтвердите удаление.', details: { deliveries: 2 } },
    }, 409),
  })

  await assert.rejects(client.providers.remove(4), (error) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.code, 'CASCADE_CONFIRMATION_REQUIRED')
    assert.equal(error.status, 409)
    assert.deepEqual(error.details, { deliveries: 2 })
    return true
  })
})

test('reports malformed successful JSON instead of returning an empty object', async () => {
  const client = createApi({ fetchImpl: async () => new Response('{', { status: 200 }) })
  await assert.rejects(client.health(), { code: 'INVALID_RESPONSE' })
})

test('rejects a successful response with the wrong shape', async () => {
  const client = createApi({ fetchImpl: async () => jsonResponse({ rows: [item] }) })
  await assert.rejects(client.items.list(), /неверный список/)
})

test('shows a useful error when the server cannot be reached', async () => {
  const client = createApi({ fetchImpl: async () => { throw new TypeError('connection refused') } })
  await assert.rejects(client.health(), { code: 'NETWORK_ERROR' })
})

test('passes request cancellation through without showing it as a network error', async () => {
  const controller = new AbortController()
  const client = createApi({ fetchImpl: async (_url, options) => {
    assert.equal(options.signal, controller.signal)
    throw new DOMException('Aborted', 'AbortError')
  } })
  await assert.rejects(client.items.list('', controller.signal), { name: 'AbortError' })
})
