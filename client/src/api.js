export class ApiError extends Error {
  constructor(message, code, details, status) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
    this.status = status
  }
}

const messages = {
  invalidJson: 'Сервер вернул некорректный ответ. Повторите запрос.',
  unexpected: 'Сервер вернул данные в неожиданном формате. Обновите страницу и повторите запрос.',
  network: 'Не удалось связаться с сервером. Проверьте, запущен ли Backend.',
  request: 'Сервер не смог выполнить запрос.',
}

function invalidResponse(message = messages.unexpected) {
  return new ApiError(message, 'INVALID_RESPONSE')
}

function expectObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidResponse(`Сервер вернул неверный формат данных (${label}). Обновите страницу и повторите запрос.`)
  }
  return value
}

function expectFields(value, fields, label) {
  const record = expectObject(value, label)
  if (fields.some((field) => !Object.hasOwn(record, field))) {
    throw invalidResponse(`Сервер вернул неполные данные (${label}). Обновите страницу и повторите запрос.`)
  }
  return record
}

function hasFields(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && fields.every((field) => Object.hasOwn(value, field))
}

function expectRows(value, fields, label) {
  if (!Array.isArray(value) || value.some((row) => !hasFields(row, fields))) {
    throw invalidResponse(`Сервер вернул неверный список (${label}). Обновите страницу и повторите запрос.`)
  }
  return value
}

export function createApi({ fetchImpl = globalThis.fetch, baseUrl = '' } = {}) {
  async function request(path, options = {}) {
    let response
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: options.method || 'GET',
        credentials: 'same-origin',
        headers: {
          ...(['POST', 'PUT', 'DELETE'].includes(options.method) ? { 'X-Requested-With': 'XMLHttpRequest' } : {}),
          ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      })
    } catch (error) {
      if (options.signal?.aborted || error?.name === 'AbortError') throw error
      throw new ApiError(messages.network, 'NETWORK_ERROR')
    }

    if (response.status === 204) return null

    let result
    try {
      const body = await response.text()
      if (!body.trim()) {
        if (response.ok) throw invalidResponse(messages.invalidJson)
      } else {
        result = JSON.parse(body)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (response.ok) throw invalidResponse(messages.invalidJson)
      result = null
    }

    if (!response.ok) {
      const apiError = result?.error
      throw new ApiError(
        typeof apiError?.message === 'string' ? apiError.message : messages.request,
        typeof apiError?.code === 'string' ? apiError.code : 'REQUEST_ERROR',
        apiError?.details,
        response.status,
      )
    }

    return result
  }

  function rows(path, fields, label, signal) {
    return request(path, { signal }).then((result) => expectRows(result, fields, label))
  }

  function record(path, fields, label, options) {
    return request(path, options).then((result) => expectFields(result, fields, label))
  }

  const itemFields = ['i_item_ID', 'i_name_ID', 'i_number', 'manufacturer', 'category', 'description']
  const itemDetailFields = [...itemFields, 'compatible_car_ids', 'compatible_cars', 'deliveries', 'price_history']
  const providerFields = ['p_user_ID', 'p_name', 'p_adress', 'p_phone']
  const deliveryFields = ['d_delivery_ID', 'd_provider_ID', 'd_item_ID', 'd_date', 'd_quantity', 'd_price']
  const priceFields = ['ph_record', 'ph_item_ID', 'ph_date', 'ph_old_price', 'ph_new_price']
  const carFields = ['car_id', 'brand', 'model', 'year_from', 'year_to']

  function resource(path, fields, label) {
    return {
      list: (signal) => rows(path, fields, label, signal),
      get: (id, signal) => record(`${path}/${id}`, fields, label, { signal }),
      create: (body) => record(path, fields, label, { method: 'POST', body }),
      update: (id, body) => record(`${path}/${id}`, fields, label, { method: 'PUT', body }),
      remove: (id, confirmCascade = false) => {
        const query = confirmCascade ? '?confirmCascade=true' : ''
        return request(`${path}/${id}${query}`, { method: 'DELETE' })
      },
    }
  }

  const userFields = ['user_id', 'username', 'name', 'role']
  return {
    auth: {
      me: (signal) => record('/api/auth/me', userFields, 'пользователь', { signal }),
      login: (body) => record('/api/auth/login', userFields, 'пользователь', { method: 'POST', body }),
      register: (body) => record('/api/auth/register', userFields, 'пользователь', { method: 'POST', body }),
      logout: () => request('/api/auth/logout', { method: 'POST' }),
    },
    health: (signal) => record('/api/health', ['status', 'database'], 'состояние сервера', { signal }),
    items: {
      ...resource('/api/items', itemFields, 'автозапчасти'),
      get: (id, signal) => record(`/api/items/${id}`, itemDetailFields, 'автозапчасть', { signal }),
      getStorefront: (id, signal) => record(`/api/items/${id}?view=storefront`, [...itemFields, 'compatible_cars'], 'автозапчасть', { signal }),
      list: (query = '', signal, filters = {}) => {
        const search = new URLSearchParams()
        if (query) search.set('q', query)
        for (const [name, value] of Object.entries(filters)) {
          if (value) search.set(name, value)
        }
        const params = search.toString()
        return rows(`/api/items${params ? `?${params}` : ''}`, itemFields, 'автозапчасти', signal)
      },
    },
    providers: resource('/api/providers', providerFields, 'поставщики'),
    deliveries: resource('/api/deliveries', deliveryFields, 'поставки'),
    priceHistory: {
      ...resource('/api/price-history', priceFields, 'история цен'),
      list: (itemId = '', signal) => rows(
        `/api/price-history${itemId ? `?itemId=${encodeURIComponent(itemId)}` : ''}`,
        priceFields,
        'история цен',
        signal,
      ),
      change: (body) => record('/api/price-history/change', priceFields, 'история цен', { method: 'POST', body }),
    },
    cars: resource('/api/cars', carFields, 'автомобили'),
  }
}

export const api = createApi()
