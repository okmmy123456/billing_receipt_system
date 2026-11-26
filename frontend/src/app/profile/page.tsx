"use client";

import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "@/context/AuthContext";
import { 
  User as UserIcon, 
  Mail, 
  Phone, 
  ShieldCheck, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Loader2,
  Lock,
  KeyRound,
  ArrowLeft
} from "lucide-react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5006";

export default function ProfilePage() {
  const { user, token, updateUserProfile } = useAuth();

  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [phone, setPhone] = useState("");
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetchProfile();
  }, [token]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_URL}/api/auth/profile`);
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setFirstname(d.firstname || "");
        setLastname(d.lastname || "");
        setPhone(d.phone || "");
        updateUserProfile(d);
      }
    } catch (err: any) {
      console.error("Failed to fetch profile:", err);
      // Fallback to local user
      if (user) {
        setFirstname(user.firstname || "");
        setLastname(user.lastname || "");
        setPhone(user.phone || "");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setMessage(null);

      const res = await axios.put(`${API_URL}/api/auth/profile`, {
        firstname,
        lastname,
        phone,
      });

      if (res.data?.success) {
        setMessage({ type: "success", text: "บันทึกข้อมูลโปรไฟล์สำเร็จเรียบร้อยแล้ว" });
        updateUserProfile(res.data.data, res.data.token);
      } else {
        setMessage({ type: "error", text: res.data?.error || "เกิดข้อผิดพลาดในการบันทึก" });
      }
    } catch (err: any) {
      console.error("Failed to update profile:", err);
      setMessage({ 
        type: "error", 
        text: err.response?.data?.error || err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ" 
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      {/* Header & Back Navigation */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-lg hover:bg-gray-100"
              title="กลับหน้าหลัก"
            >
              <ArrowLeft size={18} />
            </Link>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">โปรไฟล์ผู้ใช้งาน</h1>
          </div>
          <p className="text-sm text-gray-500 pl-7">
            จัดการและแก้ไขข้อมูลส่วนตัวของคุณในระบบการเงิน (ชื่อ-นามสกุล และเบอร์โทรติดต่อ)
          </p>
        </div>
      </div>

      {/* Profile Overview Card */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 relative z-10">
          {/* Avatar with initial */}
          <div className="w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-3xl font-extrabold text-white shadow-inner shrink-0">
            {firstname ? firstname.charAt(0).toUpperCase() : user?.email?.charAt(0).toUpperCase() || "U"}
          </div>

          <div className="text-center sm:text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mb-1.5">
              <h2 className="text-xl font-bold truncate">
                {firstname || lastname ? `${firstname} ${lastname}`.trim() : "ยังไม่ได้ระบุชื่อ"}
              </h2>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                user?.role === "ADMIN"
                  ? "bg-amber-400/20 text-amber-200 border-amber-300/40"
                  : "bg-white/20 text-white border-white/30"
              }`}>
                {user?.role === "ADMIN" ? "ผู้ดูแลระบบ (Admin)" : "เจ้าหน้าที่การเงิน (AR)"}
              </span>
            </div>

            <p className="text-sm text-blue-100 flex items-center justify-center sm:justify-start gap-1.5 mb-2 font-mono">
              <Mail size={14} className="shrink-0" />
              <span>{user?.email}</span>
            </p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs text-blue-100/90 pt-1 border-t border-white/15">
              <span className="flex items-center gap-1">
                <Phone size={13} /> {phone || "ยังไม่ระบุเบอร์โทร"}
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck size={13} /> สถานะ: ปกติ (Active)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Messages */}
      {message && (
        <div className={`p-4 rounded-xl flex items-center gap-3 border shadow-xs animate-in fade-in duration-200 ${
          message.type === "success"
            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
            : "bg-rose-50 border-rose-200 text-rose-800"
        }`}>
          {message.type === "success" ? (
            <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle size={20} className="text-rose-600 shrink-0" />
          )}
          <span className="text-sm font-medium">{message.text}</span>
        </div>
      )}

      {/* Main Edit Form & Account Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Edit Form */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
            <h3 className="font-bold text-gray-800 text-sm flex items-center gap-2">
              <UserIcon size={16} className="text-blue-600" />
              <span>ข้อมูลส่วนตัว (Personal Details)</span>
            </h3>
            <span className="text-xs text-gray-400">* บันทึกแล้วจะมีผลกับชื่อผู้ออกบิลและผู้จัดทำเอกสาร</span>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-gray-400 gap-2">
                <Loader2 size={24} className="animate-spin text-blue-600" />
                <span className="text-xs">กำลังโหลดข้อมูลโปรไฟล์...</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Firstname */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      ชื่อจริง (First Name) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder="ระบุชื่อจริงภาษาไทย หรือ ภาษาอังกฤษ"
                        value={firstname}
                        onChange={(e) => setFirstname(e.target.value)}
                        className="w-full pl-3.5 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all placeholder:text-gray-400"
                      />
                    </div>
                  </div>

                  {/* Lastname */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      นามสกุล (Last Name)
                    </label>
                    <input
                      type="text"
                      placeholder="ระบุนามสกุล"
                      value={lastname}
                      onChange={(e) => setLastname(e.target.value)}
                      className="w-full pl-3.5 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all placeholder:text-gray-400"
                    />
                  </div>
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    เบอร์โทรศัพท์ / เบอร์ติดต่อภายใน (Phone Number)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                      <Phone size={15} />
                    </div>
                    <input
                      type="text"
                      placeholder="เช่น 02-651-7717 ต่อ 245 หรือ 081-xxx-xxxx"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none transition-all placeholder:text-gray-400 font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    เบอร์โทรนี้สามารถใช้ระบุในข้อมูลผู้จัดทำ หรือข้อมูลติดต่อแผนกการเงินได้
                  </p>
                </div>

                {/* Email (Read only) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-gray-700">
                      อีเมลประจำตัว (Email Address)
                    </label>
                    <span className="text-[11px] text-gray-400 flex items-center gap-1">
                      <Lock size={11} /> ไม่อนุญาตให้แก้ไขอีเมลหลัก
                    </span>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                      <Mail size={15} />
                    </div>
                    <input
                      type="email"
                      readOnly
                      disabled
                      value={user?.email || ""}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-gray-200 bg-gray-50 text-gray-500 rounded-xl cursor-not-allowed select-none font-mono"
                    />
                  </div>
                </div>

                {/* Submit Button */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </>
                    ) : (
                      <>
                        <Save size={16} />
                        <span>บันทึกการเปลี่ยนแปลง</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>

        {/* Right Column: Account & Security Card */}
        <div className="space-y-6">
          {/* Account Security Info */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs p-5 space-y-4">
            <h3 className="font-bold text-gray-800 text-sm flex items-center gap-2 border-b border-gray-100 pb-3">
              <KeyRound size={16} className="text-amber-600" />
              <span>ความปลอดภัยของบัญชี</span>
            </h3>

            <div className="space-y-3 text-xs text-gray-600">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-gray-800">ระบบเข้าสู่ระบบด้วย OTP</span>
                  <p className="text-gray-400 mt-0.5">
                    ทุกครั้งที่เข้าใช้งาน ระบบจะส่งรหัสผ่านใช้ครั้งเดียว (OTP 6 หลัก) ไปยังอีเมลของท่าน ปลอดภัยโดยไม่ต้องจำรหัสผ่าน
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldCheck size={15} className="text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-gray-800">ระดับสิทธิ์ (Role)</span>
                  <p className="text-gray-400 mt-0.5">
                    {user?.role === "ADMIN" 
                      ? "ผู้ดูแลระบบเต็มรูปแบบ (สามารถจัดการผู้ใช้และตั้งค่าระบบได้)" 
                      : "เจ้าหน้าที่การเงิน (เข้าถึงระบบออกใบวางบิลและใบเสร็จรับเงิน)"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Shortcuts */}
          {user?.role === "ADMIN" && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs p-5 space-y-3">
              <h3 className="font-bold text-gray-800 text-sm flex items-center gap-2 border-b border-gray-100 pb-3">
                <ShieldCheck size={16} className="text-purple-600" />
                <span>เมนูสำหรับผู้ดูแลระบบ</span>
              </h3>
              <div className="flex flex-col gap-2 text-xs">
                <Link
                  href="/settings/users"
                  className="p-2.5 rounded-xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50/50 text-gray-700 transition flex items-center justify-between font-medium"
                >
                  <span>จัดการรายชื่อผู้ใช้งานทั้งหมด</span>
                  <span className="text-blue-600 font-semibold">&rarr;</span>
                </Link>
                <Link
                  href="/settings/logs"
                  className="p-2.5 rounded-xl border border-gray-100 hover:border-blue-200 hover:bg-blue-50/50 text-gray-700 transition flex items-center justify-between font-medium"
                >
                  <span>ดูบันทึกประวัติการใช้งาน (System Logs)</span>
                  <span className="text-blue-600 font-semibold">&rarr;</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
