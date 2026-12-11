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

function PartMark() {
  return (
    <svg className="store-part-mark" viewBox="0 0 160 160" fill="none" aria-hidden="true">
      <path d="M80 9 141 44v72l-61 35-61-35V44L80 9Z" />
      <path d="M80 33 120 56v48l-40 23-40-23V56l40-23Z" />
      <path d="M80 55 99 66v22l-19 11-19-11V66l19-11Z" />
      <path d="M20 44 80 80l60-36M20 116l60-36 60 36M80 80v71" />
      <circle cx="80" cy="80" r="5" />
    </svg>
  )
}

function ProductCard({ item, query, onSelect }) {
  const href = buildStorefrontLocation({ pathname: '', search: '', hash: '' }, query, item.i_item_ID)
  return (
    <article className="store-product">
      <div className="store-product-meta">
        <span>Автозапчасть</span>
        <span>№ {item.i_item_ID}</span>
      </div>
      <div className="store-product-symbol" aria-hidden="true"><PartMark /></div>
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
        Подробнее <span aria-hidden="true">↗</span>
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
        <a className="store-brand" href="/" aria-label="Детали, главная страница">
          <span className="store-brand-mark" aria-hidden="true">Д</span>
          <span><strong>Детали</strong><small>магазин автозапчастей</small></span>
        </a>
        <nav className="store-nav" aria-label="Навигация по витрине">
          <a href="#catalog">Каталог</a>
          <button type="button" className="store-management-link" onClick={onOpenManagement}>Управление</button>
        </nav>
      </header>

      <main id="main-content" className="store-main" tabIndex="-1">
        <section className="store-hero" aria-labelledby="store-title">
          <div className="store-hero-copy">
            <div className="store-hero-labels">
              <p className="store-kicker"><span aria-hidden="true" /> Каталог магазина</p>
              {isTest && <span className="store-environment-badge">Тестовый сервер</span>}
            </div>
            <h1 id="store-title">Найдите нужную деталь</h1>
            <p className="store-hero-description">Просматривайте наименования и артикулы из каталога магазина.</p>
            <form className="store-search" onSubmit={submitSearch} role="search">
              <label className="visually-hidden" htmlFor="store-search-input">Поиск по названию или артикулу</label>
              <input
                id="store-search-input"
                type="search"
                name="q"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Название или артикул…"
                autoComplete="off"
              />
              <button type="submit">Найти</button>
            </form>
            <a className="store-hero-anchor" href="#catalog">Перейти к каталогу <span aria-hidden="true">↓</span></a>
          </div>
          <div className="store-hero-graphic" role="img" aria-label="Схематичное изображение детали">
            <div className="store-hero-index"><span>КАТАЛОГ</span><strong>Детали и артикулы</strong></div>
            <PartMark />
            <div className="store-hero-stamp"><span aria-hidden="true">●</span> данные MySQL</div>
            <div className="store-hero-rule" aria-hidden="true" />
          </div>
        </section>

        {selectedId && (
          <section className="store-detail" aria-labelledby="product-title">
            <div className="store-detail-heading">
              <div><p className="store-kicker">Карточка автозапчасти</p><h2 id="product-title">Сведения о детали</h2></div>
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
            <div><p className="store-kicker">Ассортимент</p><h2 id="catalog-title">Каталог автозапчастей</h2></div>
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
          <p className="store-catalog-note">Витрина показывает данные каталога. Цены продажи и складские остатки в базе не ведутся.</p>
        </section>
      </main>
      <footer className="store-footer"><span>Детали</span><span>Локальный учебный каталог автозапчастей</span></footer>
    </div>
  )
}
