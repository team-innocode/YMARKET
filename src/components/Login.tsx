import React, { useState } from "react";
import { Lock, User as UserIcon, AlertTriangle, ArrowRight, Cpu } from "lucide-react";
import { User } from "../types";

interface LoginProps {
  onLoginSuccess: (user: User) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError("الرجاء إدخال اسم المستخدم وكلمة المرور.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        if (response.status === 404) {
          setError("خطأ 404: الخادم الخلفي (API) غير متوفر على هذا المستضيف. تأكد من تشغيل خادم Node.js مع قاعدة البيانات.");
          return;
        }
        try {
          const errData = await response.json();
          setError(errData.message || `خطأ من الخادم (رمز: ${response.status})`);
        } catch {
          setError(`حدث خطأ في الخادم (رمز: ${response.status}).`);
        }
        return;
      }

      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        setError("خطأ في الاستجابة: الخادم لم يعيد بيانات JSON صالحة. هل الخادم الخلفي Express يعمل؟");
        return;
      }

      const data = await response.json();
      if (data.success) {
        onLoginSuccess(data.user);
      } else {
        setError(data.message || "اسم المستخدم أو كلمة المرور غير صحيحة.");
      }
    } catch (err) {
      setError("حدث خطأ في الاتصال بالشبكة. يرجى التأكد من تشغيل خادم Node.js الخلفي بنجاح.");
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (role: string) => {
    if (role === "admin") {
      setUsername("admin");
      setPassword("admin123");
    } else if (role === "cashier") {
      setUsername("cashier");
      setPassword("cashier123");
    } else if (role === "storekeeper") {
      setUsername("store");
      setPassword("store123");
    }
    setError("");
  };

  return (
    <div className="min-h-screen bg-[#b2b7af] flex flex-col justify-center items-center p-4 select-none font-sans" id="login-screen" style={{ direction: "rtl" }}>
      <div className="w-full max-w-md bg-[#c3c6bb] border border-[#222222] p-6 md:p-8 relative" id="login-card">
        
        {/* Company Header */}
        <div className="flex items-center justify-between border-b border-[#222222] pb-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#222222] text-[#c3c6bb] flex items-center justify-center">
              <Cpu size={22} strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="text-lg font-black text-[#000000] tracking-widest font-mono uppercase">INNOCODE</h1>
              <p className="text-[10px] font-mono font-bold text-[#555555] tracking-tight -mt-0.5">innovation in every line</p>
            </div>
          </div>
          <div className="text-left font-mono">
            <span className="text-[10px] font-bold text-[#000000] block">YMARKET</span>
            <span className="text-[9px] text-[#555555] block">نظام المبيعات</span>
          </div>
        </div>

        {/* System Title */}
        <div className="mb-6 text-right">
          <h2 className="text-base font-bold text-[#000000]">تسجيل الدخول للنظام</h2>
          <p className="text-xs text-[#555555] font-semibold mt-0.5">أدخل بيانات الاعتماد للمتابعة في التحكم بالمتجر والمبيعات</p>
        </div>

        {/* Action Error Box */}
        {error && (
          <div className="mb-5 flex items-start gap-x-4 gap-y-2 bg-[#b8bcb2] border border-[#222222] p-3 text-right" id="login-error">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-[#222222]" />
            <p className="font-bold text-xs text-[#000000] leading-snug">{error}</p>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-[#222222] mb-1 text-right">اسم المستخدم</label>
            <div className="relative">
              <input
                id="input-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="اسم المستخدم"
                className="w-full bg-[#c3c6bb] border border-[#222222] px-3 py-2.5 pr-9 text-right text-xs text-[#000000] font-bold placeholder-[#777777] focus:bg-white focus:outline-none transition-colors"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#555555]">
                <UserIcon size={16} strokeWidth={1.5} />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#222222] mb-1 text-right">كلمة المرور</label>
            <div className="relative">
              <input
                id="input-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full bg-[#c3c6bb] border border-[#222222] px-3 py-2.5 pr-9 text-right text-xs text-[#000000] font-bold placeholder-[#777777] focus:bg-white focus:outline-none transition-colors"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#555555]">
                <Lock size={16} strokeWidth={1.5} />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            id="btn-login-submit"
            type="submit"
            disabled={loading}
            className="w-full bg-[#222222] hover:bg-[#000000] text-[#c3c6bb] font-bold py-3 px-4 transition-colors flex items-center justify-center gap-x-4 gap-y-2 mt-2 disabled:opacity-50 cursor-pointer text-xs border border-[#222222]"
          >
            {loading ? (
              <span className="text-xs">جاري التحقق...</span>
            ) : (
              <>
                <ArrowRight size={16} strokeWidth={1.5} className="transform rotate-180" />
                <span>تسجيل الدخول للنظام</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Fill Demo Accounts */}
        <div className="mt-6 pt-4 border-t border-[#8e9287]" id="login-helper-accounts">
          <p className="text-[10px] font-bold text-[#555555] text-center mb-3">حسابات التجربة السريعة</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              id="btn-fill-admin"
              type="button"
              onClick={() => fillCredentials("admin")}
              className="flex-1 min-w-[70px] bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] text-[10px] font-bold text-[#000000] px-2 py-2 border border-[#222222] transition-colors cursor-pointer text-center"
            >
              المدير
            </button>
            <button
              id="btn-fill-cashier"
              type="button"
              onClick={() => fillCredentials("cashier")}
              className="flex-1 min-w-[70px] bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] text-[10px] font-bold text-[#000000] px-2 py-2 border border-[#222222] transition-colors cursor-pointer text-center"
            >
              الكاشير
            </button>
            <button
              id="btn-fill-store"
              type="button"
              onClick={() => fillCredentials("storekeeper")}
              className="flex-1 min-w-[70px] bg-[#b8bcb2] hover:bg-[#222222] hover:text-[#c3c6bb] text-[10px] font-bold text-[#000000] px-2 py-2 border border-[#222222] transition-colors cursor-pointer text-center"
            >
              أمين المخزن
            </button>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-center text-[#555555]">المدير: <span dir="ltr">admin / admin123</span> — الكاشير: <span dir="ltr">cashier / cashier123</span> — أمين المخزن: <span dir="ltr">store / store123</span></p>
        </div>

        <div className="mt-6 text-center text-[9px] font-mono text-[#666666]">
          INNOCODE INDUSTRIAL CONTROL SYSTEM © 2026
        </div>
      </div>
    </div>
  );
}

