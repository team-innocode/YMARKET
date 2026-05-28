import { useState, useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { User } from "./types";
import Sidebar from "./components/Sidebar";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import Products from "./components/Products";
import Suppliers from "./components/Suppliers";
import SalesInvoice from "./components/SalesInvoice";
import PurchaseInvoice from "./components/PurchaseInvoice";
import Reports from "./components/Reports";
import UsersManagement from "./components/Users";
import Logs from "./components/Logs";
import Settings from "./components/Settings";
import InventoryAudit from "./components/InventoryAudit";

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState("dashboard");

  // Load user session on startup if saved locally
  useEffect(() => {
    const saved = localStorage.getItem("supermarket_user_session");
    if (saved) {
      try {
        setCurrentUser(JSON.parse(saved));
      } catch (err) {
        localStorage.removeItem("supermarket_user_session");
      }
    }
  }, []);

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem("supermarket_user_session", JSON.stringify(user));
    
    // Automatically route users based on primary roles
    if (user.role === "cashier") {
      setActiveTab("sales");
    } else if (user.role === "storekeeper") {
      setActiveTab("items");
    } else {
      setActiveTab("dashboard");
    }
  };

  const handleLogout = () => {
    if (currentUser) {
      // Dispatch server-side logout logging asynchronously
      fetch("/api/logs", {
        method: "GET" // Log is normally updated via DB but login adds log, we keep logout simple.
      }).catch(() => {});
    }
    
    setCurrentUser(null);
    localStorage.removeItem("supermarket_user_session");
    setActiveTab("dashboard");
  };

  // Switch Sub-views
  const renderActiveView = () => {
    switch (activeTab) {
      case "dashboard":
        return <Dashboard currentUser={currentUser} onNavigateToTab={(tab) => setActiveTab(tab)} />;
      case "sales":
        return <SalesInvoice currentUser={currentUser} />;
      case "purchases":
        return <PurchaseInvoice currentUser={currentUser} />;
      case "items":
        return <Products currentUser={currentUser} />;
      case "inventory_audit":
        return <InventoryAudit currentUser={currentUser} />;
      case "suppliers":
        return <Suppliers currentUser={currentUser} />;
      case "reports":
        return <Reports currentUser={currentUser} />;
      case "users":
        return <UsersManagement currentUser={currentUser} />;
      case "logs":
        return <Logs currentUser={currentUser} />;
      case "settings":
        return <Settings currentUser={currentUser} />;
      default:
        return <Dashboard currentUser={currentUser} onNavigateToTab={(tab) => setActiveTab(tab)} />;
    }
  };

  // If session is unauthenticated, load login UI screen
  if (!currentUser) {
    return (
      <>
        <Login onLoginSuccess={handleLoginSuccess} />
        <Analytics />
      </>
    );
  }

  return (
    <div
      className="flex h-screen bg-slate-50 text-slate-800 overflow-hidden font-sans select-none "
      id="app-container"
      style={{ direction: "rtl" }}
    >
      {/* Right Column: Stunning Sidebar panel (matching Arabic RTL direction perfectly) */}
      <div className="w-64 h-full shrink-0 border-l border-slate-200 hidden md:block" id="app-sidebar-panel">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab);
          }}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      </div>

      {/* Main Left Columns: Dynamic Content and Active view templates */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50" id="app-main-viewport">
        {/* Mobile top utility bar */}
        <div className="bg-white p-4 border-b border-gray-150 flex md:hidden justify-between items-center shrink-0 no-print" id="mobile-header">
          <div className="text-right">
            <h1 className="text-xs font-black text-slate-100">YMARKET</h1>
            <p className="text-[10px] text-gray-400">الوصول المحمول السريع</p>
          </div>

          <div className="flex gap-2">
            {/* Quick selectors row */}
            <select
              id="mobile-tab-router"
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
              className="bg-slate-50 border border-slate-100 text-[11px] font-bold py-1 px-2.5 rounded-lg"
            >
              <option value="dashboard">لوحة التحكم</option>
              {currentUser.role !== "storekeeper" && <option value="sales">فاتورة المبيعات</option>}
              {currentUser.role !== "cashier" && <option value="purchases">فاتورة المشتريات</option>}
              {currentUser.role !== "cashier" && <option value="items">الأصناف والمستودع</option>}
              {currentUser.role !== "cashier" && <option value="inventory_audit">جرد المخزن الكلي</option>}
              {currentUser.role !== "cashier" && <option value="suppliers">الموردين</option>}
              {(currentUser.role === "admin" || currentUser.permissions.includes("reports")) && <option value="reports">التقارير</option>}
              {currentUser.role === "admin" && <option value="users">المستخدمين</option>}
              {(currentUser.role === "admin" || currentUser.permissions.includes("reports")) && <option value="logs">سجل العمليات</option>}
              {currentUser.role === "admin" && <option value="settings">إعدادات المتجر</option>}
            </select>

            <button
              id="mobile-logout-button"
              onClick={handleLogout}
              className="text-xs font-bold text-red-600 bg-red-50 p-1.5 rounded-lg cursor-pointer"
            >
              خروج
            </button>
          </div>
        </div>

        {/* Dynamic active subview */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col" id="app-viewport-inner">
          {renderActiveView()}
        </div>
      </div>
      <Analytics />
    </div>
  );
}
