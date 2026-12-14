class HttpError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function invalid(message) {
  throw new HttpError(400, 'VALIDATION_ERROR', message);
}

function ensureObject(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('Тело запроса должно быть JSON-объектом.');
  }

  const unknownFields = Object.keys(value).filter((field) => !fields.includes(field));
  if (unknownFields.length > 0) {
    invalid(`Неизвестное поле: ${unknownFields[0]}.`);
  }
}

function parsePositiveInteger(value, fieldName) {
  let parsed;

  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      invalid(`Поле ${fieldName} должно быть целым положительным числом.`);
    }
    parsed = value;
  } else if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    parsed = Number(value);
  } else {
    invalid(`Поле ${fieldName} должно быть целым положительным числом.`);
  }

  if (parsed < 1 || parsed > 2147483647) {
    invalid(`Поле ${fieldName} выходит за допустимый диапазон INTEGER.`);
  }

  return parsed;
}

function requiredString(value, fieldName, maxLength) {
  if (typeof value !== 'string') {
    invalid(`Поле ${fieldName} должно быть строкой.`);
  }

  const normalized = value.trim();
  if (normalized.length === 0) {
    invalid(`Поле ${fieldName} не должно быть пустым.`);
  }
  if ([...normalized].length > maxLength) {
    invalid(`Поле ${fieldName} превышает длину ${maxLength} символов.`);
  }

  return normalized;
}

function optionalString(value, fieldName, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || [...value.trim()].length > maxLength) {
    invalid(`Поле ${fieldName} должно быть строкой не длиннее ${maxLength} символов.`);
  }
  return value.trim();
}

function calendarDate(value, fieldName) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid(`Поле ${fieldName} должно иметь формат YYYY-MM-DD.`);
  }

  const year = Number(value.slice(0, 4));
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (year < 1000 || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    invalid(`Поле ${fieldName} должно содержать корректную дату MySQL.`);
  }

  return value;
}

function decimalString(value, fieldName) {
  if (typeof value !== 'string') {
    invalid(`Поле ${fieldName} передавайте строкой с точностью до двух знаков.`);
  }

  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match || match[1].length > 8) {
    invalid(`Поле ${fieldName} должно быть неотрицательным числом DECIMAL(10,2).`);
  }

  return `${match[1]}.${(match[2] || '').padEnd(2, '0')}`;
}

function validateProvider(value) {
  const fields = ['p_name', 'p_adress', 'p_phone'];
  ensureObject(value, fields);
  return {
    p_name: requiredString(value.p_name, 'p_name', 255),
    p_adress: requiredString(value.p_adress, 'p_adress', 255),
    p_phone: requiredString(value.p_phone, 'p_phone', 20)
  };
}

function validateItem(value) {
  const fields = ['i_name_ID', 'i_number', 'manufacturer', 'category', 'description', 'compatible_car_ids'];
  ensureObject(value, fields);
  const compatibleCarIds = value.compatible_car_ids === undefined
    ? []
    : value.compatible_car_ids;
  if (!Array.isArray(compatibleCarIds) || compatibleCarIds.length > 100) {
    invalid('Поле compatible_car_ids должно содержать не более 100 идентификаторов автомобилей.');
  }
  const parsedCarIds = compatibleCarIds.map((id) => parsePositiveInteger(id, 'compatible_car_ids'));
  if (new Set(parsedCarIds).size !== parsedCarIds.length) {
    invalid('Список compatible_car_ids содержит повторяющиеся идентификаторы.');
  }
  return {
    i_name_ID: requiredString(value.i_name_ID, 'i_name_ID', 255),
    i_number: requiredString(value.i_number, 'i_number', 100),
    manufacturer: optionalString(value.manufacturer, 'manufacturer', 100),
    category: optionalString(value.category, 'category', 100),
    description: optionalString(value.description, 'description', 2000),
    compatible_car_ids: parsedCarIds
  };
}

function validateCar(value) {
  ensureObject(value, ['brand', 'model', 'year_from', 'year_to']);
  const parseYear = (year, fieldName) => {
    if (year === null || year === undefined || year === '') return null;
    const parsed = parsePositiveInteger(year, fieldName);
    if (parsed < 1886 || parsed > 9999) invalid(`Поле ${fieldName} должно быть годом от 1886 до 9999.`);
    return parsed;
  };
  const yearFrom = parseYear(value.year_from, 'year_from');
  const yearTo = parseYear(value.year_to, 'year_to');
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    invalid('Поле year_to не может быть меньше year_from.');
  }
  return {
    brand: requiredString(value.brand, 'brand', 100),
    model: requiredString(value.model, 'model', 100),
    year_from: yearFrom,
    year_to: yearTo
  };
}

function validateDelivery(value) {
  const fields = ['d_provider_ID', 'd_item_ID', 'd_date', 'd_quantity', 'd_price'];
  ensureObject(value, fields);
  return {
    d_provider_ID: parsePositiveInteger(value.d_provider_ID, 'd_provider_ID'),
    d_item_ID: parsePositiveInteger(value.d_item_ID, 'd_item_ID'),
    d_date: calendarDate(value.d_date, 'd_date'),
    d_quantity: parsePositiveInteger(value.d_quantity, 'd_quantity'),
    d_price: decimalString(value.d_price, 'd_price')
  };
}

function validatePriceHistory(value) {
  const fields = ['ph_item_ID', 'ph_date', 'ph_old_price', 'ph_new_price'];
  ensureObject(value, fields);
  return {
    ph_item_ID: parsePositiveInteger(value.ph_item_ID, 'ph_item_ID'),
    ph_date: calendarDate(value.ph_date, 'ph_date'),
    ph_old_price: value.ph_old_price === null || value.ph_old_price === ''
      ? null
      : decimalString(value.ph_old_price, 'ph_old_price'),
    ph_new_price: decimalString(value.ph_new_price, 'ph_new_price')
  };
}

function validatePriceChange(value) {
  ensureObject(value, ['ph_item_ID', 'ph_date', 'ph_new_price']);
  return {
    ph_item_ID: parsePositiveInteger(value.ph_item_ID, 'ph_item_ID'),
    ph_date: calendarDate(value.ph_date, 'ph_date'),
    ph_new_price: decimalString(value.ph_new_price, 'ph_new_price')
  };
}

function parseSearchQuery(value) {
  if (value === undefined) {
    return '';
  }
  if (typeof value !== 'string') {
    invalid('Параметр поиска должен быть строкой.');
  }

  const normalized = value.trim();
  if ([...normalized].length > 255) {
    invalid('Параметр поиска не должен превышать 255 символов.');
  }
  return normalized;
}

function parseCascadeConfirmation(value) {
  if (value === undefined || value === 'false') {
    return false;
  }
  if (value === 'true') {
    return true;
  }
  invalid('Параметр confirmCascade может иметь только значение true или false.');
}

module.exports = {
  HttpError,
  parsePositiveInteger,
  validateProvider,
  validateItem,
  validateDelivery,
  validatePriceHistory,
  validatePriceChange,
  validateCar,
  parseSearchQuery,
  parseCascadeConfirmation
};
