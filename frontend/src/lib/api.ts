/**
 * Backend so'rovlari. Mini App: Authorization: tma <initData>.
 * Frontendda faqat NEXT_PUBLIC_API_URL bor, hech qanday maxfiy kalit yo'q.
 */

export type Language = 'uz' | 'ru' | 'en';
export type Market = 'KR' | 'UZ';
export type Currency = 'KRW' | 'UZS';
export type LocalizedText = Partial<Record<Language, string>>;

export type PaymentStatus = 'pending' | 'review' | 'paid' | 'rejected';
export type DeliveryStatus = 'new' | 'packed' | 'shipped' | 'delivered' | 'in_batch' | 'arrived' | 'handed_over';
export type ReceiptStatus = 'review' | 'approved' | 'rejected';

export interface PublicUser {
  id: number;
  telegram_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  phone: string | null;
  language: Language | null;
  market: Market | null;
}

export interface Category {
  id: number;
  slug: string;
  name: LocalizedText;
}

export interface Product {
  id: number;
  name: LocalizedText;
  description: LocalizedText;
  brand: string;
  category: Category | null;
  images: string[];
  price: number;
  currency: Currency;
  stock: number;
  in_stock: boolean;
  weight_g: number;
}

export interface ProductList {
  items: Product[];
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
}

export interface CartItemInput {
  product_id: number;
  quantity: number;
}

export interface QuoteItem {
  product_id: number;
  quantity: number;
  unit_price: number;
  line_total: number;
  weight_g: number;
  line_weight_g: number;
}

export interface QuoteProblem {
  product_id: number;
  reason: 'UNAVAILABLE' | 'OUT_OF_STOCK';
  available: number;
}

export interface Quote {
  market: Market;
  currency: Currency;
  items: QuoteItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  total_weight_g: number;
  free_delivery_threshold: number | null;
  amount_to_free_delivery: number | null;
  problems: QuoteProblem[];
}

export interface Requisites {
  bank: string;
  card_number: string;
  holder: string;
  note: string;
}

export interface BatchInfo {
  name: string;
  departure_date: string;
  eta_date: string;
}

export interface CheckoutInfo {
  market: Market;
  currency: Currency;
  requisites: Requisites;
  tekpe_fee: number | null;
  tekpe_free_threshold: number | null;
  batch: BatchInfo | null;
}

export interface OrderInput {
  market: Market;
  items: CartItemInput[];
  customer_name: string;
  phone: string;
  city?: string;
  address: string;
  comment?: string;
}

export interface OrderItem {
  product_id: number | null;
  product_name: LocalizedText;
  brand: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Order {
  id: number;
  order_number: string;
  market: Market;
  currency: Currency;
  payment_status: PaymentStatus;
  delivery_status: DeliveryStatus;
  customer_name: string;
  phone: string;
  city: string | null;
  address: string;
  comment: string | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  total_weight_g: number;
  tracking_number: string | null;
  batch: (BatchInfo & { status: string }) | null;
  items: OrderItem[];
  last_payment: { status: ReceiptStatus; reject_reason: string | null; created_at: string } | null;
  created_at: string;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }

  /** Zod/Sequelize validatsiya xatolaridagi maydon yo'llari. */
  get fieldErrors(): ApiErrorDetail[] {
    return Array.isArray(this.details) ? (this.details as ApiErrorDetail[]) : [];
  }

  /** Savat muammolari (CART_INVALID). */
  get problems(): QuoteProblem[] {
    const details = this.details as { problems?: QuoteProblem[] } | undefined;
    return Array.isArray(details?.problems) ? details.problems : [];
  }
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

function telegramInitData(): string {
  if (typeof window === 'undefined') return '';
  return window.Telegram?.WebApp?.initData ?? '';
}

/* ------------------------------ Admin sessiyasi ------------------------------ */

const ADMIN_TOKEN_KEY = 'floris-admin-token';
export const ADMIN_UNAUTHORIZED_EVENT = 'floris:admin-unauthorized';

/** Admin JWT (qisqa muddatli). 401 kelganda o'chiriladi va admin login sahifasiga qaytariladi. */
export const adminSession = {
  get(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ADMIN_TOKEN_KEY);
  },
  set(token: string): void {
    window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
  },
  clear(): void {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
  },
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  /** 'app': Telegram initData (Mini App), 'admin': Bearer JWT */
  auth?: 'app' | 'admin' | 'none';
}

