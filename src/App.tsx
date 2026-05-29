import { useState, useEffect } from "react";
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
import { Menu } from "lucide-react";

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div
      className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans select-none"
      id="app-container"
      style={{ direction: "rtl" }}
    >
      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/40 z-40 md:hidden backdrop-blur-sm transition-opacity" 
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Panel - Responsive */}
      <div 
        className={`fixed inset-y-0 right-0 z-50 w-full sm:w-[85%] max-w-[340px] md:w-64 lg:w-[320px] md:relative transform transition-transform duration-300 ease-in-out md:translate-x-0 ${isMobileMenuOpen ? "translate-x-0" : "translate-x-full"} md:flex flex-col shrink-0 p-4 sm:p-5 md:p-6`} 
        id="app-sidebar-panel"
      >
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setIsMobileMenuOpen(false); // Auto close mobile menu after selection
          }}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      </div>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50" id="app-main-viewport">
        
        {/* Mobile Header */}
        <div className="bg-white px-4 py-3 md:hidden flex justify-between items-center border-b border-slate-200 shrink-0 shadow-sm z-30" id="mobile-header">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-transparent shadow-sm"
            >
              <Menu size={20} strokeWidth={2} />
            </button>
            <div className="text-right">
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">YMARKET</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex justify-center items-center font-bold text-xs shadow-sm">
              {currentUser.name ? currentUser.name[0] : "م"}
            </span>
          </div>
        </div>

        {/* Dynamic Target View */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col w-full relative" id="app-viewport-inner">
          {renderActiveView()}
        </div>
      </div>
    </div>
  );
}
