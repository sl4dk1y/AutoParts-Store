const sections = [
  { id: 'home', title: 'Главная', short: 'Обзор', icon: 'home' },
  { id: 'items', title: 'Автозапчасти', short: 'Детали', icon: 'parts' },
  { id: 'cars', title: 'Автомобили', short: 'Авто', icon: 'car' },
  { id: 'providers', title: 'Поставщики', short: 'Поставщики', icon: 'provider' },
  { id: 'deliveries', title: 'Поставки', short: 'Поставки', icon: 'delivery' },
  { id: 'prices', title: 'История цен', short: 'Цены', icon: 'price' },
]

const iconPaths = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  parts: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.5 7.5 4 7.5-4M12 12v9" /></>,
  car: <><path d="m5 11 1.5-4h11L19 11l2 2v5h-2v2h-3v-2H8v2H5v-2H3v-5l2-2Z" /><path d="M6.5 11h11M6 15h.01M18 15h.01" /></>,
  provider: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" /></>,
  delivery: <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" /><circle cx="7" cy="19" r="2" /><circle cx="18" cy="19" r="2" /></>,
  price: <><path d="M4 17 9 12l3 3 7-8" /><path d="M14 7h5v5M4 21h16" /></>,
}

function NavIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" className="nav-icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {iconPaths[name]}
    </svg>
  )
}

function Navigation({ section, onNavigate, mobile = false }) {
  return (
    <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="Разделы приложения">
      {sections.map((item) => (
        <button
          className={`nav-link${section === item.id ? ' is-active' : ''}`}
          type="button"
          key={item.id}
          aria-current={section === item.id ? 'page' : undefined}
          onClick={() => onNavigate(item.id)}
        >
          <NavIcon name={item.icon} />
          <span className={mobile ? 'desktop-label' : undefined}>{item.title}</span>
          {mobile && <span className="mobile-label">{item.short}</span>}
        </button>
      ))}
    </nav>
  )
}

export default function AppShell({ section, onNavigate, onOpenStorefront, onLogout, user, serverOnline, isTest, children }) {
  return (
    <>
      <a className="skip-link" href="#main-content">К основному содержимому</a>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand-lockup" aria-label="Магазин автозапчастей">
            <span className="brand-mark" aria-hidden="true">А</span>
            <span><strong>Детали</strong><small>учёт магазина</small></span>
          </div>
          <Navigation section={section} onNavigate={onNavigate} />
          <div className="sidebar-footer">
            <span className={`connection-dot${serverOnline ? ' is-online' : ''}`} aria-hidden="true" />
            <span>{serverOnline ? 'Сервер доступен' : 'Нет связи с сервером'}</span>
          </div>
        </aside>
        <div className="main-column">
          <header className="topbar">
            <span className="mobile-brand">Детали</span>
            <div className="topbar-status">
              <button className="storefront-switch" type="button" onClick={onOpenStorefront}>Витрина магазина</button>
              {user && <span>{user.name}</span>}
              <button className="storefront-switch" type="button" onClick={onLogout}>Выйти</button>
              {isTest && <span className="environment-badge">Тестовый сервер</span>}
              <span className={`status-label${serverOnline ? ' status-online' : ' status-offline'}`}>
                <span className={`connection-dot${serverOnline ? ' is-online' : ''}`} aria-hidden="true" />
                {serverOnline ? 'На связи' : 'Офлайн'}
              </span>
            </div>
          </header>
          <main id="main-content" className="main-content" tabIndex="-1">
            {children}
          </main>
        </div>
      </div>
      <Navigation section={section} onNavigate={onNavigate} mobile />
    </>
  )
}