async function request<T>(path: string, { method = 'GET', body, formData, query, signal, auth = 'app' }: RequestOptions = {}): Promise<T> {
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = {};
  if (auth === 'app') headers.authorization = `tma ${telegramInitData()}`;
  if (auth === 'admin') {
    const token = adminSession.get();
    if (token) headers.authorization = `Bearer ${token}`;
  }
  let payload: BodyInit | undefined;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(url, { method, headers, body: payload, signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('NETWORK_ERROR', 'Network error', 0);
  }

  const text = await response.text();
  const data: unknown = text ? JSON.parse(text) : null;
  if (!response.ok) {
    if (auth === 'admin' && response.status === 401 && adminSession.get()) {
      adminSession.clear();
      window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT));
    }
    const error = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(error?.code ?? 'UNKNOWN', error?.message ?? response.statusText, response.status, error?.details);
  }
  return data as T;
}

export interface ProductQuery {
  market: Market;
  category?: string;
  brand?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export const appApi = {
  me: () => request<PublicUser>('/api/app/me'),
  updateMe: (patch: Partial<Pick<PublicUser, 'language' | 'market' | 'phone'>>) =>
    request<PublicUser>('/api/app/me', { method: 'PATCH', body: patch }),

  categories: () => request<{ categories: Category[] }>('/api/app/categories'),
  brands: () => request<{ brands: string[] }>('/api/app/brands'),
  products: (query: ProductQuery, signal?: AbortSignal) =>
    request<ProductList>('/api/app/products', { query: { ...query }, signal }),
  product: (id: number, market: Market) => request<Product>(`/api/app/products/${id}`, { query: { market } }),

  quote: (market: Market, items: CartItemInput[], signal?: AbortSignal) =>
    request<Quote>('/api/app/cart/quote', { method: 'POST', body: { market, items }, signal }),
  checkoutInfo: (market: Market) => request<CheckoutInfo>('/api/app/checkout/info', { query: { market } }),

  createOrder: (input: OrderInput) => request<Order>('/api/app/orders', { method: 'POST', body: input }),
  orders: () => request<{ orders: Order[] }>('/api/app/orders'),
  order: (id: number) => request<Order>(`/api/app/orders/${id}`),
  uploadReceipt: (orderId: number, file: File) => {
    const formData = new FormData();
    formData.append('receipt', file);
    return request<Order>(`/api/app/orders/${orderId}/receipt`, { method: 'POST', formData });
  },
};

/* ================================== ADMIN ================================== */

export type AdminRole = 'owner' | 'staff';

export interface AdminInfo {
  id: number;
  login: string;
  role: AdminRole;
  last_login_at: string | null;
}

export interface AdminFeatures {
  translate: boolean;
  uploads: boolean;
}

export interface AdminLoginResult {
  token: string;
  expires_at: string;
  admin: AdminInfo;
  features: AdminFeatures;
}

export interface AdminOrderListItem {
  id: number;
  order_number: string;
  market: Market;
  currency: Currency;
  customer_name: string;
  phone: string;
  total: number;
  total_weight_g: number;
  payment_status: PaymentStatus;
  delivery_status: DeliveryStatus;
  tracking_number: string | null;
  batch: { id: number; name: string } | null;
  items_count: number;
  created_at: string;
}

export interface AdminOrderQuery {
  market?: Market;
  payment_status?: PaymentStatus;
  delivery_status?: DeliveryStatus;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface AdminPayment {
  id: number;
  status: ReceiptStatus;
  receipt_format: string | null;
  reject_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AdminOrder extends Omit<Order, 'items' | 'batch'> {
  paid_at: string | null;
  batch: (BatchInfo & { id: number; status: string }) | null;
  snapshot: {
    fx_krw_uzs_x10000: number | null;
    cargo_1kg_uzs: number | null;
    markup_pct_x100: number | null;
    tekpe_fee_krw: number | null;
    tekpe_free_threshold_krw: number | null;
  };
  items: Array<OrderItem & { price_krw: number; price_mode: 'auto' | 'manual'; weight_g: number }>;
  payments: AdminPayment[];
  user: { id: number; telegram_id: string; username: string | null; first_name: string | null; language: Language | null } | null;
}

export interface StockShortage {
  product_id: number;
  name: LocalizedText;
  requested: number;
  available: number;
}

export interface AdminProduct {
  id: number;
  name: LocalizedText;
  description: LocalizedText;
  brand: string;
  category_id: number | null;
  category: Category | null;
  price_krw: number;
  weight_g: number;
  stock: number;
  price_mode: 'auto' | 'manual';
  manual_price_uzs: number | null;
  uz_price: number | null;
  is_active: boolean;
  images: Array<{ id: number; url: string }>;
  created_at: string;
  updated_at: string;
}

export interface AdminProductInput {
  name: LocalizedText;
  description: LocalizedText;
  brand: string;
  category_id: number | null;
  price_krw: number;
  weight_g: number;
  stock: number;
  price_mode: 'auto' | 'manual';
  manual_price_uzs: number | null;
  is_active: boolean;
}

export type AdminProductStatus = 'all' | 'active' | 'hidden' | 'out_of_stock';

export interface AdminCategory extends Category {
  sort_order: number;
  is_active: boolean;
  products_count?: number;
}

export interface TranslationResult {
  name: { ru: string; en: string };
  description: { ru: string; en: string };
}

const admin = <T>(path: string, options: Omit<RequestOptions, 'auth'> = {}) => request<T>(`/api/admin${path}`, { ...options, auth: 'admin' });

export const adminApi = {
  login: (login: string, password: string) =>
    request<AdminLoginResult>('/api/admin/auth/login', { method: 'POST', body: { login, password }, auth: 'none' }),
  me: () => admin<{ admin: AdminInfo; features: AdminFeatures }>('/auth/me'),

  orders: (query: AdminOrderQuery, signal?: AbortSignal) =>
    admin<Paginated<AdminOrderListItem>>('/orders', { query: { ...query }, signal }),
  order: (id: number) => admin<AdminOrder>(`/orders/${id}`),
  approvePayment: (id: number, force = false) => admin<AdminOrder>(`/orders/${id}/payment/approve`, { method: 'POST', body: { force } }),
  rejectPayment: (id: number, reason: string) => admin<AdminOrder>(`/orders/${id}/payment/reject`, { method: 'POST', body: { reason } }),
  updateDelivery: (id: number, patch: { delivery_status?: DeliveryStatus; tracking_number?: string }) =>
    admin<AdminOrder>(`/orders/${id}/delivery`, { method: 'PATCH', body: patch }),
  receiptUrl: (paymentId: number) => admin<{ url: string; format: string | null }>(`/payments/${paymentId}/receipt`),

  products: (query: { q?: string; status?: AdminProductStatus; page?: number; limit?: number }, signal?: AbortSignal) =>
    admin<Paginated<AdminProduct>>('/products', { query: { ...query }, signal }),
  createProduct: (input: AdminProductInput) => admin<AdminProduct>('/products', { method: 'POST', body: input }),
  updateProduct: (id: number, patch: Partial<AdminProductInput>) => admin<AdminProduct>(`/products/${id}`, { method: 'PATCH', body: patch }),
  uploadImages: (id: number, files: File[]) => {
    const formData = new FormData();
    for (const file of files) formData.append('images', file);
    return admin<AdminProduct>(`/products/${id}/images`, { method: 'POST', formData });
  },
  makeMainImage: (id: number, imageId: number) => admin<AdminProduct>(`/products/${id}/images/${imageId}/main`, { method: 'POST' }),
  deleteImage: (id: number, imageId: number) => admin<AdminProduct>(`/products/${id}/images/${imageId}`, { method: 'DELETE' }),

  categories: () => admin<{ categories: AdminCategory[] }>('/categories'),
  createCategory: (name: LocalizedText) => admin<AdminCategory>('/categories', { method: 'POST', body: { name } }),

  translate: (name: string, description: string) => admin<TranslationResult>('/translate', { method: 'POST', body: { name, description } }),
};

/* --------------------------- Reyslar, dashboard, sozlamalar --------------------------- */

export type BatchStatus = 'collecting' | 'shipped' | 'arrived' | 'distributed';

export interface AdminBatch {
  id: number;
  name: string;
  departure_date: string;
  eta_date: string;
  status: BatchStatus;
  next_status: Exclude<BatchStatus, 'collecting'> | null;
  orders_count: number;
  total_weight_g: number;
  created_at: string;
}

export interface BatchOrder {
  id: number;
  order_number: string;
  customer_name: string;
  phone: string;
  city: string | null;
  address: string;
  total: number;
  total_weight_g: number;
  delivery_status: DeliveryStatus;
  items: Array<{ product_id: number | null; product_name: LocalizedText; brand: string | null; quantity: number }>;
  items_count: number;
  telegram_username: string | null;
  paid_at: string | null;
}

export interface PickListRow {
  product_id: number | null;
  name: LocalizedText;
  brand: string | null;
  quantity: number;
  unit_weight_g: number;
  total_weight_g: number;
}

export interface AdminBatchDetail {
  batch: AdminBatch;
  orders: BatchOrder[];
  pick_list: PickListRow[];
  totals: { orders: number; items: number; weight_g: number; amount_uzs: number };
  notified?: number;
}

export interface AdminDashboard {
  today: { total: number; KR: number; UZ: number };
  pending_review: number;
  awaiting_payment: number;
  to_ship_kr: number;
  to_batch_uz: number;
  low_stock: number;
  out_of_stock: number;
  low_stock_limit: number;
  active_batches: number;
  revenue_month: { KRW: number; UZS: number; paid_orders: number } | null;
  recent_orders: Array<Pick<AdminOrderListItem, 'id' | 'order_number' | 'market' | 'currency' | 'customer_name' | 'total' | 'payment_status' | 'delivery_status' | 'created_at'>>;
  timezone: string;
}

export interface AdminSettings {
  fx_krw_uzs: string;
  cargo_1kg_uzs: number | null;
  markup_pct: string;
  tekpe_fee_krw: number | null;
  tekpe_free_threshold_krw: number | null;
  requisites_kr: Requisites;
  requisites_uz: Requisites;
  admin_telegram_ids: string[];
  preview: { price_krw: number; weight_g: number; uz_price: number } | null;
}

export type AdminSettingsInput = Partial<Omit<AdminSettings, 'preview' | 'cargo_1kg_uzs' | 'tekpe_fee_krw' | 'tekpe_free_threshold_krw'>> & {
  cargo_1kg_uzs?: number;
  tekpe_fee_krw?: number;
  tekpe_free_threshold_krw?: number;
};

/** Faylni (masalan Excel) admin tokeni bilan yuklab oladi. */
async function adminDownload(path: string): Promise<Blob> {
  const token = adminSession.get();
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/admin${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'Network error', 0);
  }
  if (!response.ok) {
    if (response.status === 401) {
      adminSession.clear();
      window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT));
    }
    const data = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(data?.error?.code ?? 'UNKNOWN', data?.error?.message ?? response.statusText, response.status);
  }
  return response.blob();
}

