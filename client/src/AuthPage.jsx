import { useState } from 'react'
import { api } from './api.js'

export default function AuthPage({ page, user, onNavigate, onLogin, onLogout }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const register = page === 'register'

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = Object.fromEntries(form.entries())
    setError('')
    setBusy(true)
    try {
      const current = await (register ? api.auth.register(body) : api.auth.login(body))
      onLogin(current)
    } catch (failure) {
      setError(failure.message)
    } finally { setBusy(false) }
  }

  return (
    <main id="main-content" className="auth-page">
      <section className="auth-panel">
        {page === 'account' && user ? (
          <>
            <h1>Личный кабинет</h1>
            <dl className="auth-info">
              <div><dt>Имя</dt><dd>{user.name}</dd></div>
              <div><dt>Логин</dt><dd>{user.username}</dd></div>
              <div><dt>Роль</dt><dd>{user.role === 'admin' ? 'Администратор' : 'Клиент'}</dd></div>
            </dl>
            <button type="button" onClick={onLogout}>Выйти</button>
          </>
        ) : (
          <>
            <h1>{register ? 'Регистрация' : 'Вход'}</h1>
            <form onSubmit={submit}>
              {register && <label>Имя<input name="name" autoComplete="name" maxLength={100} required /></label>}
              <label>Логин<input name="username" autoComplete="username" spellCheck={false} minLength={3} maxLength={40} pattern="[a-zA-Z0-9_]+" required /></label>
              <label>Пароль<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : 1} maxLength={128} required /></label>
              {error && <p role="alert">{error}</p>}
              <button type="submit" disabled={busy}>{busy ? 'Подождите…' : register ? 'Создать аккаунт' : 'Войти'}</button>
            </form>
            <button className="auth-link" type="button" onClick={() => onNavigate(register ? 'login' : 'register')}>
              {register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
            </button>
          </>
        )}
        <button className="auth-link" type="button" onClick={() => onNavigate('storefront')}>В каталог</button>
      </section>
    </main>
  )
}
