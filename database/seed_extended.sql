-- Запускать после seed.sql на пустой установке или после миграции основной базы.
-- Скрипт наполняет только details_store и может выполняться повторно.
USE details_store;
SELECT DATABASE() AS selected_database;
START TRANSACTION;

-- Описания дополняют исходные записи и не меняют их названия и артикулы.
UPDATE items SET manufacturer = 'Не указан', category = 'Подшипники',
    description = 'Подшипник типоразмера 6205. Изготовитель в исходных данных не указан; перед заказом сверяйте размеры и исполнение.'
WHERE i_item_ID = 1;
UPDATE items SET manufacturer = 'GATES', category = 'Ремни',
    description = 'Маркировка сохранена из исходной записи. Назначение и размеры ремня следует сверить с каталогом производителя.'
WHERE i_item_ID = 2;
UPDATE items SET manufacturer = 'MANN-FILTER', category = 'Масляные фильтры',
    description = 'Фильтр из исходного набора. Применимость проверяйте по каталогу производителя и VIN автомобиля.'
WHERE i_item_ID = 3;
UPDATE items SET manufacturer = 'NGK', category = 'Свечи зажигания',
    description = 'Свеча зажигания из исходного набора. Подбор для конкретного двигателя требует сверки с каталогом NGK.'
WHERE i_item_ID = 4;
UPDATE items SET manufacturer = 'Brembo', category = 'Тормозные колодки',
    description = 'Передние тормозные колодки из исходного набора. Перед установкой проверьте применимость по каталогу Brembo.'
WHERE i_item_ID = 5;

-- В новых карточках используются учебные артикулы и демонстрационные сведения.
INSERT IGNORE INTO items (i_item_ID, i_name_ID, i_number, manufacturer, category, description) VALUES
(6, 'Воздушный фильтр MANN-FILTER C 27009', 'DEMO-AF-006', 'MANN-FILTER', 'Воздушные фильтры', 'Демонстрационная карточка воздушного фильтра. Артикул и подбор приведены для показа каталога.'),
(7, 'Салонный фильтр Bosch', 'DEMO-CF-007', 'Bosch', 'Салонные фильтры', 'Демонстрационная карточка салонного фильтра. Для реального подбора проверьте каталоги автомобиля и производителя.'),
(8, 'Топливный фильтр Bosch', 'DEMO-FF-008', 'Bosch', 'Топливные фильтры', 'Демонстрационная карточка топливного фильтра. Технические параметры в учебной базе не подтверждают применимость.'),
(9, 'Щётки стеклоочистителя Bosch Aerotwin', 'DEMO-WB-009', 'Bosch', 'Щётки стеклоочистителя', 'Демонстрационная карточка щёток стеклоочистителя. Длину и крепление необходимо проверить для автомобиля.'),
(10, 'Ремень приводной Gates', 'DEMO-BL-010', 'Gates', 'Ремни', 'Демонстрационная карточка приводного ремня. Размер и назначение следует сверять с каталогом производителя.'),
(11, 'Тормозной диск Brembo', 'DEMO-BD-011', 'Brembo', 'Тормозные диски', 'Демонстрационная карточка тормозного диска. Размеры и применимость требуют проверки по каталогу Brembo.'),
(12, 'Амортизатор KYB', 'DEMO-SH-012', 'KYB', 'Амортизаторы', 'Демонстрационная карточка амортизатора. Перед заказом сверяйте сторону установки и применимость по VIN.'),
(13, 'Стойка стабилизатора CTR', 'DEMO-SL-013', 'CTR', 'Подвеска', 'Демонстрационная карточка детали подвески. Сведения о совместимости приведены только для демонстрации интерфейса.'),
(14, 'Комплект сцепления LuK', 'DEMO-CK-014', 'LuK', 'Сцепление', 'Демонстрационная карточка комплекта сцепления. Подбор требует проверки модификации двигателя и коробки передач.'),
(15, 'Термостат Gates', 'DEMO-TH-015', 'Gates', 'Система охлаждения', 'Демонстрационная карточка термостата. Рабочие параметры необходимо сверять с каталогом производителя.');

-- Заменяем только две условные подписи, созданные миграцией или seed.sql.
UPDATE cars SET brand = 'Lada', model = 'Vesta', year_from = NULL, year_to = NULL
WHERE car_id = 900001 AND brand = 'Демонстрационная марка' AND model = 'Автомобиль А';
UPDATE cars SET brand = 'Lada', model = 'Granta', year_from = NULL, year_to = NULL
WHERE car_id = 900002 AND brand = 'Демонстрационная марка' AND model = 'Автомобиль Б';

INSERT IGNORE INTO cars (car_id, brand, model, year_from, year_to) VALUES
(900003, 'Renault', 'Logan', NULL, NULL),
(900004, 'Kia', 'Rio', NULL, NULL),
(900005, 'Hyundai', 'Solaris', NULL, NULL),
(900006, 'Volkswagen', 'Polo', NULL, NULL),
(900007, 'Toyota', 'Corolla', NULL, NULL),
(900008, 'Ford', 'Focus', NULL, NULL);

