import { useEffect, useRef, useState } from "react";
import type { InvoiceItem } from "../types";
import { creditSources, type CreditInvoice, type CreditPayment } from "../credit";

type InvoiceDetails = {
  invoice: {
    subtotal: number;
    tax: number;
    discount: number;
    created_by?: string;
    notes?: string;
    payment_source: CreditPayment["source"];
  };
  items: (InvoiceItem & { id?: number; returned_quantity?: number })[];
};

const currency = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
const timestamp = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short" });

export default function CreditInvoiceDetails({ entry }: { entry: CreditInvoice }) {
  const [details, setDetails] = useState<InvoiceDetails | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    const controller = new AbortController();
    fetch(`/api/invoices/${entry.id}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("تعذر تحميل الفاتورة.");
        return response.json();
      })
      .then(setDetails)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [entry.id]);

  const initialPaid = (entry.paid || 0) - entry.payments.reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <section className="grid min-w-0 gap-4 border border-[#888888] bg-[#b8bcb2] p-3 sm:p-4" aria-label="تفاصيل الفاتورة">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} className="allow-wrap text-base font-black">{entry.credit_title || "تفاصيل الفاتورة"}</h3>
          <p className="allow-wrap">{entry.customer_supplier_name} · <bdi>{entry.invoice_number}</bdi> · <bdi>{entry.date}</bdi></p>
        </div>
        <button type="button" className="border border-[#888888] px-3 py-2" onClick={async () => {
          try {
            await navigator.clipboard.writeText(entry.invoice_number);
            setStatus("تم نسخ رقم الفاتورة.");
          } catch {
            setStatus("تعذر نسخ رقم الفاتورة.");
          }
        }}>نسخ رقم الفاتورة</button>
      </header>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert" className="allow-wrap">تعذر تحميل بيانات الفاتورة. أغلق التفاصيل وافتحها مرة أخرى.</p>}
      {!details && !error && <p role="status">جارٍ تحميل بيانات الفاتورة…</p>}
      <dl className="grid grid-cols-1 gap-px border border-[#888888] bg-[#888888] min-[400px]:grid-cols-2 xl:grid-cols-4">
        {[
          ["الإجمالي", currency.format(entry.total)],
          ["المدفوع عند الحفظ", currency.format(initialPaid)],
          ["إجمالي المدفوع", currency.format(entry.paid || 0)],
          ["المتبقي", currency.format(entry.remaining)],
          ...(details ? [
            ["قبل الخصم والضريبة", currency.format(details.invoice.subtotal)],
            ["الخصم", currency.format(details.invoice.discount)],
            ["الضريبة", currency.format(details.invoice.tax)],
            ["مسجل الفاتورة", details.invoice.created_by || "غير محدد"],
          ] : []),
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 bg-[#c3c6bb] p-2">
            <dt className="allow-wrap text-xs text-[#444444]">{label}</dt>
            <dd className="allow-wrap font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {details && (
        <>
          {initialPaid > 0 && <p className="allow-wrap">خزينة الدفع عند الحفظ · {creditSources[details.invoice.payment_source] || "غير محددة"}</p>}
          {details.invoice.notes && <p className="allow-wrap">{details.invoice.notes}</p>}
          <div className="responsive-table-wrapper">
            <table className="text-right">
              <caption className="pb-2 text-right font-bold">أصناف الفاتورة</caption>
              <thead className="bg-[#222222] text-[#c3c6bb]"><tr>
                {["الصنف", "الباركود", "الكمية", "المرتجع", "الوحدة", "سعر الوحدة", "الإجمالي"].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}
              </tr></thead>
              <tbody>
                {details.items.map((item, index) => (
                  <tr key={item.id ?? index}>
                    <td className="p-2">{item.name}</td><td className="p-2"><bdi>{item.barcode}</bdi></td>
                    <td className="p-2">{item.quantity}</td><td className="p-2">{item.returned_quantity || 0}</td>
                    <td className="p-2">{item.unit}</td><td className="p-2">{currency.format(item.price)}</td>
                    <td className="p-2">{currency.format(item.total)}</td>
                  </tr>
                ))}
                {details.items.length === 0 && <tr><td className="p-2" colSpan={7}>لا توجد أصناف محفوظة.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="responsive-table-wrapper">
        <table className="text-right">
          <caption className="pb-2 text-right font-bold">سجل دفعات الأجل</caption>
          <thead className="bg-[#222222] text-[#c3c6bb]"><tr>
            {["المبلغ", "الخزينة", "التاريخ والوقت", "مسجل الدفعة"].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}
          </tr></thead>
          <tbody>
            {entry.payments.map(payment => (
              <tr key={payment.requestId}>
                <td className="p-2">{currency.format(payment.amount)}</td>
                <td className="p-2">{creditSources[payment.source]}</td>
                <td className="p-2">{timestamp.format(new Date(payment.createdAt))}</td>
                <td className="p-2">{payment.createdBy || "غير محدد"}</td>
              </tr>
            ))}
            {entry.payments.length === 0 && <tr><td className="p-2" colSpan={4}>لا توجد دفعات أجل حتى الآن.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
