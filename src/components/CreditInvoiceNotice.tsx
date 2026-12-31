export default function CreditInvoiceNotice({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 border border-[#888888] border-s-4 border-s-[#222222] bg-[#c3c6bb] p-3">
      <p role="status" className="allow-wrap text-xs font-bold">عند الحفظ، سيُسجّل المبلغ المتبقي من الفاتورة في دفتر الأجل.</p>
      <label className="grid min-w-0 gap-1 text-xs font-semibold">
        عنوان مخصص للفاتورة في الدفتر (اختياري)
        <input type="text" maxLength={120} value={value}
          onChange={event => onChange(event.target.value)}
          className="h-9 w-full border border-[#888888] bg-[#b8bcb2] px-3" />
      </label>
    </div>
  );
}
