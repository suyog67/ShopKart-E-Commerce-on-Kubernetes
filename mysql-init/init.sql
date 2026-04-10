CREATE DATABASE IF NOT EXISTS shopkart;
USE shopkart;

CREATE TABLE IF NOT EXISTS products (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  price       DECIMAL(10,2) NOT NULL,
  image_url   VARCHAR(500),
  category    VARCHAR(100),
  in_stock    TINYINT(1) DEFAULT 1,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  customer_name  VARCHAR(200) NOT NULL,
  customer_email VARCHAR(200) NOT NULL,
  address        TEXT,
  total          DECIMAL(10,2) NOT NULL,
  status         ENUM('pending','confirmed','shipped','delivered') DEFAULT 'pending',
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  order_id     INT NOT NULL,
  product_id   INT NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  price        DECIMAL(10,2) NOT NULL,
  quantity     INT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

INSERT INTO products (name, description, price, image_url, category) VALUES
('Wireless Headphones',  'Premium noise-cancelling over-ear headphones with 30hr battery',  2999.00, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400', 'Electronics'),
('Mechanical Keyboard',  'TKL mechanical keyboard with RGB backlighting, blue switches',     4499.00, 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400', 'Electronics'),
('Running Shoes',        'Lightweight breathable running shoes for all terrains',             3299.00, 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400', 'Footwear'),
('Backpack 30L',         'Durable waterproof hiking backpack with laptop compartment',       2199.00, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400', 'Bags'),
('Smart Watch',          'Fitness tracker with heart rate monitor and GPS, 7-day battery',  5999.00, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400', 'Electronics'),
('Desk Lamp',            'LED desk lamp with adjustable brightness and USB charging port',    1299.00, 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=400', 'Home'),
('Coffee Mug 350ml',     'Double-wall insulated stainless steel travel mug',                  699.00, 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=400', 'Kitchen'),
('Yoga Mat',             'Non-slip 6mm thick eco-friendly yoga and exercise mat',            1499.00, 'https://images.unsplash.com/photo-1601925228008-24f7a59e5ae6?w=400', 'Sports');
