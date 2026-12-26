import { useEffect, useState } from "react";
import { LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";

export default function LicenseGate() {
  const [deviceId, setDeviceId] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("جاري التحقق من ترخيص هذا الجهاز...");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/license/device").then((response) => response.json()).then((data) => {
      setDeviceId(data.deviceId || "غير متاح");
      setMessage(data.message || "أدخل مفتاح الترخيص لتفعيل هذا الجهاز.");
    }).catch(() => setMessage("تعذر الاتصال بمحرك الترخيص المحلي."));
  }, []);

  const activate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token.trim()) return setMessage("أدخل مفتاح الترخيص أولاً.");
    setBusy(true);
    try {
      const response = await fetch("/api/license/activate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.trim() }) });
      const data = await response.json();
      setMessage(response.ok ? "تم تفعيل الجهاز. أغلق التطبيق وافتحه مرة أخرى." : (data.error || "تعذر تفعيل الترخيص."));
    } catch { setMessage("تعذر الاتصال بخدمة الترخيص."); } finally { setBusy(false); }
  };

  return <div className="min-h-screen bg-[#b2b7af] flex items-center justify-center p-5 font-sans" dir="rtl">
    <div className="w-full max-w-xl bg-[#c3c6bb] border border-[#222222] p-7 space-y-6">
      <div className="flex items-center gap-4 border-b border-[#222222] pb-5"><div className="w-12 h-12 bg-[#222222] text-[#c3c6bb] flex items-center justify-center"><LockKeyhole size={24} /></div><div><h1 className="text-xl font-black tracking-widest" dir="ltr">YMARKET</h1><p className="text-xs font-bold text-[#555555]" dir="ltr">innocode subscription protection</p></div></div>
      <div className="flex items-start gap-3 bg-[#b8bcb2] border border-[#888888] p-4 text-xs font-bold"><ShieldCheck size={18} className="shrink-0" /><p>هذا التطبيق مرتبط بجهاز واحد وبمدة الاشتراك. لا يمكن تشغيل نسخة الترخيص على جهاز آخر.</p></div>
      <div className="space-y-2"><label className="text-xs font-black">معرّف الجهاز</label><div className="bg-[#222222] text-[#c3c6bb] p-3 font-mono text-xs break-all" dir="ltr">{deviceId || "..."}</div></div>
      <form onSubmit={activate} className="space-y-3"><label className="text-xs font-black">مفتاح الاشتراك</label><textarea value={token} onChange={(event) => setToken(event.target.value)} rows={4} dir="ltr" className="w-full bg-[#b8bcb2] border border-[#888888] p-3 font-mono text-xs" placeholder="ألصق مفتاح الترخيص هنا" /><button disabled={busy} className="w-full h-11 bg-[#222222] text-[#c3c6bb] font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">{busy ? <RefreshCw size={16} className="animate-spin" /> : <LockKeyhole size={16} />}{busy ? "جاري التفعيل..." : "تفعيل الجهاز"}</button></form>
      <p className="text-xs font-bold text-[#555555]">{message}</p>
    </div>
  </div>;
}
