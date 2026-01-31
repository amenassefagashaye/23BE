-- Sample data for testing
INSERT INTO stock_items (
    name, category, base_unit, registered_unit, registered_to_base_factor,
    display_unit, display_to_base_factor, allow_fractional_display,
    quantity_base, purchase_price_per_display, markup, selling_price_per_display,
    batch_number, expiry_date, supplier, registrant, branch,
    min_stock_base, max_stock_base
) VALUES
('Paracetamol 500mg', 'Analgesics / Painkillers', 'tablet', 'strip', 10,
 'tablet', 1, false, 1000, 5.00, 50.0, 7.50,
 'BATCH001', '2025-12-31', 'ABC Pharma', 'Admin', 'merkeb', 100, 1000),

('Amoxicillin 500mg', 'Antibiotics / Antimicrobials', 'capsule', 'box', 100,
 'capsule', 1, false, 5000, 2.50, 60.0, 4.00,
 'BATCH002', '2024-06-30', 'XYZ Pharma', 'Admin', 'no1', 500, 5000),

('Vitamin C 1000mg', 'Vitamins / Supplements', 'tablet', 'bottle', 30,
 'tablet', 1, false, 900, 15.00, 40.0, 21.00,
 'BATCH003', '2026-03-15', 'Health Corp', 'Admin', 'no2', 100, 1000);

-- Sample settings
INSERT INTO settings (user_id) VALUES
((SELECT id FROM users WHERE email = 'admin@betesaida.com')),
((SELECT id FROM users WHERE email = 'user@betesaida.com'));