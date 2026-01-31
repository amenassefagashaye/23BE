import { Application, Router, oakCors } from "./deps.ts";
import { config } from "./config.ts";
import { DatabaseService } from "./supabase.ts";

const app = new Application();
const router = new Router();

// Store connected WebSocket clients
const clients = new Map<string, WebSocket>();

// WebSocket handler
async function handleWebSocket(ws: WebSocket) {
    const clientId = crypto.randomUUID();
    clients.set(clientId, ws);
    
    console.log(`Client connected: ${clientId}`);
    
    ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'connected', clientId }));
    };
    
    ws.onmessage = async (event) => {
        try {
            const data = JSON.parse(event.data);
            await handleWebSocketMessage(ws, clientId, data);
        } catch (error) {
            console.error('Error processing WebSocket message:', error);
            ws.send(JSON.stringify({ 
                type: 'error', 
                message: 'Invalid message format' 
            }));
        }
    };
    
    ws.onclose = () => {
        console.log(`Client disconnected: ${clientId}`);
        clients.delete(clientId);
    };
    
    ws.onerror = (error) => {
        console.error(`WebSocket error for client ${clientId}:`, error);
    };
}

async function handleWebSocketMessage(ws: WebSocket, clientId: string, data: any) {
    switch (data.type) {
        case 'login':
            await handleLogin(ws, data);
            break;
        
        case 'get_stock':
            await handleGetStock(ws, data);
            break;
        
        case 'save_stock_item':
            await handleSaveStockItem(ws, data);
            break;
        
        case 'create_sale':
            await handleCreateSale(ws, data);
            break;
        
        case 'get_sales':
            await handleGetSales(ws, data);
            break;
        
        case 'get_audit':
            await handleGetAudit(ws, data);
            break;
        
        case 'save_settings':
            await handleSaveSettings(ws, clientId, data);
            break;
        
        default:
            ws.send(JSON.stringify({ 
                type: 'error', 
                message: 'Unknown message type' 
            }));
    }
}

async function handleLogin(ws: WebSocket, data: any) {
    const { loginType, password } = data;
    
    try {
        // In production, use proper authentication
        const user = await DatabaseService.getUserByCredentials(loginType, password);
        
        if (user) {
            // Broadcast to all clients that user logged in
            broadcast({
                type: 'user_logged_in',
                user: { id: user.id, name: user.name, role: user.role }
            });
            
            ws.send(JSON.stringify({
                type: 'auth_response',
                success: true,
                user: {
                    id: user.id,
                    name: user.name,
                    role: user.role,
                    loginType: user.login_type
                }
            }));
        } else {
            ws.send(JSON.stringify({
                type: 'auth_response',
                success: false,
                message: 'Invalid credentials'
            }));
        }
    } catch (error) {
        console.error('Login error:', error);
        ws.send(JSON.stringify({
            type: 'auth_response',
            success: false,
            message: 'Login failed'
        }));
    }
}

async function handleGetStock(ws: WebSocket, data: any) {
    try {
        const stock = await DatabaseService.getStockItems(data.branch);
        ws.send(JSON.stringify({
            type: 'stock_data',
            stock
        }));
    } catch (error) {
        console.error('Error getting stock:', error);
        ws.send(JSON.stringify({
            type: 'error',
            message: 'Failed to get stock data'
        }));
    }
}

async function handleSaveStockItem(ws: WebSocket, data: any) {
    try {
        const item = await DatabaseService.createStockItem(data.item, data.userId);
        
        // Broadcast to all clients
        broadcast({
            type: 'stock_updated',
            item,
            action: 'created'
        });
        
        ws.send(JSON.stringify({
            type: 'stock_saved',
            success: true,
            item
        }));
    } catch (error) {
        console.error('Error saving stock item:', error);
        ws.send(JSON.stringify({
            type: 'error',
            message: 'Failed to save stock item'
        }));
    }
}

async function handleCreateSale(ws: WebSocket, data: any) {
    try {
        const sale = await DatabaseService.createSale(data.sale);
        
        // Update stock quantities
        for (const item of data.sale.items) {
            await DatabaseService.updateStockItem(item.item_id, {
                quantity_base: item.new_quantity
            });
        }
        
        // Create audit trail
        await DatabaseService.createAudit({
            action: 'sale',
            item_name: 'Sales Transaction',
            event_type: 'sale_completed',
            branch: data.sale.branch,
            user: data.sale.salesperson,
            details: {
                invoice_number: sale.invoice_number,
                total: sale.grand_total,
                profit: sale.gross_profit
            },
            approval_status: 'approved'
        });
        
        // Broadcast to all clients
        broadcast({
            type: 'sale_created',
            sale
        });
        
        ws.send(JSON.stringify({
            type: 'sale_saved',
            success: true,
            sale
        }));
    } catch (error) {
        console.error('Error creating sale:', error);
        ws.send(JSON.stringify({
            type: 'error',
            message: 'Failed to create sale'
        }));
    }
}