-- Связи нужны для показа фильтра. Они не подтверждают техническую совместимость.
INSERT IGNORE INTO item_compatibility (item_id, car_id) VALUES
(3, 900001), (4, 900001), (6, 900001), (13, 900001),
(4, 900002), (5, 900002), (7, 900002), (14, 900002),
(2, 900003), (6, 900003), (15, 900003),
(5, 900004), (7, 900004),
(3, 900005), (6, 900005), (7, 900005),
(2, 900006), (8, 900006), (9, 900006),
(1, 900007), (3, 900007), (10, 900007),
(4, 900008), (5, 900008), (11, 900008), (12, 900008);

-- Поставки с ID 1–6 уже входят в seed.sql и сохраняются без изменений.
INSERT IGNORE INTO deliveries (d_delivery_ID, d_provider_ID, d_item_ID, d_date, d_quantity, d_price) VALUES
(7, 1, 6, '2025-11-12', 20, 480.00),
(8, 2, 7, '2025-11-20', 18, 650.00),
(9, 3, 8, '2025-12-05', 12, 1050.00),
(10, 4, 9, '2026-01-15', 14, 1800.00),
(11, 1, 10, '2026-02-10', 20, 520.00),
(12, 2, 11, '2026-03-01', 8, 3650.00),
(13, 3, 12, '2026-03-18', 6, 4700.00),
(14, 4, 13, '2026-04-02', 10, 850.00),
(15, 1, 14, '2026-04-17', 7, 7800.00),
(16, 2, 15, '2026-05-09', 12, 1250.00),
(17, 3, 1, '2026-06-10', 15, 225.00),
(18, 4, 2, '2026-07-01', 20, 1100.00),
(19, 1, 3, '2026-08-12', 25, 135.00),
(20, 2, 4, '2026-09-20', 16, 220.00);

-- Для существующих деталей каждая новая цена начинается с предыдущей.
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 1, '2026-11-20', 269.99, 279.99 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 1 AND ph_date = '2026-11-20');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 1, '2026-12-05', 279.99, 289.99 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 1 AND ph_date = '2026-12-05');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 2, '2025-11-01', 1200.00, 1250.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 2 AND ph_date = '2025-11-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 2, '2026-03-15', 1250.00, 1290.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 2 AND ph_date = '2026-03-15');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 3, '2025-11-01', 180.50, 189.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 3 AND ph_date = '2025-11-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 3, '2026-04-15', 189.00, 199.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 3 AND ph_date = '2026-04-15');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 4, '2025-12-01', 320.75, 335.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 4 AND ph_date = '2025-12-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 4, '2026-05-01', 335.00, 349.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 4 AND ph_date = '2026-05-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 5, '2025-12-01', 2150.00, 2200.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 5 AND ph_date = '2025-12-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 5, '2026-05-01', 2200.00, 2290.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 5 AND ph_date = '2026-05-01');

-- Начальные цены новых карточек.
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 6, '2025-02-01', NULL, 599.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 6 AND ph_date = '2025-02-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 7, '2025-02-05', NULL, 750.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 7 AND ph_date = '2025-02-05');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 8, '2025-02-10', NULL, 1250.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 8 AND ph_date = '2025-02-10');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 9, '2025-02-15', NULL, 2390.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 9 AND ph_date = '2025-02-15');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 10, '2025-02-20', NULL, 690.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 10 AND ph_date = '2025-02-20');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 11, '2025-02-25', NULL, 4890.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 11 AND ph_date = '2025-02-25');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 12, '2025-03-01', NULL, 6200.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 12 AND ph_date = '2025-03-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 13, '2025-03-05', NULL, 1290.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 13 AND ph_date = '2025-03-05');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 14, '2025-03-10', NULL, 11900.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 14 AND ph_date = '2025-03-10');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 15, '2025-03-15', NULL, 1850.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 15 AND ph_date = '2025-03-15');

-- Изменения цен для пяти новых деталей образуют последовательные цепочки.
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 6, '2025-06-01', 599.00, 629.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 6 AND ph_date = '2025-06-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 6, '2026-06-01', 629.00, 649.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 6 AND ph_date = '2026-06-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 7, '2025-09-01', 750.00, 790.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 7 AND ph_date = '2025-09-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 7, '2026-04-01', 790.00, 820.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 7 AND ph_date = '2026-04-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 8, '2025-08-01', 1250.00, 1290.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 8 AND ph_date = '2025-08-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 8, '2026-05-01', 1290.00, 1340.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 8 AND ph_date = '2026-05-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 9, '2025-10-01', 2390.00, 2490.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 9 AND ph_date = '2025-10-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 9, '2026-02-01', 2490.00, 2590.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 9 AND ph_date = '2026-02-01');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 10, '2025-06-15', 690.00, 730.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 10 AND ph_date = '2025-06-15');
INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
SELECT 10, '2026-03-15', 730.00, 760.00 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE ph_item_ID = 10 AND ph_date = '2026-03-15');

COMMIT;