export const adminBatchApi = {
  dashboard: () => admin<AdminDashboard>('/dashboard'),

  list: () => admin<{ batches: AdminBatch[] }>('/batches'),
  create: (input: { name: string; departure_date: string; eta_date: string }) => admin<AdminBatch>('/batches', { method: 'POST', body: input }),
  get: (id: number) => admin<AdminBatchDetail>(`/batches/${id}`),
  update: (id: number, patch: { name?: string; departure_date?: string; eta_date?: string }) =>
    admin<AdminBatchDetail>(`/batches/${id}`, { method: 'PATCH', body: patch }),
  remove: (id: number) => admin<null>(`/batches/${id}`, { method: 'DELETE' }),
  availableOrders: () => admin<{ orders: BatchOrder[] }>('/batches/available-orders'),
  addOrders: (id: number, orderIds: number[]) => admin<AdminBatchDetail>(`/batches/${id}/orders`, { method: 'POST', body: { order_ids: orderIds } }),
  removeOrder: (id: number, orderId: number) => admin<AdminBatchDetail>(`/batches/${id}/orders/${orderId}`, { method: 'DELETE' }),
  advance: (id: number, status: Exclude<BatchStatus, 'collecting'>) =>
    admin<AdminBatchDetail>(`/batches/${id}/status`, { method: 'POST', body: { status } }),
  exportExcel: (id: number) => adminDownload(`/batches/${id}/export`),

  settings: () => admin<AdminSettings>('/settings'),
  saveSettings: (input: AdminSettingsInput) => admin<AdminSettings>('/settings', { method: 'PUT', body: input }),
};
