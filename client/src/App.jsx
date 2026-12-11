import { useEffect, useState } from 'react'
import AppShell from './AppShell.jsx'
import EntityPage from './EntityPage.jsx'
import Storefront from './Storefront.jsx'
import { api } from './api.js'

function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—'
  const [whole, fraction = '00'] = String(value).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return `${grouped},${fraction.padEnd(2, '0')} ₽`
}

function formatDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split('-').reverse().join('.')
    : value || '—'
}

function itemLabel(item) {
  return item ? `${item.i_name_ID} · ${item.i_number}` : 'Деталь не найдена'
}

function providerLabel(provider) {
  return provider?.p_name || 'Поставщик не найден'
}

const itemOptions = (lookups) => lookups.items.map((item) => ({
  value: String(item.i_item_ID),
  label: itemLabel(item),
}))

const providerOptions = (lookups) => lookups.providers.map((provider) => ({
  value: String(provider.p_user_ID),
  label: provider.p_name,
}))

const resources = {
  items: {
    title: 'Автозапчасти',
    description: 'Каталог деталей и связанные с ними поставки и цены.',
    idField: 'i_item_ID',
    list: (query, _filter, signal) => api.items.list(query, signal),
    get: api.items.get,
    create: api.items.create,
    update: api.items.update,
    remove: api.items.remove,
    search: true,
    defaults: { i_name_ID: '', i_number: '' },
    fields: [
      { name: 'i_name_ID', label: 'Наименование', maxLength: 255 },
      { name: 'i_number', label: 'Артикул', maxLength: 100 },
    ],
    toPayload: (values) => ({ i_name_ID: values.i_name_ID.trim(), i_number: values.i_number.trim() }),
    columns: [
      { key: 'i_item_ID', label: '№', render: (row) => `#${row.i_item_ID}` },
      { key: 'i_name_ID', label: 'Наименование' },
      { key: 'i_number', label: 'Артикул' },
    ],
    rowName: (row) => row.i_name_ID,
    cascadeMessage: 'Вместе с автозапчастью будут удалены связанные поставки и история цен.',
    renderDetails: (item, lookups) => (
      <>
        <dl className="detail-grid">
          <div><dt>Идентификатор</dt><dd>#{item.i_item_ID}</dd></div>
          <div><dt>Наименование</dt><dd>{item.i_name_ID}</dd></div>
          <div><dt>Артикул</dt><dd>{item.i_number}</dd></div>
        </dl>
        <div className="related-grid">
          <section>
            <h3>Поставки</h3>
            {item.deliveries.length === 0 ? <p className="muted-copy">Связанных поставок нет.</p> : (
              <ul className="related-list">
                {item.deliveries.map((delivery) => {
                  const supplier = lookups.providers.find((entry) => entry.p_user_ID === delivery.d_provider_ID)
                  return <li key={delivery.d_delivery_ID}><strong>{formatDate(delivery.d_date)}</strong><span>{providerLabel(supplier)}</span><span>{delivery.d_quantity} шт.</span><span>{formatPrice(delivery.d_price)}</span></li>
                })}
              </ul>
            )}
          </section>
          <section>
            <h3>История цен</h3>
            {item.price_history.length === 0 ? <p className="muted-copy">Изменений цены пока нет.</p> : (
              <ul className="related-list">
                {item.price_history.map((record) => <li key={record.ph_record}><strong>{formatDate(record.ph_date)}</strong><span>{formatPrice(record.ph_old_price)} → {formatPrice(record.ph_new_price)}</span></li>)}
              </ul>
            )}
          </section>
        </div>
      </>
    ),
  },
  providers: {
    title: 'Поставщики',
    description: 'Контактные данные поставщиков и их поставки.',
    idField: 'p_user_ID',
    list: (_query, _filter, signal) => api.providers.list(signal),
    get: api.providers.get,
    create: api.providers.create,
    update: api.providers.update,
    remove: api.providers.remove,
    defaults: { p_name: '', p_adress: '', p_phone: '' },
    fields: [
      { name: 'p_name', label: 'Название поставщика', maxLength: 255 },
      { name: 'p_adress', label: 'Адрес', maxLength: 255 },
      { name: 'p_phone', label: 'Телефон', type: 'tel', maxLength: 20 },
    ],
    toPayload: (values) => ({ p_name: values.p_name.trim(), p_adress: values.p_adress.trim(), p_phone: values.p_phone.trim() }),
    columns: [
      { key: 'p_user_ID', label: '№', render: (row) => `#${row.p_user_ID}` },
      { key: 'p_name', label: 'Поставщик' },
      { key: 'p_adress', label: 'Адрес' },
      { key: 'p_phone', label: 'Телефон' },
    ],
    rowName: (row) => row.p_name,
    cascadeMessage: 'Вместе с поставщиком будут удалены связанные поставки.',
    renderDetails: (provider, lookups) => {
      const deliveries = lookups.deliveries.filter((entry) => entry.d_provider_ID === provider.p_user_ID)
      return (
        <>
          <dl className="detail-grid">
            <div><dt>Идентификатор</dt><dd>#{provider.p_user_ID}</dd></div>
            <div><dt>Адрес</dt><dd>{provider.p_adress}</dd></div>
            <div><dt>Телефон</dt><dd>{provider.p_phone}</dd></div>
          </dl>
          <h3>Поставки</h3>
          {deliveries.length === 0 ? <p className="muted-copy">Связанных поставок нет.</p> : (
            <ul className="related-list">
              {deliveries.map((delivery) => <li key={delivery.d_delivery_ID}><strong>{formatDate(delivery.d_date)}</strong><span>{delivery.item_name}</span><span>{delivery.d_quantity} шт.</span><span>{formatPrice(delivery.d_price)}</span></li>)}
            </ul>
          )}
        </>
      )
    },
  },
  deliveries: {
    title: 'Поставки',
    description: 'Поступления деталей от поставщиков.',
    idField: 'd_delivery_ID',
    list: (_query, _filter, signal) => api.deliveries.list(signal),
    get: api.deliveries.get,
    create: api.deliveries.create,
    update: api.deliveries.update,
    remove: api.deliveries.remove,
    defaults: { d_provider_ID: '', d_item_ID: '', d_date: '', d_quantity: '1', d_price: '' },
    fields: [
      { name: 'd_provider_ID', label: 'Поставщик', type: 'select', options: providerOptions },
      { name: 'd_item_ID', label: 'Автозапчасть', type: 'select', options: itemOptions },
      { name: 'd_date', label: 'Дата поставки', type: 'date' },
      { name: 'd_quantity', label: 'Количество', type: 'number', min: 1, step: 1, inputMode: 'numeric' },
      { name: 'd_price', label: 'Цена за единицу', inputMode: 'decimal', maxLength: 11, pattern: '[0-9]{1,8}(\\.[0-9]{1,2})?', title: 'Введите сумму до 99 999 999.99 с точкой перед копейками.', placeholder: '1250.50' },
    ],
    toPayload: (values) => ({
      d_provider_ID: Number(values.d_provider_ID),
      d_item_ID: Number(values.d_item_ID),
      d_date: values.d_date,
      d_quantity: Number(values.d_quantity),
      d_price: values.d_price.trim(),
    }),
    columns: [
      { key: 'd_delivery_ID', label: '№', render: (row) => `#${row.d_delivery_ID}` },
      { key: 'provider_name', label: 'Поставщик' },
      { key: 'item_name', label: 'Автозапчасть' },
      { key: 'd_date', label: 'Дата', render: (row) => formatDate(row.d_date) },
      { key: 'd_quantity', label: 'Количество', render: (row) => `${row.d_quantity} шт.` },
      { key: 'd_price', label: 'Цена', render: (row) => formatPrice(row.d_price) },
    ],
    rowName: (row) => `поставка №${row.d_delivery_ID}`,
    cascadeMessage: 'Для этой записи связанные данные не удаляются.',
    renderDetails: (delivery) => (
      <dl className="detail-grid">
        <div><dt>Идентификатор</dt><dd>#{delivery.d_delivery_ID}</dd></div>
        <div><dt>Поставщик</dt><dd>{delivery.provider_name}</dd></div>
        <div><dt>Автозапчасть</dt><dd>{delivery.item_name}</dd></div>
        <div><dt>Дата поставки</dt><dd>{formatDate(delivery.d_date)}</dd></div>
        <div><dt>Количество</dt><dd>{delivery.d_quantity} шт.</dd></div>
        <div><dt>Цена</dt><dd>{formatPrice(delivery.d_price)}</dd></div>
      </dl>
    ),
  },
  prices: {
    title: 'История цен',
    description: 'Зафиксированные изменения стоимости автозапчастей.',
    idField: 'ph_record',
    list: (_query, itemId, signal) => api.priceHistory.list(itemId, signal),
    get: api.priceHistory.get,
    create: api.priceHistory.create,
    update: api.priceHistory.update,
    remove: api.priceHistory.remove,
    filter: { options: itemOptions },
    defaults: { ph_item_ID: '', ph_date: '', ph_old_price: '', ph_new_price: '' },
    fields: [
      { name: 'ph_item_ID', label: 'Автозапчасть', type: 'select', options: itemOptions },
      { name: 'ph_date', label: 'Дата изменения', type: 'date' },
      { name: 'ph_old_price', label: 'Старая цена', inputMode: 'decimal', maxLength: 11, pattern: '[0-9]{1,8}(\\.[0-9]{1,2})?', title: 'Введите сумму до 99 999 999.99 с точкой перед копейками.' },
      { name: 'ph_new_price', label: 'Новая цена', inputMode: 'decimal', maxLength: 11, pattern: '[0-9]{1,8}(\\.[0-9]{1,2})?', title: 'Введите сумму до 99 999 999.99 с точкой перед копейками.' },
    ],
    toPayload: (values) => ({
      ph_item_ID: Number(values.ph_item_ID),
      ph_date: values.ph_date,
      ph_old_price: values.ph_old_price.trim(),
      ph_new_price: values.ph_new_price.trim(),
    }),
    columns: [
      { key: 'ph_record', label: '№', render: (row) => `#${row.ph_record}` },
      { key: 'ph_item_ID', label: 'Автозапчасть', render: (row, lookups) => itemLabel(lookups.items.find((item) => item.i_item_ID === row.ph_item_ID)) },
      { key: 'ph_date', label: 'Дата', render: (row) => formatDate(row.ph_date) },
      { key: 'ph_old_price', label: 'Старая цена', render: (row) => formatPrice(row.ph_old_price) },
      { key: 'ph_new_price', label: 'Новая цена', render: (row) => formatPrice(row.ph_new_price) },
    ],
    rowName: (row, lookups) => `изменение цены: ${itemLabel(lookups.items.find((item) => item.i_item_ID === row.ph_item_ID))}`,
    cascadeMessage: 'Для этой записи связанные данные не удаляются.',
    renderDetails: (record, lookups) => (
      <dl className="detail-grid">
        <div><dt>Автозапчасть</dt><dd>{itemLabel(lookups.items.find((item) => item.i_item_ID === record.ph_item_ID))}</dd></div>
        <div><dt>Дата изменения</dt><dd>{formatDate(record.ph_date)}</dd></div>
        <div><dt>Старая цена</dt><dd>{formatPrice(record.ph_old_price)}</dd></div>
        <div><dt>Новая цена</dt><dd>{formatPrice(record.ph_new_price)}</dd></div>
        <div><dt>Изменение</dt><dd>{Number(record.ph_new_price) > Number(record.ph_old_price) ? 'Цена выросла' : Number(record.ph_new_price) < Number(record.ph_old_price) ? 'Цена снизилась' : 'Цена не изменилась'}</dd></div>
      </dl>
    ),
  },
}

