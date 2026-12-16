CREATE DATABASE IF NOT EXISTS details_store CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE details_store;

CREATE TABLE IF NOT EXISTS provider (
    p_user_ID  INTEGER NOT NULL AUTO_INCREMENT,
    p_name VARCHAR(255) NOT NULL,
    p_adress VARCHAR(255) NOT NULL,
    p_phone VARCHAR(20) NOT NULL,
    PRIMARY KEY (p_user_ID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS items(
    i_item_ID INTEGER NOT NULL AUTO_INCREMENT,
    i_name_ID VARCHAR(255) NOT NULL,
    i_number VARCHAR(100) NOT NULL,
    manufacturer VARCHAR(100) NOT NULL DEFAULT '',
    category VARCHAR(100) NOT NULL DEFAULT '',
    description TEXT NULL,
    PRIMARY KEY (i_item_ID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cars (
    car_id INTEGER NOT NULL AUTO_INCREMENT,
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    year_from SMALLINT UNSIGNED NULL,
    year_to SMALLINT UNSIGNED NULL,
    PRIMARY KEY (car_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS item_compatibility (
    item_id INTEGER NOT NULL,
    car_id INTEGER NOT NULL,
    PRIMARY KEY (item_id, car_id),
    KEY ix_item_compatibility_car (car_id),
    CONSTRAINT fk_item_compatibility_item FOREIGN KEY (item_id) REFERENCES items(i_item_ID)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_item_compatibility_car FOREIGN KEY (car_id) REFERENCES cars(car_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS deliveries (
    d_delivery_ID INTEGER NOT NULL AUTO_INCREMENT,
    d_provider_ID INTEGER NOT NULL,
    d_item_ID INTEGER NOT NULL,
    d_date DATE NOT NULL,
    d_quantity INTEGER NOT NULL,
    d_price DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (d_delivery_ID),
    FOREIGN KEY (d_provider_ID) REFERENCES provider(p_user_ID) 
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (d_item_ID) REFERENCES items(i_item_ID) 
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS price_history (
    ph_record INTEGER NOT NULL AUTO_INCREMENT,
    ph_item_ID INTEGER NOT NULL,
    ph_date DATE NOT NULL,
    ph_old_price DECIMAL(10,2) NULL,
    ph_new_price DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (ph_record),
    FOREIGN KEY (ph_item_ID) REFERENCES items(i_item_ID) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER NOT NULL AUTO_INCREMENT,
    username VARCHAR(40) NOT NULL,
    name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(161) NOT NULL,
    role ENUM('client', 'admin') NOT NULL DEFAULT 'client',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
