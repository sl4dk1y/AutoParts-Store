const assert = require('node:assert/strict');
const test = require('node:test');

let validation;
try {
  validation = require('../lib/validation');
} catch {
  validation = null;
}

function method(name) {
  assert.ok(validation, 'validation module has not been implemented yet');
  assert.equal(typeof validation[name], 'function', `${name} must be exported`);
  return validation[name];
}

function isBadRequest(error) {
  return error && error.statusCode === 400 && error.code === 'VALIDATION_ERROR';
}

test('accepts positive signed INTEGER identifiers', () => {
  const parsePositiveInteger = method('parsePositiveInteger');
  assert.equal(parsePositiveInteger('1', 'id'), 1);
  assert.equal(parsePositiveInteger(2147483647, 'id'), 2147483647);
});

test('rejects invalid and out-of-range identifiers', () => {
  const parsePositiveInteger = method('parsePositiveInteger');
  for (const value of ['0', '-1', '1.5', '01', '2147483648', '', null]) {
    assert.throws(() => parsePositiveInteger(value, 'id'), isBadRequest);
  }
});

test('validates and trims provider fields using SQL column limits', () => {
  const validateProvider = method('validateProvider');
  assert.deepEqual(validateProvider({
    p_name: '  Поставщик  ',
    p_adress: '  Москва  ',
    p_phone: '  +7 123  '
  }), {
    p_name: 'Поставщик',
    p_adress: 'Москва',
    p_phone: '+7 123'
  });
  assert.throws(() => validateProvider({ p_name: ' ', p_adress: 'Москва', p_phone: '123' }), isBadRequest);
  assert.throws(() => validateProvider({ p_name: 'x'.repeat(256), p_adress: 'Москва', p_phone: '123' }), isBadRequest);
  assert.throws(() => validateProvider({ p_name: 'Имя', p_adress: 'Москва', p_phone: '1'.repeat(21) }), isBadRequest);
});

test('validates item field names and limits', () => {
  const validateItem = method('validateItem');
  assert.deepEqual(validateItem({ i_name_ID: 'Фильтр', i_number: 'A-100' }), {
    i_name_ID: 'Фильтр',
    i_number: 'A-100',
    manufacturer: '',
    category: '',
    description: '',
    compatible_car_ids: []
  });
  assert.throws(() => validateItem({ i_name_ID: 'Фильтр', i_number: 'A-100', i_item_ID: 1 }), isBadRequest);
  assert.throws(() => validateItem({ i_name_ID: 'x'.repeat(256), i_number: 'A-100' }), isBadRequest);
});

test('validates delivery ids, calendar date, quantity, and decimal string', () => {
  const validateDelivery = method('validateDelivery');
  assert.deepEqual(validateDelivery({
    d_provider_ID: '4',
    d_item_ID: 5,
    d_date: '2024-02-29',
    d_quantity: '10',
    d_price: '123.4'
  }), {
    d_provider_ID: 4,
    d_item_ID: 5,
    d_date: '2024-02-29',
    d_quantity: 10,
    d_price: '123.40'
  });
  assert.throws(() => validateDelivery({
    d_provider_ID: 4, d_item_ID: 5, d_date: '2023-02-29', d_quantity: 1, d_price: '1.00'
  }), isBadRequest);
});

test('validates price history and normalizes decimal strings', () => {
  const validatePriceHistory = method('validatePriceHistory');
  assert.deepEqual(validatePriceHistory({
    ph_item_ID: '2',
    ph_date: '2025-01-31',
    ph_old_price: '0',
    ph_new_price: '99999999.99'
  }), {
    ph_item_ID: 2,
    ph_date: '2025-01-31',
    ph_old_price: '0.00',
    ph_new_price: '99999999.99'
  });
});

test('rejects invalid monetary values without floating point coercion', () => {
  const validatePriceHistory = method('validatePriceHistory');
  for (const value of ['-1.00', '1.234', '100000000.00', '1e2', 10.5]) {
    assert.throws(() => validatePriceHistory({
      ph_item_ID: 1,
      ph_date: '2025-01-31',
      ph_old_price: value,
      ph_new_price: '1.00'
    }), isBadRequest);
  }
  assert.equal(validatePriceHistory({
    ph_item_ID: 1,
    ph_date: '2025-01-31',
    ph_old_price: null,
    ph_new_price: '1.00'
  }).ph_old_price, null)
});

test('validates cars and their production years', () => {
  const validateCar = method('validateCar');
  assert.deepEqual(validateCar({ brand: 'Toyota', model: 'Corolla', year_from: '2010', year_to: 2020 }), {
    brand: 'Toyota', model: 'Corolla', year_from: 2010, year_to: 2020
  });
  assert.throws(() => validateCar({ brand: 'Toyota', model: 'Corolla', year_from: 2020, year_to: 2010 }), isBadRequest);
  assert.throws(() => validateCar({ brand: 'Toyota', model: 'Corolla', year_from: 1885, year_to: null }), isBadRequest);
});

test('validates a new price change independently from historical correction', () => {
  const validatePriceChange = method('validatePriceChange');
  assert.deepEqual(validatePriceChange({ ph_item_ID: '3', ph_date: '2024-02-29', ph_new_price: '12.3' }), {
    ph_item_ID: 3, ph_date: '2024-02-29', ph_new_price: '12.30'
  });
  assert.throws(() => validatePriceChange({ ph_item_ID: 3, ph_date: '2023-02-29', ph_new_price: '12.30' }), isBadRequest);
});

test('validates optional search text and caps it to a column-sized query', () => {
  const parseSearchQuery = method('parseSearchQuery');
  assert.equal(parseSearchQuery(undefined), '');
  assert.equal(parseSearchQuery('  фильтр  '), 'фильтр');
  assert.throws(() => parseSearchQuery('x'.repeat(256)), isBadRequest);
  assert.throws(() => parseSearchQuery(['a', 'b']), isBadRequest);
});

test('accepts only literal cascade confirmation values', () => {
  const parseCascadeConfirmation = method('parseCascadeConfirmation');
  assert.equal(parseCascadeConfirmation(undefined), false);
  assert.equal(parseCascadeConfirmation('false'), false);
  assert.equal(parseCascadeConfirmation('true'), true);
  for (const value of ['yes', '1', '', ['true']]) {
    assert.throws(() => parseCascadeConfirmation(value), isBadRequest);
  }
});
