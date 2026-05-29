import React, { useEffect, useState } from "react";
import { Users, Plus, Shield, ShieldCheck, Edit2, Trash2, X, AlertTriangle, CheckCircle, Key, Info } from "lucide-react";
import { User } from "../types";

interface UsersProps {
  currentUser: User | null;
}

export default function UsersManagement({ currentUser }: UsersProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Modal controls
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Form states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"admin" | "cashier" | "storekeeper">("cashier");
  
  // Permissions state array
  const [permissions, setPermissions] = useState<string[]>([]);

  const availablePermissions = [
    { id: "sales", label: "درج الكاشير والمبيعات" },
    { id: "purchases", label: "إدخال المشتريات والتوريد" },
    { id: "items", label: "إدارة الأصناف المخزنية والأسعار" },
    { id: "suppliers", label: "إدارة الموردين والجهات" },
    { id: "reports", label: "سحب التقارير والأرباح" },
    { id: "users", label: "التحكم في مستخدمي النظام وصلاحياتهم" },
    { id: "dashboard_stats", label: "رؤية الأرقام والإحصائيات المالية بالشاشة الرئيسية" },
    { id: "view_purchases_invoices", label: "عرض فواتير المشتريات بالشاشة الرئيسية" },
    { id: "edit_invoice", label: "تعديل الفواتير من الشاشة الرئيسية" },
    { id: "delete_invoice", label: "حذف الفواتير من الشاشة الرئيسية" },
    { id: "return_invoice", label: "إجراء مرتجع الفواتير من الشاشة الرئيسية (أمان عالي)" },
  ];

  const fetchUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/users");
      if (!response.ok) throw new Error("تعذر جلب ملفات المستخدمين.");
      const data = await response.json();
      setUsers(data);
    } catch (err: any) {
      setError(err.message || "خطأ غير متوقع.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleOpenAdd = () => {
    setSelectedUser(null);
    setUsername("");
    setPassword("");
    setName("");
    setRole("cashier");
    setPermissions(["sales"]); // Default for cashier
    setError("");
    setShowModal(true);
  };

  const handleOpenEdit = (user: User) => {
    setSelectedUser(user);
    setUsername(user.username);
    setPassword(""); // Do NOT preload password for edit
    setName(user.name);
    setRole(user.role);
    setPermissions(user.permissions || []);
    setError("");
    setShowModal(true);
  };

  const togglePermission = (permId: string) => {
    if (permissions.includes(permId)) {
      setPermissions(permissions.filter((p) => p !== permId));
    } else {
      setPermissions([...permissions, permId]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!username || !name || (!selectedUser && !password)) {
      setError("يرجى تعبئة الحقول الإلزامية كاملة وتحديد الصلاحيات.");
      return;
    }

    const payload = {
      username,
      password: password || undefined,
      name,
      role,
      permissions,
      logCreator: currentUser?.name || "المدير العام"
    };

    try {
      const url = selectedUser ? `/api/users/${selectedUser.id}` : "/api/users";
      const method = selectedUser ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setSuccess(selectedUser ? "تم تعديل ملف وبيانات المستخدم وصلاحياته." : "تم تسجيل حساب المستخدم بنجاح.");
        setShowModal(false);
        fetchUsers();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError("اسم المستخدم مكرر بالفعل أو تعذر على الخادم الحفظ.");
      }
    } catch (err) {
      setError("خطأ اتصال بالخادم.");
    }
  };

  const handleDelete = async (id: number) => {
    if (id === currentUser?.id) {
      alert("خطأ: لا يمكنك حذف حسابك الذي تسجل به حالياً.");
      return;
    }

    if (!window.confirm("هل ترغب بالفعل في حذف حساب هذا المستخدم نهائياً؟")) return;

    try {
      const response = await fetch(`/api/users/${id}?logCreator=${encodeURIComponent(currentUser?.name || "")}`, {
        method: "DELETE"
      });
      if (response.ok) {
        setSuccess("تم إزالة ملف المستخدم بالكامل من النظام.");
        fetchUsers();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError("فشلت عملية الحذف من قاعدة البيانات.");
      }
    } catch (err) {
      setError("خطأ اتصال الخادم.");
    }
  };

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto space-y-4 md:space-y-6 font-sans select-none scrollbar-none" id="users-view" style={{ direction: "rtl" }}>
      {/* Header section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 md:p-6 rounded-3xl border border-gray-100 shadow-sm">
        <div className="text-right">
          <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
            <Users className="text-slate-950" />
            <span>إدارة شؤون موظفي الكاشير والمستخدمين</span>
          </h2>
          <p className="text-xs text-slate-900 font-extrabold mt-1">تعديل صلاحيات بائعي الكشك، إعادة تعيين كلمات المرور، وربط البوابات المالية بكل أمان</p>
        </div>

        {currentUser?.role === "admin" && (
          <button
            id="btn-add-user"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 px-5 rounded-xl text-xs transition-with shadow-md cursor-pointer"
          >
            <Plus size={16} />
            <span>تسجيل مستخدم جديد</span>
          </button>
        )}
      </div>

      {success && (
        <div className="bg-slate-950 border-r-4 border-slate-700 p-4 rounded-xl text-white text-sm flex items-center gap-3 shadow-md shadow-slate-950/10" id="users-success">
          <CheckCircle size={18} />
          <p className="font-semibold text-right">{success}</p>
        </div>
      )}

      {error && !showModal && (
        <div className="bg-red-50 border-r-4 border-red-500 p-4 rounded-xl text-red-700 text-sm flex items-center gap-3" id="users-error">
          <AlertTriangle size={18} />
          <p className="font-semibold text-right">{error}</p>
        </div>
      )}

      {/* Main Staff grid cards */}
      {loading ? (
        <div className="p-12 text-center text-[#222] font-bold">جاري تحميل موظفي الكاشير والمخازن...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" id="users-grid">
          {users.map((u) => (
            <div
              key={u.id}
              className="bg-white rounded-3xl p-5 md:p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden"
              id={`user-card-${u.id}`}
            >
              {currentUser?.role === "admin" && (
                <div className="absolute top-4 left-4 flex gap-1.5">
                  <button
                    id={`btn-edit-user-${u.id}`}
                    onClick={() => handleOpenEdit(u)}
                    className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg cursor-pointer"
                    title="تعديل حساب"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    id={`btn-delete-user-${u.id}`}
                    onClick={() => handleDelete(u.id)}
                    className="p-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/40 rounded-lg cursor-pointer"
                    title="حذف حساب"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}

              <div className="text-right space-y-3">
                <div className="flex items-center gap-2 justify-end mb-1">
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${u.role === "admin" ? "bg-slate-950 text-white border border-slate-900" : u.role === "cashier" ? "bg-slate-200 text-slate-800" : "bg-slate-150 text-slate-600"}`}>
                    {u.role === "admin" ? "مدير النظام العام" : u.role === "cashier" ? "كاشير المبيعات" : "أمين المخزن"}
                  </span>
                  <Shield size={16} className="text-[#222]" />
                </div>

                <div className="space-y-0.5">
                  <h4 className="font-extrabold text-gray-800 text-sm">{u.name}</h4>
                  <p className="text-[11px] text-slate-800 font-mono font-bold">اسم المستخدم: @{u.username}</p>
                </div>

                {/* Display permissions list badges */}
                <div className="pt-3 border-t border-slate-50">
                  <p className="text-[9px] font-extrabold text-slate-800 mb-2 uppercase">الصلاحيات المصرحة</p>
                  <div className="flex flex-wrap gap-1 justify-start">
                    {u.role === "admin" ? (
                      <span className="bg-yellow-500/10 text-yellow-700 text-[9px] font-extrabold px-2 py-0.5 rounded-full">صلاحية مطلقة كاملة</span>
                    ) : u.permissions && u.permissions.length > 0 ? (
                      u.permissions.map((p, idx) => {
                        let label = p;
                        if (p === "sales") label = "مبيعات";
                        else if (p === "purchases") label = "مشتريات";
                        else if (p === "items") label = "مخزن";
                        else if (p === "suppliers") label = "موردين";
                        else if (p === "reports") label = "تقارير";
                        else if (p === "users") label = "مستخدمين";
                        else if (p === "dashboard_stats") label = "أرقام رئيسية";
                        else if (p === "view_purchases_invoices") label = "عرض المشتريات";
                        else if (p === "edit_invoice") label = "تعديل الفواتير";
                        else if (p === "delete_invoice") label = "حذف الفواتير";
                        else if (p === "return_invoice") label = "مرتجع فواتير";
                        return (
                          <span key={idx} className="bg-slate-100 text-slate-700 text-[9px] font-semibold px-2 py-0.5 rounded-full">
                            {label}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-red-500 text-[9px] font-bold">لا توجد صلاحيات معلنة</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* User Form Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-center items-center p-4 z-50 animate-fade-in" id="user-modal">
          <div className="bg-white rounded-3xl w-full max-w-md border border-slate-100 shadow-2xl p-6 relative">
            <button
              id="btn-close-user-modal"
              onClick={() => setShowModal(false)}
              className="absolute top-4 left-4 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-[#222] hover:text-gray-600 transition-all cursor-pointer"
            >
              <X size={16} />
            </button>

            <h3 className="text-base font-black text-gray-800 text-right mb-4">
              {selectedUser ? `تعديل صلاحيات: ${selectedUser.name}` : "تسجيل مستخدم نظام جديد بالفرع"}
            </h3>

            {error && (
              <div className="mb-4 bg-red-50 border-r-3 border-red-500 p-3 rounded-xl text-red-700 text-xs text-right">
                <p className="font-semibold">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-right">
              {/* Display Name */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">الاسم الكامل للموظف</label>
                <input
                  id="modal-user-displayname"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: يوسف رأفت الكاشير"
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-right text-xs focus:outline-none focus:ring-2 focus:ring-slate-950/20"
                />
              </div>

              {/* Username & Password */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">اسم المستخدم</label>
                  <input
                    id="modal-user-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="التسجيل بالانكليزية"
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-left text-xs font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    {selectedUser ? "كلمة المرور الجديدة" : "كلمة المرور"}
                  </label>
                  <input
                    id="modal-user-password"
                    type="password"
                    required={!selectedUser}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={selectedUser ? "اتركه خالياً لعدم التعديل" : "بين 6 لـ 20 رمز"}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-left text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* Base Role selection */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">الدور الفعلي الأساسي</label>
                <select
                  id="modal-user-role"
                  value={role}
                  onChange={(e: any) => {
                    const r = e.target.value;
                    setRole(r);
                    if (r === "admin") {
                      setPermissions(["sales", "purchases", "items", "suppliers", "reports", "users"]);
                    } else if (r === "cashier") {
                      setPermissions(["sales"]);
                    } else if (r === "storekeeper") {
                      setPermissions(["purchases", "items", "suppliers"]);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-right text-xs"
                >
                  <option value="cashier">كاشير مبيعات</option>
                  <option value="storekeeper">أمين مستودع / مخزن</option>
                  <option value="admin">مدير معزز كامل الصلاحيات</option>
                </select>
              </div>

              {/* Custom Permissions checklists */}
              {role !== "admin" && (
                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-xs font-extrabold text-slate-700 mb-2">الصلاحيات التفصيلية الممنوحة</label>
                  <div className="space-y-2">
                    {availablePermissions.map((perm) => {
                      const isChecked = permissions.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className="flex items-center gap-3 bg-slate-50 p-2 rounded-xl border border-slate-100/50 hover:bg-slate-100/50 cursor-pointer text-xs"
                        >
                          <input
                            id={`perm-checkbox-${perm.id}`}
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => togglePermission(perm.id)}
                            className="w-4 h-4 text-slate-950 rounded border-gray-300 focus:ring-slate-950"
                          />
                          <span className="flex-1 text-right text-gray-700 font-semibold">{perm.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                id="btn-save-user-submit"
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-with flex items-center justify-center gap-1.5 mt-4 cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span>الموافقة وتحديث الصلاحيات</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
