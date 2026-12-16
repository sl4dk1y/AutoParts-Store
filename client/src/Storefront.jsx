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

const banners = [
  {
    title: 'Подбор по марке и модели',
    description: 'Цены и подбор по автомобилю показаны на демонстрационных данных.',
    image: '/parts-banner.svg',
  },
]

function uniqueValues(rows, field) {
  return [...new Set(rows.map((row) => row[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'))
}

function ProductCard({ item, query, onSelect }) {
  const href = buildStorefrontLocation({ pathname: '', search: '', hash: '' }, query, item.i_item_ID)
  return (
    <article className="store-product">
      <div className="store-product-copy">
        <h3>{item.i_name_ID}</h3>
        {(item.manufacturer || item.category) && <p className="store-product-details">{[item.manufacturer, item.category].filter(Boolean).join(' · ')}</p>}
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

export default function Storefront({ user, onNavigate, onLogout, authError, isTest = false }) {
  const initialLocation = readLocation()
  const [query, setQuery] = useState(initialLocation.query)
  const [searchText, setSearchText] = useState(initialLocation.query)
  const [selectedId, setSelectedId] = useState(initialLocation.itemId)
  const [listRevision, setListRevision] = useState(0)
  const [detailRevision, setDetailRevision] = useState(0)
  const [items, setItems] = useState([])
  const [filterItems, setFilterItems] = useState([])
  const [cars, setCars] = useState([])
  const [filters, setFilters] = useState({ brand: '', model: '', category: '', manufacturer: '' })
  const [listStatus, setListStatus] = useState('loading')
  const [listError, setListError] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailStatus, setDetailStatus] = useState('idle')
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([api.items.list('', controller.signal), api.cars.list(controller.signal)])
      .then(([rows, carRows]) => {
        if (controller.signal.aborted) return
        setFilterItems(rows)
        setCars(carRows)
      })
      .catch(() => {
        if (!controller.signal.aborted) setCars([])
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setListStatus('loading')
    setListError('')
    api.items.list(query, controller.signal, filters)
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
  }, [query, filters, listRevision])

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

    api.items.getStorefront(id, controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return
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

  function updateFilter(name, value) {
    setFilters((current) => ({
      ...current,
      [name]: value,
      ...(name === 'brand' ? { model: '' } : {}),
    }))
    setSelectedId('')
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
              {user ? <>
                <button type="button" className="store-management-link" onClick={() => onNavigate('account')}>{user.name}</button>
                {user.role === 'admin' && <button type="button" className="store-management-link" onClick={() => onNavigate('management')}>Управление</button>}
                <button type="button" className="store-management-link" onClick={onLogout}>Выйти</button>
              </> : <>
                <button type="button" className="store-management-link" onClick={() => onNavigate('login')}>Войти</button>
                <button type="button" className="store-management-link" onClick={() => onNavigate('register')}>Регистрация</button>
              </>}
            </nav>
          </div>
        </header>

      {authError && <p role="alert">{authError}</p>}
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

        <div className="store-filters" aria-label="Фильтры каталога">
          <label>
            <span>Марка</span>
            <select value={filters.brand} onChange={(event) => updateFilter('brand', event.target.value)}>
              <option value="">Все марки</option>
              {uniqueValues(cars, 'brand').map((brand) => <option key={brand} value={brand}>{brand}</option>)}
            </select>
          </label>
          <label>
            <span>Модель</span>
            <select value={filters.model} disabled={!filters.brand} onChange={(event) => updateFilter('model', event.target.value)}>
              <option value="">Все модели</option>
              {uniqueValues(cars.filter((car) => car.brand === filters.brand), 'model').map((model) => <option key={model} value={model}>{model}</option>)}
            </select>
          </label>
          <label>
            <span>Категория</span>
            <select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
              <option value="">Все категории</option>
              {uniqueValues(filterItems, 'category').map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label>
            <span>Производитель</span>
            <select value={filters.manufacturer} onChange={(event) => updateFilter('manufacturer', event.target.value)}>
              <option value="">Все производители</option>
              {uniqueValues(filterItems, 'manufacturer').map((manufacturer) => <option key={manufacturer} value={manufacturer}>{manufacturer}</option>)}
            </select>
          </label>
        </div>

        {banners.map((banner) => {
          const content = (
            <>
              <div><h2>{banner.title}</h2><p>{banner.description}</p></div>
              <img src={banner.image} width="120" height="78" alt="" />
            </>
          )
          return banner.href
            ? <a className="store-banner" key={banner.title} href={banner.href}>{content}</a>
            : <article className="store-banner" key={banner.title}>{content}</article>
        })}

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
              <>
                <dl className="store-detail-fields">
                  <div><dt>Наименование</dt><dd>{detail.i_name_ID}</dd></div>
                  <div><dt>Артикул</dt><dd><code>{detail.i_number}</code></dd></div>
                  <div><dt>Производитель</dt><dd>{detail.manufacturer || 'Не указан'}</dd></div>
                  <div><dt>Категория</dt><dd>{detail.category || 'Не указана'}</dd></div>
                  {detail.description && <div><dt>Описание</dt><dd>{detail.description}</dd></div>}
                </dl>
                <div className="store-fitment">
                  <h3>Совместимые автомобили</h3>
                  {detail.compatible_cars.length
                    ? <ul>{detail.compatible_cars.map((car) => <li key={car.car_id}>{car.brand} {car.model}</li>)}</ul>
                    : <p>Автомобили не указаны.</p>}
                  <p className="store-fitment-note">Демонстрационные связи не подтверждают техническую совместимость.</p>
                </div>
              </>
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
