-- db/seed.sql

-- Insert sample users
INSERT INTO users (id, full_name, email) VALUES
('a0000000-0000-0000-0000-000000000001', 'Marie Antoinette', 'marie@versailles.fr'),
('a0000000-0000-0000-0000-000000000002', 'Colette Dupont', 'colette@atelier.co');

-- Insert sample luxury workshops
INSERT INTO workshops (id, title, venue_name, capacity, available_seats, price_cents, starts_at) VALUES
('b0000000-0000-0000-0000-000000000001', 'Peony & Silk Ribbon Embroidery Masterclass', 'The Rose Conservatory', 10, 10, 8500, NOW() + INTERVAL '3 days'),
('b0000000-0000-0000-0000-000000000002', 'Raspberry Macaron & High Tea Gathering', 'Salon de Thé Blush', 6, 6, 12000, NOW() + INTERVAL '5 days');