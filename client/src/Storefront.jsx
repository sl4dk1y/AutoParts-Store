import { useEffect, useState } from 'react'
import { api } from './api.js'
import { buildStorefrontLocation, isPlainLeftClick } from './storefront-navigation.js'
import './storefront.css'

function readLocation() {
  const params = new URLSearchParams(window.location.search)
  return {
    query: params.get('q') || '',
    itemId: params.get('item') || '',
  }
}

function writeLocation(query, itemId = '') {
  window.history.pushState({}, '', buildStorefrontLocation(window.location, query, itemId))
}

function formatPositionCount(value) {
  const lastTwoDigits = value % 100
  const lastDigit = value % 10
  const word = lastTwoDigits >= 11 && lastTwoDigits <= 14
    ? 'позиций'
    : lastDigit === 1
      ? 'позиция'
      : lastDigit >= 2 && lastDigit <= 4
        ? 'позиции'
        : 'позиций'
  return `${new Intl.NumberFormat('ru-RU').format(value)} ${word}`
}

function ProductCard({ item, query, onSelect }) {
  const href = buildStorefrontLocation({ pathname: '', search: '', hash: '' }, query, item.i_item_ID)
  return (
    <article className="store-product">
      <div className="store-product-copy">
        <h3>{item.i_name_ID}</h3>
        <p>Артикул <code>{item.i_number}</code></p>
      </div>
      <a
        className="store-product-link"
        href={href}
        onClick={(event) => {
          if (!isPlainLeftClick(event)) return
          event.preventDefault()
          onSelect(item.i_item_ID)
        }}
      >
        Подробнее <span aria-hidden="true">→</span>
      </a>
    </article>
  )
}

