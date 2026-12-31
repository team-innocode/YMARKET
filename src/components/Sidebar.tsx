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
  Settings, Banknote,
  ClipboardCheck,
  ChevronDown,
  ChevronUp,
  Cpu,
  Terminal,
  FileText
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
    { id: "invoices_register", label: "سجل الفواتير", icon: FileText, permission: "reports" },
    { id: "credit", label: "دفتر الأجل", icon: ClipboardList, permission: "admin" },
    { id: "items", label: "إدارة الأصناف", icon: Package, permission: "items" },
    { id: "inventory_audit", label: "جرد المخزن الكلي", icon: ClipboardCheck, permission: "items" },
    { id: "suppliers", label: "سجل الموردين", icon: Truck, permission: "suppliers" },
    { id: "reports", label: "التقارير المحاسبية", icon: BarChart3, permission: "reports" },
    { id: "users", label: "إدارة المستخدمين", icon: Users, permission: "users" },
    { id: "logs", label: "سجل العمليات", icon: ClipboardList, permission: "reports" },
    { id: "settings", label: "إعدادات النظام", icon: Settings, permission: "admin" },
    { id: "treasury", label: "اللوحة المالية", icon: Banknote, permission: "admin" },
    { id: "developer", label: "لوحة تحكم المبرمج", icon: Terminal, permission: "developer" }
  ];

  // Filter tabs by user permissions (developer and admin get full access)
  const allowedTabs = tabs.filter((tab) => {
    if (currentUser.role === "developer") return true;
    if (tab.permission === "developer") return false;
    if (tab.permission === null) return true;
    if (currentUser.role === "admin") return true;
    if (tab.permission === "admin") return false;
    return currentUser.permissions?.includes(tab.permission);
  });

  const VISIBLE_TABS_COUNT = 9;
  const visibleTabs = showAllTabs ? allowedTabs : allowedTabs.slice(0, VISIBLE_TABS_COUNT);
  const hasMoreTabs = allowedTabs.length > VISIBLE_TABS_COUNT;

  return (
    <div className="flex flex-col h-full bg-[#c3c6bb] select-none overflow-hidden font-sans" id="sidebar-container">
      
      {/* Brand & Market Header */}
      <div className="p-4 border-b border-[#222222] flex flex-col gap-2 shrink-0 bg-[#c3c6bb]" id="sidebar-brand">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu size={16} strokeWidth={1.5} className="text-[#000000]" />
            <span className="text-xs font-black text-[#000000] tracking-wider font-sans">إينوكود الرقمية</span>
          </div>
          <span className="text-xs font-bold text-[#555555] font-mono">الإصدار ٣.٢</span>
        </div>

        <div className="pt-2 border-t border-[#888888] text-right">
          <h1 className="text-xs font-extrabold text-[#000000] truncate">{marketName}</h1>
          <p className="text-xs text-[#555555] font-semibold mt-0.5">الفرع الرئيسي | نشط</p>
        </div>
      </div>

      {/* Navigation Items List */}
      <nav className="flex-1 py-3 px-0 flex flex-col overflow-y-auto" id="sidebar-navigation">
        <div className="px-4 pb-2 text-xs font-bold text-[#555555] uppercase tracking-wider">
          أقسام المنظومة
        </div>

        <div className="space-y-1 flex-1">
          {visibleTabs.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                id={`sidebar-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full h-9 flex items-center gap-2 px-4 transition-colors text-xs text-right cursor-pointer ${
                  isActive
                    ? "bg-[#222222] text-[#c3c6bb] font-bold"
                    : "text-[#222222] font-bold hover:bg-[#b8bcb2]"
                }`}
                style={{ direction: "rtl" }}
              >
                <IconComponent size={16} strokeWidth={1.5} className={isActive ? "text-[#c3c6bb]" : "text-[#222222]"} />
                <span className="flex-1 truncate">{tab.label}</span>
              </button>
            );
          })}
          
          {hasMoreTabs && (
             <button
               onClick={() => setShowAllTabs(!showAllTabs)}
               className="w-full h-9 flex items-center justify-between px-4 text-xs font-bold text-[#444444] hover:text-[#000000] hover:bg-[#b8bcb2] transition-colors cursor-pointer"
             >
               <span>{showAllTabs ? "طي القائمة" : "عرض بقية الأقسام"}</span>
               {showAllTabs ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />}
             </button>
          )}
        </div>
      </nav>

      {/* User Information & System Footer */}
      <div className="p-4 border-t border-[#222222] flex items-center justify-between shrink-0 bg-[#c3c6bb]" id="sidebar-user-card">
        <div className="text-right overflow-hidden">
          <p className="text-xs font-bold truncate text-[#000000]">{currentUser.name}</p>
          <p className="text-xs text-[#555555] font-semibold">
            {currentUser.role === "admin" ? "مدير النظام" : currentUser.role === "cashier" ? "الكاشير" : "المخزن"}
          </p>
        </div>
        
        <button
          onClick={onLogout}
          title="تسجيل الخروج"
          className="w-8 h-8 flex items-center justify-center text-[#222222] hover:bg-[#222222] hover:text-[#c3c6bb] border border-[#888888] transition-colors cursor-pointer"
        >
          <LogOut size={16} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
