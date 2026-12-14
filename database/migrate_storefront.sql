-- Запускать один раз после выбора нужной базы и проверки SELECT DATABASE().
-- Скрипт расширяет существующую схему и не удаляет таблицы или записи.

ALTER TABLE items
    ADD COLUMN manufacturer VARCHAR(100) NOT NULL DEFAULT '' AFTER i_number,
    ADD COLUMN category VARCHAR(100) NOT NULL DEFAULT '' AFTER manufacturer,
    ADD COLUMN description TEXT NULL AFTER category;

ALTER TABLE price_history
    MODIFY COLUMN ph_old_price DECIMAL(10,2) NULL;

CREATE TABLE cars (
    car_id INTEGER NOT NULL AUTO_INCREMENT,
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    year_from SMALLINT UNSIGNED NULL,
    year_to SMALLINT UNSIGNED NULL,
    PRIMARY KEY (car_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE item_compatibility (
    item_id INTEGER NOT NULL,
    car_id INTEGER NOT NULL,
    PRIMARY KEY (item_id, car_id),
    KEY ix_item_compatibility_car (car_id),
    CONSTRAINT fk_item_compatibility_item FOREIGN KEY (item_id) REFERENCES items(i_item_ID)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_item_compatibility_car FOREIGN KEY (car_id) REFERENCES cars(car_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO cars (car_id, brand, model, year_from, year_to) VALUES
    (900001, 'Демонстрационная марка', 'Автомобиль А', NULL, NULL),
    (900002, 'Демонстрационная марка', 'Автомобиль Б', NULL, NULL);

INSERT IGNORE INTO item_compatibility (item_id, car_id)
SELECT 1, 900001 FROM items WHERE i_item_ID = 1;

INSERT IGNORE INTO item_compatibility (item_id, car_id)
SELECT 2, 900002 FROM items WHERE i_item_ID = 2;
