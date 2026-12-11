import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, createApi } from '../src/api.js'

const item = { i_item_ID: 1, i_name_ID: 'Фильтр', i_number: 'A-1' }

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
