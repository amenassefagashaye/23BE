import { createClient } from "./deps.ts";
import { config } from "./config.ts";

// Create Supabase client
export const supabase = createClient(
    config.supabase.url,
    config.supabase.serviceKey
);

// Types for our database
export interface StockItem {
    id: string;
    name: string;
    category: string;
    base_unit: string;
    registered_unit: string;
    registered_to_base_factor: number;
    display_unit: string;
    display_to_base_factor: number;
    allow_fractional_display: boolean;
    quantity_base: number;
    purchase_price_per_display: number;
    markup: number;
    selling_price_per_display: number;
    batch_number: string;
    expiry_date: string;
    supplier: string;
    branch: string;
    storage_location?: string;
    min_stock_base: number;
    max_stock_base: number;
    created_at: string;
    updated_at: string;
    created_by: string;
}

export interface Sale {
    id: string;
    invoice_number: string;
    date: string;
    branch: string;
    payment_method: string;
    salesperson: string;
    approver?: string;
    items: SaleItem[];
    subtotal: number;
    discount: number;
    vat: number;
    grand_total: number;
    cogs: number;
    gross_profit: number;
    profit_margin: number;
    created_at: string;
}

export interface SaleItem {
    id: string;
    sale_id: string;
    item_id: string;
    quantity: number;
    quantity_base: number;
    unit_price: number;
    discount: number;
    vat: number;
    subtotal: number;
    vat_amount: number;
    net_amount: number;
    profit: number;
    margin: number;
}

export interface AuditTrail {
    id: string;
    action: string;
    item_id?: string;
    item_name?: string;
    quantity?: number;
    event_type: string;
    branch: string;
    user: string;
    details: Record<string, any>;
    approval_status: string;
    created_at: string;
}

// Database operations
export class DatabaseService {
    // Stock operations
    static async getStockItems(branch?: string) {
        let query = supabase.from('stock_items').select('*').order('created_at', { ascending: false });
        
        if (branch) {
            query = query.eq('branch', branch);
        }
        
        const { data, error } = await query;
        
        if (error) throw error;
        return data;
    }

    static async createStockItem(item: Partial<StockItem>, userId: string) {
        const { data, error } = await supabase
            .from('stock_items')
            .insert({
                ...item,
                created_by: userId
            })
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    static async updateStockItem(id: string, updates: Partial<StockItem>) {
        const { data, error } = await supabase
            .from('stock_items')
            .update({
                ...updates,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    // Sales operations
    static async createSale(sale: Partial<Sale>) {
        const { data, error } = await supabase
            .from('sales')
            .insert(sale)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    static async getSales(startDate?: string, endDate?: string, branch?: string) {
        let query = supabase.from('sales').select('*').order('date', { ascending: false });
        
        if (startDate) {
            query = query.gte('date', startDate);
        }
        if (endDate) {
            query = query.lte('date', endDate);
        }
        if (branch) {
            query = query.eq('branch', branch);
        }
        
        const { data, error } = await query;
        
        if (error) throw error;
        return data;
    }

    // Audit operations
    static async createAudit(audit: Partial<AuditTrail>) {
        const { data, error } = await supabase
            .from('audit_trail')
            .insert(audit)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    static async getAuditTrail(filters: {
        startDate?: string;
        endDate?: string;
        user?: string;
        branch?: string;
        action?: string;
    }) {
        let query = supabase.from('audit_trail').select('*').order('created_at', { ascending: false });
        
        if (filters.startDate) {
            query = query.gte('created_at', filters.startDate);
        }
        if (filters.endDate) {
            query = query.lte('created_at', filters.endDate);
        }
        if (filters.user) {
            query = query.eq('user', filters.user);
        }
        if (filters.branch) {
            query = query.eq('branch', filters.branch);
        }
        if (filters.action) {
            query = query.eq('action', filters.action);
        }
        
        const { data, error } = await query;
        
        if (error) throw error;
        return data;
    }

    // User operations
    static async getUserByCredentials(loginType: string, password: string) {
        // In production, use proper authentication with hashed passwords
        // This is a simplified version
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('login_type', loginType)
            .eq('password', password) // In production, NEVER store plain passwords
            .single();
        
        if (error) return null;
        return data;
    }
}