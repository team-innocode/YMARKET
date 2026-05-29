import React, { useState } from "react";
import { Lock, User as UserIcon, Store, AlertTriangle, ArrowRight } from "lucide-react";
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
          setError("خطأ 404: الخادم الخلفي (API) غير متوفر على هذا المستضيف. تأكد من تشغيل خادم Node.js مع قاعدة البيانات (المنصة مثل Vercel لا تدعم خادم SQLite المباشر).");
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6 select-none font-sans" id="login-screen">
      {/* Decorative Blur Backdrops */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-slate-400/5 rounded-full blur-3xl -z-10 animate-pulse"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-slate-500/5 rounded-full blur-3xl -z-10 animate-pulse"></div>

      <div className="w-full max-w-lg bg-white rounded-3xl p-8 md:p-10 border border-slate-200/80 shadow-[0_20px_50px_rgba(0,0,0,0.03)]" id="login-card">
        {/* Top Header Section */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-950 flex items-center justify-center text-white mb-4 shadow-md">
            <Store size={32} />
          </div>
          <h2 className="text-2xl font-black text-slate-950 tracking-tight">نظام كاشير السوبرماركت</h2>
          <p className="text-slate-900 text-sm font-extrabold mt-1">سجل دخولك لبدء إدارة المبيعات والمخازن</p>
        </div>

        {/* Action Error Box */}
        {error && (
          <div className="mb-6 flex items-center gap-3 bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-sm" id="login-error">
            <AlertTriangle size={18} className="shrink-0" />
            <p className="font-medium text-right flex-1">{error}</p>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 text-right uppercase tracking-wider">اسم المستخدم</label>
            <div className="relative">
              <input
                id="input-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="أدخل اسم المستخدم (مثال: admin)"
                className="w-full bg-slate-50 border border-slate-250 rounded-xl px-4 py-3.5 pr-11 text-right text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950 transition-all text-sm"
              />
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-700">
                <UserIcon size={18} />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 text-right uppercase tracking-wider">كلمة المرور</label>
            <div className="relative">
              <input
                id="input-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور"
                className="w-full bg-slate-50 border border-slate-250 rounded-xl px-4 py-3.5 pr-11 text-right text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950/20 focus:border-slate-950 transition-all text-sm"
              />
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-700">
                <Lock size={18} />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            id="btn-login-submit"
            type="submit"
            disabled={loading}
            className="w-full bg-slate-950 hover:bg-black text-white font-bold py-4 px-6 rounded-xl shadow-lg shadow-slate-950/10 transition-all duration-300 flex items-center justify-center gap-2 mt-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                <ArrowRight size={18} className="text-white transform rotate-180" />
                <span>دخول آمن للنظام</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Fill Demo Accounts */}
        <div className="mt-8 pt-8 border-t border-slate-100" id="login-helper-accounts">
          <p className="text-xs font-bold text-slate-700 text-center mb-4 uppercase tracking-wider">حسابات تجريبية سريعة</p>
          <div className="grid grid-cols-3 gap-2">
            <button
              id="btn-fill-admin"
              type="button"
              onClick={() => fillCredentials("admin")}
              className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-800 px-3 py-2.5 rounded-xl border border-slate-100/50 transition-all cursor-pointer text-center"
            >
              المدير
            </button>
            <button
              id="btn-fill-cashier"
              type="button"
              onClick={() => fillCredentials("cashier")}
              className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-800 px-3 py-2.5 rounded-xl border border-slate-100/50 transition-all cursor-pointer text-center"
            >
              الكاشير
            </button>
            <button
              id="btn-fill-store"
              type="button"
              onClick={() => fillCredentials("storekeeper")}
              className="bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-800 px-3 py-2.5 rounded-xl border border-slate-100/50 transition-all cursor-pointer text-center"
            >
              أمين المخزن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