export default function Storefront({ onOpenManagement, isTest = false }) {
  const initialLocation = readLocation()
  const [query, setQuery] = useState(initialLocation.query)
  const [searchText, setSearchText] = useState(initialLocation.query)
  const [selectedId, setSelectedId] = useState(initialLocation.itemId)
  const [listRevision, setListRevision] = useState(0)
  const [detailRevision, setDetailRevision] = useState(0)
  const [items, setItems] = useState([])
  const [listStatus, setListStatus] = useState('loading')
  const [listError, setListError] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailStatus, setDetailStatus] = useState('idle')
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setListStatus('loading')
    setListError('')
    api.items.list(query, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return
        setItems(rows)
        setListStatus('ready')
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return
        setItems([])
        setListError(error.message)
        setListStatus('error')
      })
    return () => controller.abort()
  }, [query, listRevision])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      setDetailStatus('idle')
      setDetailError('')
      return undefined
    }

    const controller = new AbortController()
    const id = Number(selectedId)
    setDetail(null)
    setDetailStatus('loading')
    setDetailError('')
    if (!Number.isSafeInteger(id) || id < 1) {
      setDetailStatus('missing')
      return () => controller.abort()
    }

    api.items.list('', controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return
        const found = rows.find((item) => item.i_item_ID === id)
        setDetail(found || null)
        setDetailStatus(found ? 'ready' : 'missing')
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return
        setDetailError(error.message)
        setDetailStatus('error')
      })
    return () => controller.abort()
  }, [selectedId, detailRevision])

  useEffect(() => {
    if (!selectedId) return
    document.getElementById('product-title')?.scrollIntoView({ block: 'start' })
  }, [selectedId])

  useEffect(() => {
    function syncLocation() {
      const location = readLocation()
      setQuery(location.query)
      setSearchText(location.query)
      setSelectedId(location.itemId)
    }
    window.addEventListener('popstate', syncLocation)
    return () => window.removeEventListener('popstate', syncLocation)
  }, [])

  function submitSearch(event) {
    event.preventDefault()
    const value = searchText.trim()
    setQuery(value)
    setSearchText(value)
    setSelectedId('')
    setListRevision((revision) => revision + 1)
    writeLocation(value)
  }

  function refreshCatalog() {
    setListRevision((revision) => revision + 1)
  }

  function openDetails(itemId) {
    const value = String(itemId)
    setSelectedId(value)
    writeLocation(query, value)
  }

  function closeDetails() {
    setSelectedId('')
    writeLocation(query)
    document.getElementById('catalog')?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="storefront">
      <a className="skip-link" href="#main-content">К основному содержимому</a>
        <header className="store-header">
          <div className="store-header-inner">
            <a className="store-brand" href="/" aria-label="Детали, главная страница">
              <span className="store-brand-mark" aria-hidden="true">Д</span>
              <strong>Детали</strong>
            </a>
            <nav className="store-nav" aria-label="Навигация по витрине">
              <a href="#catalog">Каталог</a>
              {isTest && <span className="store-environment-badge">Тестовый сервер</span>}
              <button type="button" className="store-management-link" onClick={onOpenManagement}>Управление</button>
            </nav>
          </div>
        </header>

      <main id="main-content" className="store-main" tabIndex="-1">
          <form className="store-search" onSubmit={submitSearch} role="search">
            <label className="visually-hidden" htmlFor="store-search-input">Поиск по названию или артикулу</label>
            <input
              id="store-search-input"
              type="search"
              name="q"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Название или артикул"
              autoComplete="off"
            />
            <button type="submit">Найти</button>
          </form>

        {selectedId && (
          <section className="store-detail" aria-labelledby="product-title">
            <div className="store-detail-heading">
                <h2 id="product-title">Информация о детали</h2>
              <button className="store-back-button" type="button" onClick={closeDetails}>Назад к каталогу</button>
            </div>
            {detailStatus === 'loading' && <p className="store-message" role="status" aria-live="polite">Загружаем карточку…</p>}
            {detailStatus === 'error' && (
              <div className="store-message store-error" role="alert">
                <p>{detailError}</p>
                <button type="button" onClick={() => setDetailRevision((value) => value + 1)}>Повторить запрос</button>
              </div>
            )}
            {detailStatus === 'missing' && <p className="store-message" role="status" aria-live="polite">Эта автозапчасть больше не найдена в каталоге. Вернитесь к списку и выберите другую.</p>}
            {detailStatus === 'ready' && detail && (
              <dl className="store-detail-fields">
                <div><dt>Наименование</dt><dd>{detail.i_name_ID}</dd></div>
                <div><dt>Артикул</dt><dd><code>{detail.i_number}</code></dd></div>
                <div><dt>Идентификатор</dt><dd>№ {detail.i_item_ID}</dd></div>
              </dl>
            )}
          </section>
        )}

        <section id="catalog" className="store-catalog" aria-labelledby="catalog-title">
          <div className="store-catalog-heading">
              <h1 id="catalog-title">Каталог автозапчастей</h1>
              <div className="store-count-group">
                {listStatus === 'ready' && <p className="store-count">{formatPositionCount(items.length)}</p>}
                <button
                  className="store-refresh"
                  type="button"
                  onClick={refreshCatalog}
                  disabled={listStatus === 'loading'}
                  aria-label="Обновить каталог"
                  title="Обновить каталог"
                >
                  <span aria-hidden="true">↻</span>
                </button>
              </div>
          </div>
          {listStatus === 'loading' && <p className="store-message" role="status" aria-live="polite">Загружаем каталог…</p>}
          {listStatus === 'error' && (
            <div className="store-message store-error" role="alert">
              <p>{listError}</p>
              <button type="button" onClick={() => setListRevision((value) => value + 1)}>Повторить запрос</button>
            </div>
          )}
          {listStatus === 'ready' && items.length === 0 && (
            <p className="store-message" role="status" aria-live="polite">
              {query ? `По запросу «${query}» ничего не найдено. Проверьте название или артикул.` : 'В каталоге пока нет автозапчастей.'}
            </p>
          )}
          {listStatus === 'ready' && items.length > 0 && (
            <div className="store-product-grid">
                {items.map((item) => <ProductCard key={item.i_item_ID} item={item} query={query} onSelect={openDetails} />)}
            </div>
          )}
        </section>
      </main>
      <footer className="store-footer"><span>Детали</span></footer>
    </div>
  )
}
