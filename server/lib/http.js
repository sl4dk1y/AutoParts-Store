const { HttpError } = require('./validation');

const PUBLIC_ERROR_STATUS = new Map([
  ['UNAUTHORIZED', 401],
  ['FORBIDDEN', 403],
  ['CSRF_REJECTED', 403],
  ['INVALID_CREDENTIALS', 401],
  ['USERNAME_TAKEN', 409],
  ['TOO_MANY_REQUESTS', 429],
  ['SERVICE_BUSY', 503],
  ['VALIDATION_ERROR', 400],
  ['INVALID_JSON', 400],
  ['NOT_FOUND', 404],
  ['CASCADE_CONFIRMATION_REQUIRED', 409],
  ['DATA_CONFLICT', 409],
  ['PAYLOAD_TOO_LARGE', 413]
]);
const INTERNAL_ERROR_MESSAGE = 'Внутренняя ошибка сервера.';

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function sendError(res, error) {
  const isPublicError = error instanceof HttpError && PUBLIC_ERROR_STATUS.has(error.code);
  const code = isPublicError ? error.code : 'INTERNAL_ERROR';
  const body = {
    error: {
      code,
      message: isPublicError ? error.message : INTERNAL_ERROR_MESSAGE
    }
  };
  if (code === 'CASCADE_CONFIRMATION_REQUIRED' && error.details !== undefined) {
    body.error.details = error.details;
  }
  return res.status(isPublicError ? PUBLIC_ERROR_STATUS.get(code) : 500).json(body);
}

function notFound(message = 'Запись не найдена.') {
  return new HttpError(404, 'NOT_FOUND', message);
}

function databaseConflict() {
  return new HttpError(409, 'DATA_CONFLICT', 'Операцию нельзя выполнить из-за связанных данных.');
}

function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error?.type === 'entity.parse.failed' && error.status === 400) {
    return sendError(res, new HttpError(400, 'INVALID_JSON', 'Тело запроса содержит некорректный JSON.'));
  }
  if (error?.type === 'entity.too.large' && (error.status === 413 || error.statusCode === 413)) {
    return sendError(res, new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Тело запроса превышает допустимый размер 100 КБ.'));
  }
  if (error?.code === 'ER_NO_REFERENCED_ROW_2' || error?.code === 'ER_ROW_IS_REFERENCED_2') {
    return sendError(res, databaseConflict());
  }
  if (error?.code === 'ER_DUP_ENTRY') {
    return sendError(res, new HttpError(409, 'DATA_CONFLICT', 'Запись конфликтует с существующими данными.'));
  }
  if (error instanceof HttpError && PUBLIC_ERROR_STATUS.has(error.code)) {
    return sendError(res, error);
  }

  console.error('Ошибка обработки запроса:', error?.name || 'неизвестная ошибка');
  return sendError(res, new Error(INTERNAL_ERROR_MESSAGE));
}

module.exports = { asyncRoute, sendError, notFound, databaseConflict, handleError };
