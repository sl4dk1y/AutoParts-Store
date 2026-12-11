import { useEffect, useRef, useState } from 'react'

const cascadeLabels = {
  deliveries: 'поставок',
  price_history: 'записей истории цен',
}

export default function EntityPage({ config, lookups, onMutation }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const [activeSearch, setActiveSearch] = useState('')
  const [filterValue, setFilterValue] = useState('')
  const [formState, setFormState] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [details, setDetails] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deletePhase, setDeletePhase] = useState('confirm')
  const [cascadeInfo, setCascadeInfo] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [rowRevision, setRowRevision] = useState(0)
  const dialogRef = useRef(null)
  const detailRequestRef = useRef(null)
  const mutationLockRef = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    async function loadRows() {
      try {
        const result = await config.list(activeSearch, filterValue, controller.signal)
        if (!controller.signal.aborted) setRows(result)
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error.message)
          setRows([])
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    loadRows()
    return () => controller.abort()
  }, [config, activeSearch, filterValue, rowRevision])

  useEffect(() => () => detailRequestRef.current?.abort(), [])

  useEffect(() => {
    if (deleteTarget && dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal()
    }
  }, [deleteTarget])

  function startCreate() {
    if (mutationLockRef.current || formLoading) return
    detailRequestRef.current?.abort()
    detailRequestRef.current = null
    setDetailLoading(false)
    setFormLoading(false)
    setDetails(null)
    setMessage('')
    setFormError('')
    setFormState({ mode: 'create', values: { ...config.defaults } })
  }

  async function startEdit(row) {
    if (mutationLockRef.current || formLoading) return
    detailRequestRef.current?.abort()
    const controller = new AbortController()
    detailRequestRef.current = controller
    setMessage('')
    setFormError('')
    setDetails(null)
    setFormState(null)
    setDetailLoading(false)
    setLoadError('')
    setFormLoading(true)
    try {
      const record = await config.get(row[config.idField], controller.signal)
      if (!controller.signal.aborted) setFormState({ mode: 'edit', record, values: { ...record } })
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error.message)
    } finally {
      if (detailRequestRef.current === controller) {
        detailRequestRef.current = null
        setFormLoading(false)
      }
    }
  }

  async function showDetails(row) {
    if (mutationLockRef.current || formLoading || formState) return
    detailRequestRef.current?.abort()
    const controller = new AbortController()
    detailRequestRef.current = controller
    setDetailLoading(true)
    setDetails(null)
    setLoadError('')
    try {
      const record = await config.get(row[config.idField], controller.signal)
      if (!controller.signal.aborted) setDetails(record)
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error.message)
    } finally {
      if (detailRequestRef.current === controller) {
        detailRequestRef.current = null
        setDetailLoading(false)
      }
    }
  }

  async function submitForm(event) {
    event.preventDefault()
    if (mutationLockRef.current || !formState) return
    mutationLockRef.current = true
    const currentForm = formState
    setSaving(true)
    setFormError('')
    try {
      const payload = config.toPayload(currentForm.values)
      if (currentForm.mode === 'edit') {
        await config.update(currentForm.record[config.idField], payload)
        setMessage('Изменения сохранены.')
      } else {
        await config.create(payload)
        setMessage('Запись добавлена.')
      }
      setFormState(null)
      setDetails(null)
      setRowRevision((value) => value + 1)
      onMutation()
    } catch (error) {
      setFormError(error.message)
    } finally {
      mutationLockRef.current = false
      setSaving(false)
    }
  }

  function requestDelete(row) {
    if (mutationLockRef.current || saving || deleting || formLoading || formState) return
    detailRequestRef.current?.abort()
    detailRequestRef.current = null
    setDetailLoading(false)
    setDetails(null)
    setMessage('')
    setDeletePhase('confirm')
    setCascadeInfo(null)
    setDeleteTarget(row)
  }

  async function deleteRecord(confirmCascade = false) {
    if (mutationLockRef.current || !deleteTarget) return
    mutationLockRef.current = true
    const target = deleteTarget
    setDeleting(true)
    setLoadError('')
    try {
      await config.remove(target[config.idField], confirmCascade)
      setDeleteTarget(null)
      setDetails(null)
      setMessage('Запись удалена.')
      setRowRevision((value) => value + 1)
      onMutation()
    } catch (error) {
      if (error.code === 'CASCADE_CONFIRMATION_REQUIRED') {
        setCascadeInfo(error.details || {})
        setDeletePhase('cascade')
      } else {
        setDeleteTarget(null)
        setLoadError(error.message)
      }
    } finally {
      mutationLockRef.current = false
      setDeleting(false)
    }
  }

  function submitSearch(event) {
    event.preventDefault()
    setActiveSearch(searchValue.trim())
  }

  function changeFilter(value) {
    setFilterValue(value)
  }

  function closeForm() {
    if (saving || mutationLockRef.current) return
    setFormState(null)
    setFormError('')
  }

  function closeDetails() {
    detailRequestRef.current?.abort()
    detailRequestRef.current = null
    setDetailLoading(false)
    setDetails(null)
  }

  function fieldOptions(field) {
    return typeof field.options === 'function' ? field.options(lookups) : field.options || []
  }

  function updateField(name, value) {
    setFormState((current) => ({
      ...current,
      values: { ...current.values, [name]: value },
    }))
  }

  const rowName = deleteTarget ? config.rowName(deleteTarget, lookups) : ''
  const cascadeCounts = cascadeInfo
    ? Object.entries(cascadeInfo).filter(([, count]) => Number(count) > 0)
    : []

  return (
    <div className="resource-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Справочник</p>
          <h1>{config.title}</h1>
          <p className="page-description">{config.description}</p>
        </div>
        <button className="button button-primary" type="button" onClick={startCreate} disabled={saving || deleting || formLoading || Boolean(formState)}>
          <span aria-hidden="true">＋</span> Добавить
        </button>
      </div>

      {message && <p className="notice notice-success" role="status" aria-live="polite">{message}</p>}
      {loadError && <p className="notice notice-error" role="alert">{loadError}</p>}

      <div className="toolbar">
        {config.search && (
          <form className="search-form" onSubmit={submitSearch} role="search">
            <label className="sr-only" htmlFor="item-search">Поиск по названию или артикулу</label>
            <input
              id="item-search"
              type="search"
              maxLength={255}
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Название или артикул"
            />
            <button className="button button-secondary" type="submit">Найти</button>
            {activeSearch && (
              <button
                className="button button-quiet"
                type="button"
              disabled={saving || deleting}
              onClick={() => {
                setSearchValue('')
                setActiveSearch('')
              }}
              >
                Сбросить
              </button>
            )}
          </form>
        )}
        {config.filter && (
          <label className="filter-control">
            <span>Автозапчасть</span>
            <select value={filterValue} onChange={(event) => changeFilter(event.target.value)} disabled={saving || deleting}>
              <option value="">Все детали</option>
              {fieldOptions(config.filter).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}
        <p className="row-count" aria-live="polite">
          {loading ? 'Загрузка…' : `Всего записей: ${rows.length}`}
        </p>
      </div>

      <section className="table-panel" aria-label={`Список: ${config.title}`} aria-busy={loading}>
        {loading ? (
          <div className="loading-state"><span className="spinner" aria-hidden="true" />Загружаем данные</div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <span className="empty-mark" aria-hidden="true">—</span>
            <h2>{activeSearch ? 'Ничего не найдено' : 'Записей пока нет'}</h2>
            <p>{activeSearch ? 'Измените запрос и попробуйте ещё раз.' : 'Добавьте первую запись в этот раздел.'}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {config.columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}
                  <th scope="col"><span className="sr-only">Действия</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const id = row[config.idField]
                  return (
                    <tr key={id}>
                      {config.columns.map((column, index) => (
                        index === 0
                          ? <th key={column.key} scope="row">{column.render ? column.render(row, lookups) : row[column.key]}</th>
                          : <td key={column.key}>{column.render ? column.render(row, lookups) : row[column.key]}</td>
                      ))}
                      <td className="row-actions">
                          <button className="text-button" type="button" onClick={() => showDetails(row)} disabled={loading || saving || deleting || formLoading || Boolean(formState)} aria-label={`Подробнее: ${config.rowName(row, lookups)}`}>Подробнее</button>
                          <button className="icon-button" type="button" onClick={() => startEdit(row)} disabled={loading || saving || deleting || formLoading || Boolean(formState)} aria-label={`Изменить: ${config.rowName(row, lookups)}`}>Изменить</button>
                          <button className="icon-button danger-text" type="button" onClick={() => requestDelete(row)} disabled={loading || saving || deleting || formLoading || Boolean(formState)} aria-label={`Удалить: ${config.rowName(row, lookups)}`}>Удалить</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formLoading && <p className="inline-status" role="status">Загружаем запись для изменения…</p>}
      {detailLoading && <p className="inline-status" role="status">Загружаем сведения…</p>}
      {details && (
        <section className="detail-panel" aria-labelledby="detail-title">
          <div className="detail-heading">
            <div>
              <p className="eyebrow">Карточка записи</p>
              <h2 id="detail-title">{config.rowName(details, lookups)}</h2>
            </div>
              <button className="button button-quiet" type="button" onClick={closeDetails}>Закрыть</button>
          </div>
          {config.renderDetails(details, lookups)}
        </section>
      )}

      {formState && (
        <section className="editor-panel" aria-labelledby="form-title">
          <div className="detail-heading">
            <div>
              <p className="eyebrow">{formState.mode === 'edit' ? 'Изменение данных' : 'Новая запись'}</p>
              <h2 id="form-title">{formState.mode === 'edit' ? 'Изменить запись' : 'Добавить запись'}</h2>
            </div>
              <button className="button button-quiet" type="button" onClick={closeForm} disabled={saving}>Отмена</button>
          </div>
          <form className="record-form" onSubmit={submitForm}>
            {config.fields.map((field) => (
              <label className="form-field" key={field.name}>
                <span>{field.label}</span>
                {field.type === 'select' ? (
                  <select
                    name={field.name}
                    value={formState.values[field.name] ?? ''}
                    required
                      disabled={saving}
                    onChange={(event) => updateField(field.name, event.target.value)}
                  >
                    <option value="" disabled>Выберите значение</option>
                    {fieldOptions(field).map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    name={field.name}
                    type={field.type || 'text'}
                    value={formState.values[field.name] ?? ''}
                    required
                    disabled={saving}
                    maxLength={field.maxLength}
                    pattern={field.pattern}
                    title={field.title}
                    min={field.min}
                    step={field.step}
                    inputMode={field.inputMode}
                    autoComplete={field.autoComplete || 'off'}
                    placeholder={field.placeholder || ''}
                    onChange={(event) => updateField(field.name, event.target.value)}
                  />
                )}
              </label>
            ))}
            {formError && <p className="notice notice-error form-error" role="alert">{formError}</p>}
            <div className="form-actions">
              <button className="button button-primary" type="submit" disabled={saving}>
                {saving ? 'Сохраняем…' : formState.mode === 'edit' ? 'Сохранить' : 'Добавить запись'}
              </button>
                <button className="button button-secondary" type="button" onClick={closeForm} disabled={saving}>Отмена</button>
            </div>
          </form>
        </section>
      )}

      {deleteTarget && (
        <dialog
          className="confirm-dialog"
          ref={dialogRef}
          aria-labelledby="delete-title"
          onCancel={(event) => {
            event.preventDefault()
            if (!deleting) setDeleteTarget(null)
          }}
        >
          <div className="dialog-content">
            <p className="eyebrow">Подтверждение</p>
            <h2 id="delete-title">{deletePhase === 'cascade' ? 'Удалить связанные записи?' : 'Удалить запись?'}</h2>
            {deletePhase === 'cascade' ? (
              <>
                <p>{config.cascadeMessage}</p>
                <ul className="cascade-counts">
                  {cascadeCounts.map(([name, count]) => (
                    <li key={name}><strong>{count}</strong> {cascadeLabels[name] || name}</li>
                  ))}
                </ul>
                <p className="dialog-warning">После подтверждения связанные записи тоже будут удалены.</p>
              </>
            ) : (
              <p>Запись «{rowName}» будет удалена. Продолжить?</p>
            )}
            <div className="form-actions">
              <button
                className="button button-danger"
                type="button"
                disabled={deleting}
                onClick={() => deleteRecord(deletePhase === 'cascade')}
              >
                {deleting ? 'Удаляем…' : deletePhase === 'cascade' ? 'Удалить вместе со связанными' : 'Удалить'}
              </button>
              <button className="button button-secondary" type="button" disabled={deleting} onClick={() => setDeleteTarget(null)}>Отмена</button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  )
}
