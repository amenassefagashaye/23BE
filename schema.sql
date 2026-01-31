-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE users (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    login_type VARCHAR(50) NOT NULL CHECK (login_type IN ('user', 'admin')),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'staff',
    branch VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Stock items table
CREATE TABLE stock_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(255),
    base_unit VARCHAR(50) NOT NULL,
    registered_unit VARCHAR(50) NOT NULL,
    registered_to_base_factor INTEGER DEFAULT 1 CHECK (registered_to_base_factor > 0),
    display_unit VARCHAR(50) NOT NULL,
    display_to_base_factor INTEGER DEFAULT 1 CHECK (display_to_base_factor > 0),
    allow_fractional_display BOOLEAN DEFAULT FALSE,
    quantity_base DECIMAL(15, 4) DEFAULT 0,
    purchase_price_per_display DECIMAL(15, 4) NOT NULL,
    markup DECIMAL(5, 2) DEFAULT 50.00,
    selling_price_per_display DECIMAL(15, 4) NOT NULL,
    batch_number VARCHAR(100) NOT NULL,
    expiry_date DATE NOT NULL,
    supplier VARCHAR(255),
    registrant VARCHAR(255),
    branch VARCHAR(50) NOT NULL,
    storage_location VARCHAR(255),
    min_stock_base INTEGER DEFAULT 10,
    max_stock_base INTEGER DEFAULT 100,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CHECK (quantity_base >= 0),
    CHECK (min_stock_base >= 0),
    CHECK (max_stock_base >= min_stock_base)
);

-- Sales table
CREATE TABLE sales (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    invoice_number VARCHAR(100) UNIQUE NOT NULL,
    date DATE NOT NULL,
    branch VARCHAR(50) NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    salesperson VARCHAR(255) NOT NULL,
    approver VARCHAR(255),
    subtotal DECIMAL(15, 4) NOT NULL,
    discount DECIMAL(15, 4) DEFAULT 0,
    vat DECIMAL(15, 4) DEFAULT 0,
    grand_total DECIMAL(15, 4) NOT NULL,
    cogs DECIMAL(15, 4) NOT NULL,
    gross_profit DECIMAL(15, 4) NOT NULL,
    profit_margin DECIMAL(5, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Sale items table
CREATE TABLE sale_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
    item_id UUID REFERENCES stock_items(id),
    quantity DECIMAL(15, 4) NOT NULL,
    quantity_base DECIMAL(15, 4) NOT NULL,
    unit_price DECIMAL(15, 4) NOT NULL,
    discount DECIMAL(15, 4) DEFAULT 0,
    vat DECIMAL(5, 2) DEFAULT 15.00,
    subtotal DECIMAL(15, 4) NOT NULL,
    vat_amount DECIMAL(15, 4) NOT NULL,
    net_amount DECIMAL(15, 4) NOT NULL,
    profit DECIMAL(15, 4) NOT NULL,
    margin DECIMAL(5, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Audit trail table
CREATE TABLE audit_trail (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    action VARCHAR(100) NOT NULL,
    item_id UUID REFERENCES stock_items(id),
    item_name VARCHAR(255),
    quantity DECIMAL(15, 4),
    event_type VARCHAR(100) NOT NULL,
    branch VARCHAR(50) NOT NULL,
    user VARCHAR(255) NOT NULL,
    details JSONB DEFAULT '{}',
    approval_status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Transactions table
CREATE TABLE transactions (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    type VARCHAR(50) NOT NULL CHECK (type IN ('addition', 'deduction')),
    item_id UUID REFERENCES stock_items(id),
    item_name VARCHAR(255) NOT NULL,
    quantity DECIMAL(15, 4) NOT NULL,
    unit VARCHAR(50),
    reason VARCHAR(100) NOT NULL,
    branch VARCHAR(50) NOT NULL,
    unit_price DECIMAL(15, 4) DEFAULT 0,
    total_value DECIMAL(15, 4) DEFAULT 0,
    responsible VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Settings table
CREATE TABLE settings (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    low_stock_threshold INTEGER DEFAULT 20,
    expiry_warning_days INTEGER DEFAULT 60,
    default_markup DECIMAL(5, 2) DEFAULT 50.00,
    default_vat DECIMAL(5, 2) DEFAULT 15.00,
    overstock_alert INTEGER DEFAULT 150,
    profit_margin_alert INTEGER DEFAULT 10,
    notify_low_stock BOOLEAN DEFAULT TRUE,
    notify_expiry BOOLEAN DEFAULT TRUE,
    notify_overstock BOOLEAN DEFAULT TRUE,
    notify_negative_profit BOOLEAN DEFAULT TRUE,
    auto_cost_calc BOOLEAN DEFAULT TRUE,
    auto_profit_calc BOOLEAN DEFAULT TRUE,
    auto_margin_calc BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_stock_items_branch ON stock_items(branch);
CREATE INDEX idx_stock_items_category ON stock_items(category);
CREATE INDEX idx_stock_items_expiry ON stock_items(expiry_date);
CREATE INDEX idx_sales_date ON sales(date);
CREATE INDEX idx_sales_branch ON sales(branch);
CREATE INDEX idx_audit_trail_created_at ON audit_trail(created_at);
CREATE INDEX idx_audit_trail_action ON audit_trail(action);
CREATE INDEX idx_transactions_type ON transactions(type);
CREATE INDEX idx_transactions_created_at ON transactions(created_at);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at
CREATE TRIGGER update_stock_items_updated_at BEFORE UPDATE ON stock_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create function to generate invoice number
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS TRIGGER AS $$
DECLARE
    year_month VARCHAR(6);
    sequence_num INTEGER;
    invoice_num VARCHAR(100);
BEGIN
    year_month = TO_CHAR(NEW.date, 'YYYYMM');
    
    SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number FROM '(\d+)$') AS INTEGER)), 0) + 1
    INTO sequence_num
    FROM sales
    WHERE invoice_number LIKE 'INV-' || year_month || '%';
    
    invoice_num = 'INV-' || year_month || LPAD(sequence_num::TEXT, 4, '0');
    NEW.invoice_number = invoice_num;
    
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for invoice number generation
CREATE TRIGGER set_invoice_number BEFORE INSERT ON sales
    FOR EACH ROW EXECUTE FUNCTION generate_invoice_number();

-- Create view for stock status
CREATE VIEW stock_status AS
SELECT 
    si.*,
    CASE 
        WHEN si.quantity_base <= 0 THEN 'out'
        WHEN si.quantity_base < si.min_stock_base THEN 'low'
        WHEN si.quantity_base > si.max_stock_base THEN 'over'
        WHEN si.expiry_date <= CURRENT_DATE THEN 'expired'
        WHEN si.expiry_date <= CURRENT_DATE + 30 THEN 'near_expiry'
        ELSE 'normal'
    END as status,
    (si.quantity_base / si.display_to_base_factor) * si.selling_price_per_display as total_value
FROM stock_items si;

-- Insert default admin user (password: esubalew2123)
INSERT INTO users (email, name, login_type, password_hash, role) VALUES
('admin@betesaida.com', 'Esubalew Biyazin', 'admin', 'hashed_password_here', 'admin');

-- Insert default user (password: 123456)
INSERT INTO users (email, name, login_type, password_hash, role, branch) VALUES
('user@betesaida.com', 'Pharmacy Staff', 'user', 'hashed_password_here', 'staff', 'merkeb');