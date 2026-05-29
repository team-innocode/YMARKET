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
  ClipboardCheck,
  ChevronDown,
  ChevronUp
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
  const [showAllTabs, setShowAllTabs] = useState(false);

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

  const VISIBLE_TABS_COUNT = 5;
  const visibleTabs = showAllTabs ? allowedTabs.slice(VISIBLE_TABS_COUNT) : allowedTabs.slice(0, VISIBLE_TABS_COUNT);
  const hasMoreTabs = allowedTabs.length > VISIBLE_TABS_COUNT;

  return (
    <div className="flex flex-col h-full bg-white md:bg-white/90 md:backdrop-blur-2xl rounded-3xl md:rounded-[2.5rem] shadow-2xl md:shadow-[0_10px_40px_-10px_rgba(0,0,0,0.08)] border-[4px] border-[#222] select-none overflow-hidden relative" id="sidebar-container">
      {/* Decorative gradient blur background */}
      <div className="absolute top-0 left-0 w-full h-40 bg-gradient-to-b from-slate-50/80 to-transparent pointer-events-none -z-10 hidden md:block"></div>
      
      {/* App Branding Capsule matching Professional Polish design HTML */}
      <div className="p-6 md:p-8 border-b border-slate-100/50 flex items-center justify-between gap-3 shrink-0 relative z-10" id="sidebar-brand">
        <div className="text-right flex-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tighter">YMARKET</h1>
          <p className="text-[10px] text-slate-500 font-bold mt-1 uppercase tracking-widest max-w-[120px] truncate">{marketName}</p>
        </div>
        <div className="w-12 h-12 bg-gradient-to-br from-slate-800 to-slate-950 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-slate-900/20 shrink-0 transform transition-transform hover:scale-105">
          <Store size={22} strokeWidth={2} className="text-white" />
        </div>
      </div>

      {/* Navigation Links List */}
      <nav className="flex-1 p-4 md:p-5 flex flex-col gap-1 overflow-y-auto relative z-10 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" id="sidebar-navigation">
        <p className="text-[10px] font-bold text-slate-400 px-4 uppercase tracking-widest text-right mb-3 mt-1">القائمة</p>
        <div className="space-y-1.5 flex-1">
          {visibleTabs.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                id={`sidebar-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl transition-all duration-300 text-sm font-bold border-2 ${
                  isActive
                    ? "bg-slate-900 text-white shadow-md shadow-slate-900/10 border-slate-900 translate-x-[-4px]"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 border-transparent hover:border-slate-100"
                }`}
                style={{ direction: "rtl" }}
              >
                <IconComponent size={20} strokeWidth={isActive ? 2.5 : 2} className={`${isActive ? "text-white" : "text-slate-400"} transition-colors`} />
                <span className="flex-1 text-right tracking-tight">{tab.label}</span>
                {isActive && <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></div>}
              </button>
            );
          })}
          
          {hasMoreTabs && (
             <button
               onClick={() => setShowAllTabs(!showAllTabs)}
               className="w-full flex items-center justify-center gap-2 px-4 py-3 mt-2 rounded-2xl transition-all duration-300 text-xs font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-2 border-dashed border-slate-200"
             >
               {showAllTabs ? (
                 <>
                   <span>الرجوع للقائمة السابقة</span>
                   <ChevronUp size={16} strokeWidth={2} />
                 </>
               ) : (
                 <>
                   <span>طائفة أخرى من القائمة</span>
                   <ChevronDown size={16} strokeWidth={2} />
                 </>
               )}
             </button>
          )}
        </div>
      </nav>

      {/* Modern User Block at bottom */}
      <div className="p-4 md:p-5 border-t border-slate-100/50 mt-auto shrink-0 relative z-10 bg-white/50 backdrop-blur-md" id="sidebar-user-card">
        <div className="bg-white border border-slate-100 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-sm hover:shadow-md transition-shadow">
          <div className="text-right overflow-hidden flex-1">
            <p className="text-sm font-extrabold truncate text-slate-800 tracking-tight">{currentUser.name}</p>
            <p className="text-[10px] text-slate-500 mt-0.5 font-bold uppercase tracking-widest">
              {currentUser.role === "admin" ? "مدير النظام" : currentUser.role === "cashier" ? "كاشير" : "أمين مخزن"}
            </p>
          </div>
          
          <button
            onClick={onLogout}
            title="تسجيل الخروج"
            className="w-11 h-11 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 shadow-inner flex items-center justify-center text-slate-700 hover:text-slate-900 shrink-0 transition-colors cursor-pointer group"
          >
            <LogOut size={18} strokeWidth={2.5} className="group-hover:scale-110 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
}
