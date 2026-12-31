export interface CreditPayment {
  requestId: string;
  amount: number;
  source: "cash_register" | "main_safe";
  createdAt: string;
  createdBy: string;
}

export interface CreditInvoice {
  id: number;
  invoice_number: string;
  type: "sales" | "purchases";
  date: string;
  customer_supplier_name: string;
  credit_title?: string | null;
  total: number;
  paid: number;
  remaining: number;
  payments: CreditPayment[];
}

export const creditSources = {
  cash_register: "درج الكاشير",
  main_safe: "الخزينة الرئيسية",
};

export const lockedCreditInvoice = "الفاتورة لها دفعات مسجلة في دفتر الأجل، لا يمكن تعديلها أو حذفها أو إرجاعها مباشرة.";
export const invalidCreditPayment = "أدخل مبلغًا صحيحًا واختر الخزينة.";
export const creditBalanceChanged = "المبلغ أكبر من الرصيد المتبقي أو الفاتورة غير متاحة للتسديد. حدّث الدفتر وحاول مرة أخرى.";

export function money(value: number) {
  return Math.round(value * 100) / 100;
}

export function creditTitle(value: unknown, remaining: number) {
  return remaining > 0 && typeof value === "string" ? value.trim().slice(0, 120) || null : null;
}

export function hasNamedCustomer(name?: string) {
  return typeof name === "string" && Boolean(name.trim()) &&
    !/^عميل\s+(نقدي|كاش)(\s+افتراضي)?$/.test(name.trim());
}

export function creditPayment(input: Partial<CreditPayment> | null): CreditPayment | null {
  if (!input || typeof input.amount !== "number" || !Number.isFinite(input.amount) ||
      input.amount <= 0 || input.amount !== money(input.amount) ||
      (input.source !== "cash_register" && input.source !== "main_safe") ||
      typeof input.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(input.requestId)) return null;

  return {
    requestId: input.requestId,
    source: input.source,
    amount: input.amount,
    createdAt: new Date().toISOString(),
    createdBy: typeof input.createdBy === "string" ? input.createdBy.trim().slice(0, 120) : "",
  };
}
