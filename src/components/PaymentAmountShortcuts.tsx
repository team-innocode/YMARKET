export default function PaymentAmountShortcuts({ onSelect }: {
  onSelect: (amount: number | null) => void;
}) {
  return (
    <div className="payment-shortcuts" role="group" aria-label="اختصارات المبلغ المدفوع">
      <div className="payment-fields">
        <button type="button" className="payment-control payment-button" onClick={() => onSelect(null)}>كامل المبلغ</button>
        <button type="button" className="payment-control payment-button" onClick={() => onSelect(0)}>كامل المبلغ آجل</button>
      </div>
      <div className="payment-presets">
        {[50, 100, 200].map(amount => (
          <button type="button" className="payment-control payment-button" key={amount}
            aria-label={`تعيين المدفوع إلى ${amount} جنيه`} onClick={() => onSelect(amount)}>
            {amount}
          </button>
        ))}
      </div>
    </div>
  );
}
