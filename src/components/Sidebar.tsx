import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  ShoppingCart,
  TrendingDown,
  Package,
  Truck,
  BarChart3,
  Users,
  ClipboardList,
  LogOut,
  Sparkles,
  Store,
  Settings,
  ClipboardCheck
} from "lucide-react";
import { User } from "../types";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: User | null;
  onLogout: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  currentUser,
  onLogout
}: SidebarProps) {
  if (!currentUser) return null;

  const [marketName, setMarketName] = useState(() => localStorage.getItem("supermarket_market_name") || "سوبرماركت المدينة المنورة");

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data && data.market_name) {
          setMarketName(data.market_name);
          localStorage.setItem("supermarket_market_name", data.market_name);
        }
      })
      .catch(() => {});
  }, [activeTab]);

  const tabs = [
    { id: "dashboard", label: "الشاشة الرئيسية", icon: LayoutDashboard, permission: null },
    { id: "sales", label: "لوحة الكاشير", icon: ShoppingCart, permission: "sales" },
    { id: "purchases", label: "فاتورة مشتريات", icon: TrendingDown, permission: "purchases" },
    { id: "items", label: "إدارة الأصناف", icon: Package, permission: "items" },
    { id: "inventory_audit", label: "جرد مخزن كلي", icon: ClipboardCheck, permission: "items" },
    { id: "suppliers", label: "الموردين", icon: Truck, permission: "suppliers" },
    { id: "reports", label: "التقارير", icon: BarChart3, permission: "reports" },
    { id: "users", label: "المستخدمين", icon: Users, permission: "users" },
    { id: "logs", label: "سجل العمليات", icon: ClipboardList, permission: "reports" },
    { id: "settings", label: "إعدادات المتجر", icon: Settings, permission: "admin" }
  ];

  // Filter tabs by user permissions (admin gets everything)
  const allowedTabs = tabs.filter((tab) => {
    if (tab.permission === null) return true;
    if (currentUser.role === "admin") return true;
    if (tab.permission === "admin") return false;
    return currentUser.permissions.includes(tab.permission);
  });

  return (
    <div className="flex flex-col h-full bg-white border-l border-slate-200 shadow-sm select-none" id="sidebar-container">
      {/* App Branding Capsule matching Professional Polish design HTML */}
      <div className="p-6 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0" id="sidebar-brand">
        <div className="text-right">
          <h1 className="text-lg font-black text-slate-950 tracking-tight">YMARKET</h1>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">{marketName}</p>
        </div>
        <div className="w-10 h-10 bg-slate-950 rounded-xl flex items-center justify-center text-white shadow-lg shadow-slate-200 shrink-0">
          <Store size={22} className="text-slate-100" />
        </div>
      </div>

      {/* Navigation Links List */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto" id="sidebar-navigation">
        <p className="text-[10px] font-bold text-slate-400 px-3 uppercase tracking-wider text-right mb-3">القائمة الرئيسية</p>
        <div className="space-y-1">
          {allowedTabs.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                id={`sidebar-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-sm font-medium ${
                  isActive
                    ? "bg-slate-950 text-white font-semibold shadow-md shadow-slate-950/20"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
                style={{ direction: "rtl" }}
              >
                <IconComponent size={18} className={`${isActive ? "text-white" : "text-slate-400"}`} />
                <span className="flex-1 text-right">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Logout Button */}
        <button
          id="btn-logout"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-3 mt-4 rounded-xl transition-all duration-200 text-sm font-medium text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100"
          style={{ direction: "rtl" }}
        >
          <LogOut size={18} className="text-red-500" />
          <span className="flex-1 text-right">تسجيل الخروج</span>
        </button>
      </nav>

      {/* Modern User Block at bottom */}
      <div className="p-4 border-t border-slate-100 mt-auto shrink-0" id="sidebar-user-card">
        <div className="bg-slate-900 rounded-2xl p-4 text-white flex items-center justify-between gap-3">
          <div className="text-right overflow-hidden flex-1">
            <p className="text-sm font-semibold truncate text-slate-100">{currentUser.name}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {currentUser.role === "admin" ? "مدير النظام" : currentUser.role === "cashier" ? "كاشير الفرع" : "أمين المخازن"}
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-slate-700/80 border border-slate-600 flex items-center justify-center font-bold text-slate-200 shrink-0">
            {currentUser.name ? currentUser.name[0] : "م"}
          </div>
        </div>
      </div>
    </div>
  );
}
