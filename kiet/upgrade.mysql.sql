ALTER TABLE kiet_products ADD image_url VARCHAR(1024), ADD image_source VARCHAR(1024),
  ADD sale_price BIGINT, ADD sale_starts_at DATETIME, ADD sale_ends_at DATETIME;
ALTER TABLE kiet_orders ADD shipping_fee BIGINT NOT NULL DEFAULT 0, ADD utm_medium VARCHAR(191);
ALTER TABLE kiet_events ADD utm_medium VARCHAR(191);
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
