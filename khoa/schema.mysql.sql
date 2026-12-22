CREATE TABLE IF NOT EXISTS khoa_products(
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(128),
  price BIGINT UNSIGNED,
  unit VARCHAR(64),
  region VARCHAR(512),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  producer_name VARCHAR(255),
  source_url VARCHAR(512),
  source_as_of DATE,
  imported_at DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_batches(
  id VARCHAR(100) PRIMARY KEY,
  product_id VARCHAR(64) NOT NULL,
  farm_name VARCHAR(255) NOT NULL,
  region VARCHAR(512) NOT NULL,
  planted_at DATE NOT NULL,
  harvested_at DATE,
  packed_at DATE,
  expires_at DATE NOT NULL,
  status VARCHAR(16) NOT NULL,
  reference_note TEXT NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_batch_expiry(expires_at),
  CONSTRAINT fk_batches_product FOREIGN KEY(product_id) REFERENCES khoa_products(id),
  CONSTRAINT chk_batch_status CHECK(status IN ('active','recalled','expired'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_batch_logs(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  batch_id VARCHAR(100) NOT NULL,
  happened_at DATE NOT NULL,
  stage VARCHAR(128) NOT NULL,
  activity TEXT NOT NULL,
  location VARCHAR(512) NOT NULL,
  note TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX idx_batch_logs_batch_date(batch_id,happened_at),
  CONSTRAINT fk_batch_logs_batch FOREIGN KEY(batch_id) REFERENCES khoa_batches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_orders(
  id VARCHAR(100) PRIMARY KEY,
  ordered_at DATETIME NOT NULL,
  region VARCHAR(512),
  category VARCHAR(128),
  channel VARCHAR(128),
  article_id VARCHAR(191),
  device_type VARCHAR(32),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  total BIGINT UNSIGNED NOT NULL,
  status VARCHAR(32) NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX idx_orders_date(ordered_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_order_items(
  order_id VARCHAR(100) NOT NULL,
  product_id VARCHAR(64) NOT NULL,
  batch_id VARCHAR(100) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY(order_id,product_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY(order_id) REFERENCES khoa_orders(id),
  CONSTRAINT fk_order_items_product FOREIGN KEY(product_id) REFERENCES khoa_products(id),
  CONSTRAINT fk_order_items_batch FOREIGN KEY(batch_id) REFERENCES khoa_batches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_events(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_name VARCHAR(64) NOT NULL,
  happened_at DATETIME NOT NULL,
  product_id VARCHAR(64),
  batch_id VARCHAR(100),
  order_id VARCHAR(100),
  article_id VARCHAR(191),
  utm_source VARCHAR(191),
  utm_campaign VARCHAR(191),
  device_type VARCHAR(32),
  region VARCHAR(512),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX idx_events_date(happened_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_risk_events(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_type VARCHAR(32) NOT NULL,
  happened_at DATETIME NOT NULL,
  region VARCHAR(512),
  related_order_id VARCHAR(100),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX idx_risk_events_date(happened_at),
  CONSTRAINT fk_risk_events_order FOREIGN KEY(related_order_id) REFERENCES khoa_orders(id),
  CONSTRAINT chk_risk_event_type CHECK(event_type IN ('payment_failure','suspicious_login','cancelled_order','suspicious_click'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khoa_product_mapping(
  product_id VARCHAR(64) PRIMARY KEY,
  kiet_id BIGINT UNSIGNED NOT NULL UNIQUE,
  sku VARCHAR(191) NOT NULL UNIQUE,
  reference_note VARCHAR(512) NOT NULL,
  mapped_at DATETIME NOT NULL,
  FOREIGN KEY(product_id) REFERENCES khoa_products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