const navItems = [
  { id: 'items', label: 'Автозапчасти', note: 'позиции каталога' },
  { id: 'providers', label: 'Поставщики', note: 'контакты и адреса' },
  { id: 'deliveries', label: 'Поставки', note: 'даты, количество и цены' },
  { id: 'prices', label: 'История цен', note: 'изменения стоимости' },
]

export default function App() {
  const [section, setSection] = useState('home')
  const [mode, setMode] = useState(() => new URLSearchParams(window.location.search).get('view') === 'management' ? 'management' : 'storefront')
  const [overview, setOverview] = useState({ items: [], providers: [], deliveries: [], prices: [] })
  const [health, setHealth] = useState('loading')
  const [overviewError, setOverviewError] = useState('')
  const [revision, setRevision] = useState(0)
  const isTest = import.meta.env.MODE === 'test'

  useEffect(() => {
    function syncMode() {
      setMode(new URLSearchParams(window.location.search).get('view') === 'management' ? 'management' : 'storefront')
    }
    window.addEventListener('popstate', syncMode)
    return () => window.removeEventListener('popstate', syncMode)
  }, [])

  function navigateMode(nextMode) {
    const params = new URLSearchParams(window.location.search)
    if (nextMode === 'management') params.set('view', 'management')
    else params.delete('view')
    const search = params.toString()
    window.history.pushState({}, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`)
    setMode(nextMode)
  }

  useEffect(() => {
    if (mode !== 'management') return undefined
    const controller = new AbortController()
    async function loadOverview() {
      setOverviewError('')
      setHealth('loading')
      try {
        const [healthResult, items, providers, deliveries, prices] = await Promise.all([
          api.health(controller.signal),
          api.items.list('', controller.signal),
          api.providers.list(controller.signal),
          api.deliveries.list(controller.signal),
          api.priceHistory.list('', controller.signal),
        ])
        if (controller.signal.aborted) return
        setHealth(healthResult.status === 'ok' ? 'online' : 'offline')
        setOverview({ items, providers, deliveries, prices })
      } catch (error) {
        if (controller.signal.aborted) return
        setHealth('offline')
        setOverview({ items: [], providers: [], deliveries: [], prices: [] })
        setOverviewError(error.message)
      }
    }
    loadOverview()
    return () => controller.abort()
  }, [revision, mode])

  const lookups = {
    items: overview.items,
    providers: overview.providers,
    deliveries: overview.deliveries,
  }

  if (mode === 'storefront') {
    return <Storefront onOpenManagement={() => navigateMode('management')} isTest={isTest} />
  }

  return (
    <AppShell
      section={section}
      onNavigate={setSection}
      onOpenStorefront={() => navigateMode('storefront')}
      serverOnline={health === 'online'}
      isTest={isTest}
    >
      {section === 'home' ? (
        <section className="dashboard" aria-labelledby="page-title">
          <div className="dashboard-intro">
            <div>
              <p className="eyebrow">Магазин автозапчастей</p>
              <h1 id="page-title">Управление магазином</h1>
              <p className="page-description">Каталог деталей, поставщики и движение поставок в одном месте.</p>
            </div>
            <span className={`connection-card${health === 'online' ? ' connection-card-online' : ''}`}>
              <span className={`connection-dot${health === 'online' ? ' is-online' : ''}`} aria-hidden="true" />
              {health === 'loading' ? 'Проверяем сервер' : health === 'online' ? 'База данных доступна' : 'Сервер недоступен'}
            </span>
          </div>

          {overviewError && <p className="notice notice-error" role="alert">{overviewError}</p>}
          {health === 'offline' && (
            <button className="button button-secondary retry-button" type="button" onClick={() => setRevision((value) => value + 1)}>
              Проверить подключение ещё раз
            </button>
          )}

          <section className="overview-section" aria-labelledby="overview-title">
            <div className="section-title-row">
              <h2 id="overview-title">Данные в системе</h2>
              <span className="subtle-label">Показатели загружены из API</span>
            </div>
            <div className="overview-list">
              {navItems.map((item) => (
                <button className="overview-row" key={item.id} type="button" onClick={() => setSection(item.id)}>
                  <span className="overview-number" aria-label={`${overview[item.id]?.length ?? 0} записей`}>
                    {health === 'online' ? overview[item.id].length : '—'}
                  </span>
                  <span className="overview-copy"><strong>{item.label}</strong><small>{item.note}</small></span>
                  <span className="overview-arrow" aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </section>

          <section className="dashboard-note" aria-label="Назначение приложения">
            <div className="note-mark" aria-hidden="true">i</div>
            <p>Приложение показывает и редактирует записи существующей базы. Цены в истории хранятся отдельно от цен поставок.</p>
          </section>
        </section>
      ) : (
        <EntityPage
          key={section}
          config={resources[section]}
          lookups={lookups}
          onMutation={() => setRevision((value) => value + 1)}
        />
      )}
    </AppShell>
  )
}