async function handleGetSales(ws: WebSocket, data: any) {
    try {
        const sales = await DatabaseService.getSales(
            data.startDate,
            data.endDate,
            data.branch
        );
        
        ws.send(JSON.stringify({
            type: 'sales_data',
            sales
        }));
    } catch (error) {
        console.error('Error getting sales:', error);
        ws.send(JSON.stringify({
            type: 'error',
            message: 'Failed to get sales data'
        }));
    }
}

async function handleGetAudit(ws: WebSocket, data: any) {
    try {
        const audit = await DatabaseService.getAuditTrail(data.filters);
        
        ws.send(JSON.stringify({
            type: 'audit_data',
            audit
        }));
    } catch (error) {
        console.error('Error getting audit trail:', error);
        ws.send(JSON.stringify({
            type: 'error',
            message: 'Failed to get audit data'
        }));
    }
}

async function handleSaveSettings(ws: WebSocket, clientId: string, data: any) {
    // Store settings per client (or user) in a real database
    console.log(`Settings saved for client ${clientId}:`, data.settings);
    
    ws.send(JSON.stringify({
        type: 'settings_saved',
        success: true
    }));
}

function broadcast(message: any) {
    const messageStr = JSON.stringify(message);
    for (const [clientId, client] of clients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(messageStr);
        }
    }
}

// REST API Routes
router.get("/api/stock", async (ctx) => {
    try {
        const branch = ctx.request.url.searchParams.get("branch");
        const stock = await DatabaseService.getStockItems(branch || undefined);
        ctx.response.body = stock;
    } catch (error) {
        ctx.response.status = 500;
        ctx.response.body = { error: "Failed to fetch stock" };
    }
});

router.post("/api/stock", async (ctx) => {
    try {
        const item = await ctx.request.body().value;
        const savedItem = await DatabaseService.createStockItem(item, "system");
        ctx.response.body = savedItem;
        
        // Notify WebSocket clients
        broadcast({
            type: 'stock_updated',
            item: savedItem,
            action: 'created'
        });
    } catch (error) {
        ctx.response.status = 500;
        ctx.response.body = { error: "Failed to create stock item" };
    }
});

router.get("/api/sales", async (ctx) => {
    try {
        const startDate = ctx.request.url.searchParams.get("startDate");
        const endDate = ctx.request.url.searchParams.get("endDate");
        const branch = ctx.request.url.searchParams.get("branch");
        
        const sales = await DatabaseService.getSales(startDate || undefined, endDate || undefined, branch || undefined);
        ctx.response.body = sales;
    } catch (error) {
        ctx.response.status = 500;
        ctx.response.body = { error: "Failed to fetch sales" };
    }
});

// Serve static files
router.get("/(.*)", async (ctx) => {
    try {
        const filePath = `./frontend${ctx.request.url.pathname}`;
        const file = await Deno.readFile(filePath);
        
        // Set appropriate Content-Type
        if (filePath.endsWith(".css")) {
            ctx.response.headers.set("Content-Type", "text/css");
        } else if (filePath.endsWith(".js")) {
            ctx.response.headers.set("Content-Type", "application/javascript");
        } else if (filePath.endsWith(".html")) {
            ctx.response.headers.set("Content-Type", "text/html");
        }
        
        ctx.response.body = file;
    } catch {
        // If file not found, serve index.html for SPA routing
        const file = await Deno.readFile("./frontend/index.html");
        ctx.response.headers.set("Content-Type", "text/html");
        ctx.response.body = file;
    }
});

// Apply CORS
app.use(oakCors({
    origin: config.corsOrigin,
    credentials: true
}));

app.use(router.routes());
app.use(router.allowedMethods());

// WebSocket upgrade handler
app.use(async (ctx) => {
    if (ctx.request.url.pathname === "/ws") {
        const sock = ctx.upgrade();
        await handleWebSocket(sock);
    }
});

console.log(`Server running on http://localhost:${config.port}`);
await app.listen({ port: config.port });