-- Kiệt commerce backend schema (MySQL 8 / InnoDB / utf8mb4).
-- The application also creates these tables with SQLAlchemy db.create_all().
-- This schema owns kiet_* only; it does not alter Khoa's khoa_* tables.
CREATE TABLE IF NOT EXISTS kiet_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL,
  INDEX idx_kiet_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(128),
  price BIGINT NOT NULL,
  unit VARCHAR(64),
  image_url VARCHAR(1024),
  image_source VARCHAR(1024),
  sale_price BIGINT,
  sale_starts_at DATETIME,
  sale_ends_at DATETIME,
  stock_quantity INT NOT NULL DEFAULT 0,
  producer_name VARCHAR(255),
  region VARCHAR(512),
  source_url VARCHAR(1024),
  source_as_of DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_kiet_products_sku (sku)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_inventory_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  change_quantity INT NOT NULL,
  reason VARCHAR(255) NOT NULL,
  reference VARCHAR(191),
  actor_user_id INT,
  created_at DATETIME NOT NULL,
  INDEX idx_kiet_inventory_product (product_id),
  CONSTRAINT fk_kiet_inventory_product FOREIGN KEY (product_id) REFERENCES kiet_products(id),
  CONSTRAINT fk_kiet_inventory_actor FOREIGN KEY (actor_user_id) REFERENCES kiet_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_cart_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_kiet_cart_user_product (user_id, product_id),
  CONSTRAINT fk_kiet_cart_user FOREIGN KEY (user_id) REFERENCES kiet_users(id),
  CONSTRAINT fk_kiet_cart_product FOREIGN KEY (product_id) REFERENCES kiet_products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_vouchers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  discount_type VARCHAR(16) NOT NULL,
  discount_value INT NOT NULL,
  minimum_order BIGINT NOT NULL DEFAULT 0,
  max_discount BIGINT,
  usage_limit INT,
  used_count INT NOT NULL DEFAULT 0,
  starts_at DATETIME,
  ends_at DATETIME,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  INDEX idx_kiet_vouchers_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_orders (
  id VARCHAR(40) PRIMARY KEY,
  user_id INT NOT NULL,
  ordered_at DATETIME NOT NULL,
  recipient_name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  address VARCHAR(512) NOT NULL,
  region VARCHAR(255),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  subtotal BIGINT NOT NULL,
  discount BIGINT NOT NULL DEFAULT 0,
  shipping_fee BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL,
  voucher_code VARCHAR(64),
  status VARCHAR(32) NOT NULL DEFAULT 'pending_payment',
  payment_status VARCHAR(32) NOT NULL DEFAULT 'unpaid',
  payment_provider VARCHAR(64) NOT NULL DEFAULT 'sandbox',
  payment_reference VARCHAR(191),
  channel VARCHAR(128),
  article_id VARCHAR(191),
  device_type VARCHAR(32),
  utm_source VARCHAR(191),
  utm_medium VARCHAR(191),
  utm_campaign VARCHAR(191),
  INDEX idx_kiet_orders_user (user_id),
  INDEX idx_kiet_orders_date (ordered_at),
  INDEX idx_kiet_orders_status (status),
  CONSTRAINT fk_kiet_orders_user FOREIGN KEY (user_id) REFERENCES kiet_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(40) NOT NULL,
  product_id INT NOT NULL,
  batch_id VARCHAR(100),
  product_sku VARCHAR(80) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  quantity INT NOT NULL,
  unit_price BIGINT NOT NULL,
  INDEX idx_kiet_order_items_order (order_id),
  CONSTRAINT fk_kiet_order_items_order FOREIGN KEY (order_id) REFERENCES kiet_orders(id),
  CONSTRAINT fk_kiet_order_items_product FOREIGN KEY (product_id) REFERENCES kiet_products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kiet_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_name VARCHAR(64) NOT NULL,
  happened_at DATETIME NOT NULL,
  user_id INT,
  product_id INT,
  order_id VARCHAR(40),
  article_id VARCHAR(191),
  utm_source VARCHAR(191),
  utm_medium VARCHAR(191),
  utm_campaign VARCHAR(191),
  device_type VARCHAR(32),
  region VARCHAR(255),
  metadata_json TEXT,
  INDEX idx_kiet_events_name (event_name),
  INDEX idx_kiet_events_date (happened_at),
  CONSTRAINT fk_kiet_events_user FOREIGN KEY (user_id) REFERENCES kiet_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Read-only integration views for Khoa/dashboard. Application creates them if absent.
CREATE OR REPLACE VIEW kiet_dashboard_products_v AS
SELECT id AS product_id, sku, name AS product_name, category, price, unit,
       producer_name, region, source_url, source_as_of, is_active
FROM kiet_products;

CREATE OR REPLACE VIEW kiet_dashboard_orders_v AS
SELECT id AS order_id, ordered_at, region, total, status, payment_status,
       channel, article_id, device_type, utm_source, utm_medium, utm_campaign, latitude, longitude
FROM kiet_orders;

CREATE OR REPLACE VIEW kiet_dashboard_order_items_v AS
SELECT order_id, product_id, batch_id, quantity, unit_price
FROM kiet_order_items;

CREATE OR REPLACE VIEW kiet_dashboard_events_v AS
SELECT id, event_name, happened_at, product_id, order_id, article_id,
       utm_source, utm_medium, utm_campaign, device_type, region
FROM kiet_events;
