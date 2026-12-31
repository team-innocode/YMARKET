import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { creditSources, customerNameKey, hasNamedCustomer, money, normalizeCustomerName, type CreditInvoice, type CreditPayment } from "../credit";
import CreditInvoiceDetails from "./CreditInvoiceDetails";

const currency = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
const control = "border border-[#888888] bg-[#b8bcb2] px-3 py-2";
const action = "border border-[#222222] bg-[#222222] text-[#c3c6bb] px-3 py-2 font-bold disabled:opacity-50";

async function loadLedger(signal?: AbortSignal): Promise<CreditInvoice[]> {
  const response = await fetch("/api/credit", { signal });
  if (!response.ok) throw new Error("تعذر تحميل دفتر الأجل.");
  return response.json();
}

export default function CreditLedger({ operator }: { operator: string }) {
  const [invoices, setInvoices] = useState<CreditInvoice[]>([]);
  const [type, setType] = useState<CreditInvoice["type"]>("sales");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("balance");
  const [search, setSearch] = useState("");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [selected, setSelected] = useState<CreditInvoice | null>(null);
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState<CreditPayment["source"]>("cash_register");
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const paymentAmount = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selected) paymentAmount.current?.focus();
  }, [selected]);

  useEffect(() => {
    const controller = new AbortController();
    loadLedger(controller.signal).then(setInvoices).catch(() => {
      if (!controller.signal.aborted) setError("تعذر تحميل دفتر الأجل.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const accounts = useMemo(() => {
    const groups = new Map<string, { name: string; remaining: number; paid: number; open: number; entries: CreditInvoice[] }>();
    for (const invoice of invoices) {
      if (invoice.type !== type) continue;
      const name = (type === "sales" ? normalizeCustomerName(invoice.customer_supplier_name) : invoice.customer_supplier_name?.trim()) || "حساب بدون اسم";
      const named = type === "purchases" ? Boolean(invoice.customer_supplier_name?.trim()) : hasNamedCustomer(invoice.customer_supplier_name);
      const key = named ? `اسم:${type === "sales" ? customerNameKey(name) : name}` : `فاتورة:${invoice.id}`;
      const group = groups.get(key) || { name, remaining: 0, paid: 0, open: 0, entries: [] };
      group.remaining = money(group.remaining + invoice.remaining);
      group.paid = money(group.paid + (invoice.paid || 0));
      if (invoice.remaining > 0) group.open++;
      group.entries.push(invoice);
      groups.set(key, group);
    }
    return Array.from(groups.entries());
  }, [invoices, type]);

  const visible = accounts.filter(([, account]) => {
    if (filter === "open" && account.remaining === 0) return false;
    if (filter === "settled" && account.remaining > 0) return false;
    const query = search.trim().toLowerCase();
    return account.name.toLowerCase().includes(query) ||
      account.entries.some(invoice => [invoice.invoice_number, invoice.credit_title]
        .some(value => value?.toLowerCase().includes(query)));
  }).sort(([, a], [, b]) => sort === "name"
    ? a.name.localeCompare(b.name, "ar")
    : b.remaining - a.remaining);
  const accountBalance = accounts.reduce((sum, [, account]) => sum + account.remaining, 0);
  const openCount = accounts.filter(([, account]) => account.remaining > 0).length;

  function openPayment(invoice: CreditInvoice) {
    setError("");
    setNotice("");
    setSelected(invoice);
    setAmount(invoice.remaining.toFixed(2));
    setSource(type === "sales" ? "cash_register" : "main_safe");
    setRequestId(crypto.randomUUID());
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/invoices/${selected.id}/credit-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, amount: Number(amount), source, createdBy: operator }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تسجيل الدفعة.");
      setSelected(null);
      setNotice("تم تسجيل الدفعة.");
      try {
        setInvoices(await loadLedger());
      } catch {
        setError("تم تسجيل الدفعة. حدّث الدفتر لعرض الرصيد الجديد.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "تعذر تسجيل الدفعة.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid min-w-0 gap-4 text-sm">
      <header className="border border-[#222222] bg-[#c3c6bb] p-4">
        <h2 className="text-xl font-black">دفتر الأجل</h2>
        <p className="allow-wrap mt-1 text-[#444444]">حسابات العملاء والموردين، والفواتير المفتوحة وسجل تسديدها.</p>
      </header>
      <div className="grid grid-cols-1 items-end gap-3 border border-[#888888] bg-[#c3c6bb] p-4 sm:grid-cols-2 xl:grid-cols-5">
        <label className="grid min-w-0 gap-1">الحسابات
          <select className={control} value={type} onChange={event => {
            setType(event.target.value as CreditInvoice["type"]);
            setSelected(null);
            setDetailId(null);
          }} disabled={busy}>
            <option value="sales">أجل العملاء</option>
            <option value="purchases">أجل الموردين</option>
          </select>
        </label>
        <label className="grid gap-1">الحالة
          <select className={control} value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">كل الحسابات</option>
            <option value="open">عليها رصيد</option>
            <option value="settled">مسددة</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1">ترتيب الحسابات
          <select className={control} value={sort} onChange={event => setSort(event.target.value)}>
            <option value="balance">الأعلى رصيدًا</option>
            <option value="name">أبجديًا</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1">الاسم أو العنوان أو الرقم
          <input className={control} value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <button type="button" className={control} disabled={busy || loading} onClick={() => {
          setLoading(true);
          setError("");
          setSelected(null);
          loadLedger().then(setInvoices).catch(() => setError("تعذر تحميل دفتر الأجل.")).finally(() => setLoading(false));
        }}>تحديث الدفتر</button>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          [type === "sales" ? "إجمالي المستحق من العملاء" : "إجمالي المستحق للموردين", currency.format(accountBalance)],
          ["الحسابات المفتوحة", openCount],
          ["الحسابات المسددة", accounts.length - openCount],
        ].map(([label, value]) => <div key={label} className="border border-[#888888] bg-[#c3c6bb] p-3">
          <dt className="allow-wrap text-xs">{label}</dt>
          <dd className="mt-1 font-bold">{value}</dd>
        </div>)}
      </dl>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="allow-wrap font-bold text-[#881b1b]">{error}</p>}
      {selected && (
        <form onSubmit={submitPayment} className="grid min-w-0 gap-3 border border-[#222222] bg-[#c3c6bb] p-4">
          <p className="allow-wrap font-bold">{type === "sales" ? "تحصيل من العميل" : "دفع للمورد"} · {selected.customer_supplier_name} · <bdi>{selected.invoice_number}</bdi> · المتبقي {currency.format(selected.remaining)}</p>
          <div className="payment-settlement">
            <div className="payment-fields">
              <label className="payment-field"><span>مبلغ الدفعة</span>
                <input ref={paymentAmount} className="payment-control" dir="ltr" type="number" min="0.01" max={selected.remaining} step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} />
              </label>
              <label className="payment-field"><span>الخزينة</span>
                <select className="payment-control" value={source} onChange={event => setSource(event.target.value as CreditPayment["source"])} disabled={busy}>
                  <option value="cash_register">{creditSources.cash_register}</option>
                  <option value="main_safe">{creditSources.main_safe}</option>
                </select>
              </label>
            </div>
            <div className="payment-fields">
              <button className="payment-control payment-button payment-primary" disabled={busy}>{busy ? "جارٍ التسجيل…" : "تأكيد الدفعة"}</button>
              <button type="button" className="payment-control payment-button" disabled={busy} onClick={() => setSelected(null)}>إلغاء</button>
            </div>
          </div>
        </form>
      )}
      {loading ? <p role="status">جارٍ تحميل الدفتر…</p> : visible.length === 0 && !error ? <p>لا توجد حسابات مطابقة.</p> : null}
      {visible.map(([key, account]) => {
        const inspected = account.entries.find(invoice => invoice.id === detailId);
        return (
        <details key={key} className="border border-[#888888] bg-[#c3c6bb]">
          <summary className="cursor-pointer p-3">
            <span className="inline-flex max-w-full flex-wrap gap-x-4 gap-y-1 align-middle">
              {account.remaining === 0 ? <s className="allow-wrap font-bold">{account.name}</s> : <strong className="allow-wrap">{account.name}</strong>}
              <span>{account.remaining === 0 ? "مسدد" : currency.format(account.remaining)}</span>
            </span>
          </summary>
          {type === "sales" && (
            <dl className="grid grid-cols-1 gap-2 border-t border-[#888888] p-3 min-[400px]:grid-cols-3" aria-label="ملخص حساب العميل">
              {[
                ["الفواتير المفتوحة", account.open],
                ["المدفوع لفواتير الأجل", currency.format(account.paid)],
                ["المستحق على العميل", currency.format(account.remaining)],
              ].map(([label, value]) => (
                <div className="min-w-0 border border-[#888888] bg-[#b8bcb2] p-2" key={label}>
                  <dt className="allow-wrap text-xs">{label}</dt>
                  <dd className="allow-wrap mt-1 font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="responsive-table-wrapper">
            <table className="text-right">
              <thead className="bg-[#222222] text-[#c3c6bb]">
                <tr>{["الفاتورة", "التاريخ", "الإجمالي", "المدفوع", "المتبقي", "الإجراءات"].map(label => <th scope="col" className="p-3" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {account.entries.map(invoice => (
                  <tr key={invoice.id}>
                    <td className="p-3">
                      {invoice.credit_title && <div className="max-w-60 truncate font-bold" title={invoice.credit_title}>{invoice.credit_title}</div>}
                      <bdi>{invoice.invoice_number}</bdi>
                    </td>
                    <td className="p-3"><bdi>{invoice.date}</bdi></td>
                    <td className="p-3">{currency.format(invoice.total)}</td>
                    <td className="p-3">{currency.format(invoice.paid || 0)}</td>
                    <td className="p-3">{currency.format(invoice.remaining)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <button type="button" className={control} aria-expanded={detailId === invoice.id}
                          onClick={() => setDetailId(detailId === invoice.id ? null : invoice.id)}>
                          {detailId === invoice.id ? "إغلاق التفاصيل" : "عرض التفاصيل"}
                        </button>
                        {invoice.remaining > 0 ? <button className={action} type="button" disabled={busy || loading} onClick={() => openPayment(invoice)}>تسجيل دفعة</button> : <span>مسددة</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {inspected && <div className="p-3"><CreditInvoiceDetails key={inspected.id} entry={inspected} /></div>}
        </details>
        );
      })}
    </section>
  );
}
