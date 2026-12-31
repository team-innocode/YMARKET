import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { creditSources, hasNamedCustomer, money, type CreditInvoice, type CreditPayment } from "../credit";

const currency = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
const timestamp = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short" });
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
  const [search, setSearch] = useState("");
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
    const groups = new Map<string, { name: string; remaining: number; entries: CreditInvoice[] }>();
    for (const invoice of invoices) {
      if (invoice.type !== type) continue;
      const name = invoice.customer_supplier_name?.trim() || "حساب بدون اسم";
      const named = type === "purchases" ? Boolean(invoice.customer_supplier_name?.trim()) : hasNamedCustomer(name);
      const key = named ? `اسم:${name}` : `فاتورة:${invoice.id}`;
      const group = groups.get(key) || { name, remaining: 0, entries: [] };
      group.remaining = money(group.remaining + invoice.remaining);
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
      account.entries.some(invoice => invoice.invoice_number.toLowerCase().includes(query));
  });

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
    <section className="space-y-4 text-sm">
      <header className="border border-[#222222] bg-[#c3c6bb] p-4">
        <h2 className="text-xl font-black">دفتر الأجل</h2>
        <p className="allow-wrap mt-1 text-[#444444]">حسابات العملاء والموردين، والفواتير المفتوحة وسجل تسديدها.</p>
      </header>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1">الحسابات
          <select className={control} value={type} onChange={event => {
            setType(event.target.value as CreditInvoice["type"]);
            setSelected(null);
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
        <label className="grid min-w-0 flex-1 basis-48 gap-1">بحث بالاسم أو رقم الفاتورة
          <input className={control} value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <button type="button" className={control} disabled={busy || loading} onClick={() => {
          setLoading(true);
          setError("");
          setSelected(null);
          loadLedger().then(setInvoices).catch(() => setError("تعذر تحميل دفتر الأجل.")).finally(() => setLoading(false));
        }}>تحديث الدفتر</button>
      </div>
      <p className="allow-wrap font-bold">{type === "sales" ? "إجمالي المستحق من العملاء" : "إجمالي المستحق للموردين"} · {currency.format(accounts.reduce((sum, [, account]) => sum + account.remaining, 0))}</p>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="allow-wrap font-bold text-[#881b1b]">{error}</p>}
      {selected && (
        <form onSubmit={submitPayment} className="flex flex-wrap items-end gap-3 border border-[#222222] bg-[#c3c6bb] p-4">
          <p className="allow-wrap w-full font-bold">{type === "sales" ? "تحصيل من العميل" : "دفع للمورد"} · {selected.customer_supplier_name} · {selected.invoice_number} · المتبقي {currency.format(selected.remaining)}</p>
          <label className="grid gap-1">مبلغ الدفعة
            <input ref={paymentAmount} className={control} dir="ltr" type="number" min="0.01" max={selected.remaining} step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} />
          </label>
          <label className="grid gap-1">الخزينة
            <select className={control} value={source} onChange={event => setSource(event.target.value as CreditPayment["source"])} disabled={busy}>
              <option value="cash_register">{creditSources.cash_register}</option>
              <option value="main_safe">{creditSources.main_safe}</option>
            </select>
          </label>
          <button className={action} disabled={busy}>{busy ? "جارٍ التسجيل…" : "تأكيد الدفعة"}</button>
          <button type="button" className={control} disabled={busy} onClick={() => setSelected(null)}>إلغاء</button>
        </form>
      )}
      {loading ? <p role="status">جارٍ تحميل الدفتر…</p> : visible.length === 0 && !error ? <p>لا توجد حسابات مطابقة.</p> : null}
      {visible.map(([key, account]) => (
        <details key={key} className="border border-[#888888] bg-[#c3c6bb]">
          <summary className="cursor-pointer p-3">
            <span className="inline-flex max-w-full flex-wrap gap-x-4 gap-y-1 align-middle">
              {account.remaining === 0 ? <s className="allow-wrap font-bold">{account.name}</s> : <strong className="allow-wrap">{account.name}</strong>}
              <span>{account.remaining === 0 ? "مسدد" : currency.format(account.remaining)}</span>
            </span>
          </summary>
          <div className="responsive-table-wrapper">
            <table className="text-right">
              <thead className="bg-[#222222] text-[#c3c6bb]">
                <tr>{["الفاتورة", "التاريخ", "الإجمالي", "المدفوع", "المتبقي", "الدفعات"].map(label => <th scope="col" className="p-3" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {account.entries.map(invoice => (
                  <tr key={invoice.id}>
                    <td className="p-3"><bdi>{invoice.invoice_number}</bdi></td>
                    <td className="p-3"><bdi>{invoice.date}</bdi></td>
                    <td className="p-3">{currency.format(invoice.total)}</td>
                    <td className="p-3">{currency.format(invoice.paid || 0)}</td>
                    <td className="p-3">{currency.format(invoice.remaining)}</td>
                    <td className="space-y-2 p-3">
                      {invoice.remaining > 0 ? <button className={action} type="button" disabled={busy || loading} onClick={() => openPayment(invoice)}>تسجيل دفعة</button> : <span>مسددة</span>}
                      {invoice.payments.length > 0 && (
                        <details>
                          <summary className="cursor-pointer">سجل الدفعات</summary>
                          <ul className="space-y-1 py-1">
                            {invoice.payments.map(payment => <li key={payment.requestId}>{currency.format(payment.amount)} · {creditSources[payment.source]} · {timestamp.format(new Date(payment.createdAt))}{payment.createdBy && ` · ${payment.createdBy}`}</li>)}
                          </ul>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </section>
  );
}
