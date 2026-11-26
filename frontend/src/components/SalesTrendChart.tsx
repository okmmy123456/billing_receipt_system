"use client";

import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";

export interface MonthlyTrendItem {
  month: number;
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
  outstanding_amount: number;
  prev_year_total: number;
}

export interface YearlyTrendItem {
  year: number;
  invoice_count: number;
  sum_value: number;
  sum_vat: number;
  sum_total: number;
  collected_amount: number;
  outstanding_amount: number;
}

interface SalesTrendChartProps {
  chartYear: number;
  prevYear: number;
  monthly: MonthlyTrendItem[];
  yearly: YearlyTrendItem[];
  selectedMonth?: string;
  selectedYear?: string;
  onSelectMonth?: (month: number) => void;
  onSelectYear?: (year: number) => void;
}

const SHORT_THAI_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

const formatCurrency = (val: number) =>
  Number(val || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCompact = (val: number) => {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
  return val.toFixed(0);
};

export default function SalesTrendChart({
  chartYear,
  prevYear,
  monthly,
  yearly,
  selectedMonth,
  selectedYear,
  onSelectMonth,
  onSelectYear,
}: SalesTrendChartProps) {
  const [chartMode, setChartMode] = useState<"monthly" | "yearly">("monthly");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hasPrevYearData = useMemo(
    () => monthly.some((m) => Number(m.prev_year_total || 0) > 0),
    [monthly]
  );

  // หาค่าสูงสุดเพื่อทำสเกลแกน Y
  const maxVal = useMemo(() => {
    let m = 0;
    if (chartMode === "monthly") {
      monthly.forEach((item) => {
        m = Math.max(m, item.sum_total, item.collected_amount, item.prev_year_total);
      });
    } else {
      yearly.forEach((item) => {
        m = Math.max(m, item.sum_total, item.collected_amount);
      });
    }
    if (m <= 0) return 100;
    // ปัดขึ้นให้ได้เลขแกน Y สวยๆ
    const mag = Math.pow(10, Math.floor(Math.log10(m)));
    return Math.ceil((m * 1.12) / (mag / 2)) * (mag / 2);
  }, [chartMode, monthly, yearly]);

  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((r) => maxVal * r);

  const monthlyYearTotal = useMemo(
    () => monthly.reduce((s, m) => s + Number(m.sum_total || 0), 0),
    [monthly]
  );

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      {/* Header + สวิตช์สลับ รายเดือน / รายปี */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              {chartMode === "monthly"
                ? `กราฟเปรียบเทียบยอดขายรายเดือน (ปี ${chartYear})`
                : "กราฟเปรียบเทียบยอดขายรายปี"}
            </h3>
            <p className="text-xs text-gray-500">
              {chartMode === "monthly"
                ? `รวมทั้งปี ${chartYear}: ฿${formatCurrency(monthlyYearTotal)} · คลิกแท่งเดือนเพื่อดูรายละเอียดเดือนนั้น`
                : `เปรียบเทียบยอดขายรวมทั้งหมด ${yearly.length} ปี · คลิกแท่งปีเพื่อดูรายละเอียดปีนั้น`}
            </p>
          </div>
        </div>

        <div className="inline-flex bg-gray-100 p-1 rounded-lg border border-gray-200 self-start sm:self-auto">
          <button
            onClick={() => {
              setChartMode("monthly");
              setHoveredIdx(null);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              chartMode === "monthly"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            เปรียบเทียบรายเดือน
          </button>
          <button
            onClick={() => {
              setChartMode("yearly");
              setHoveredIdx(null);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              chartMode === "yearly"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            เปรียบเทียบรายปี
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 mb-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-indigo-600 inline-block" />
          ยอดขาย Invoice {chartMode === "monthly" ? `(ปี ${chartYear})` : ""}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
          เก็บเงินแล้ว
        </span>
        {chartMode === "monthly" && hasPrevYearData && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-300 inline-block" />
            ยอดขายปีก่อนหน้า ({prevYear})
          </span>
        )}
      </div>

      {/* พื้นที่กราฟแท่ง */}
      {chartMode === "yearly" && yearly.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-400">
          ยังไม่มีข้อมูลยอดขายรายปีสำหรับแสดงกราฟ
        </div>
      ) : (
        <div className="relative pt-4 pb-2">
          <div className="flex">
            {/* แกน Y */}
            <div className="w-14 pr-2 flex flex-col justify-between h-60 text-[11px] text-gray-400 font-mono text-right shrink-0 select-none">
              {yTicks.map((t, i) => (
                <span key={i} className="-translate-y-1.5">
                  {formatCompact(t)}
                </span>
              ))}
            </div>

            {/* พื้นที่แท่งกราฟ + เส้น Grid */}
            <div className="flex-1 relative h-60 border-l border-b border-gray-200">
              {/* เส้น Grid แนวนอน */}
              {[0, 25, 50, 75].map((pct) => (
                <div
                  key={pct}
                  className="absolute left-0 right-0 border-t border-dashed border-gray-100 pointer-events-none"
                  style={{ top: `${pct}%` }}
                />
              ))}

              {/* โหมดรายเดือน (12 เดือน) */}
              {chartMode === "monthly" && (
                <div className="relative z-10 h-full grid grid-cols-12 gap-1 sm:gap-2 px-1 sm:px-2 items-end">
                  {monthly.map((item, idx) => {
                    const invPct = maxVal > 0 ? Math.max(0, (item.sum_total / maxVal) * 100) : 0;
                    const colPct = maxVal > 0 ? Math.max(0, (item.collected_amount / maxVal) * 100) : 0;
                    const prevPct = maxVal > 0 ? Math.max(0, (item.prev_year_total / maxVal) * 100) : 0;
                    const isSelected = selectedMonth && Number(selectedMonth) === item.month;
                    const isHovered = hoveredIdx === idx;

                    return (
                      <div
                        key={item.month}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onClick={() => onSelectMonth?.(item.month)}
                        className={`relative h-full flex flex-col justify-end items-center cursor-pointer group rounded-t-md transition-colors ${
                          isSelected ? "bg-indigo-50/70" : "hover:bg-gray-50/80"
                        }`}
                      >
                        {/* Tooltip */}
                        {isHovered && (
                          <div
                            className={`absolute bottom-full mb-2 z-30 w-56 bg-gray-900 text-white text-xs rounded-lg p-3 shadow-xl pointer-events-none ${
                              idx >= 8 ? "right-0" : idx <= 2 ? "left-0" : "left-1/2 -translate-x-1/2"
                            }`}
                          >
                            <div className="font-bold text-indigo-300 mb-1.5">
                              {SHORT_THAI_MONTHS[item.month - 1]} {chartYear} ({item.invoice_count.toLocaleString()} บิล)
                            </div>
                            <div className="space-y-1">
                              <div className="flex justify-between">
                                <span className="text-gray-300">ยอดขาย Invoice:</span>
                                <span className="font-mono font-semibold">฿{formatCurrency(item.sum_total)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-emerald-300">เก็บเงินแล้ว:</span>
                                <span className="font-mono font-semibold text-emerald-300">
                                  ฿{formatCurrency(item.collected_amount)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-orange-300">ค้างรับ:</span>
                                <span className="font-mono text-orange-300">
                                  ฿{formatCurrency(item.outstanding_amount)}
                                </span>
                              </div>
                              {hasPrevYearData && (
                                <div className="flex justify-between pt-1 mt-1 border-t border-gray-700">
                                  <span className="text-gray-400">ปี {prevYear}:</span>
                                  <span className="font-mono text-gray-300">
                                    ฿{formatCurrency(item.prev_year_total)}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* ป้ายตัวเลขย่อเหนือแท่ง */}
                        {item.sum_total > 0 && (
                          <span className="text-[10px] font-mono text-indigo-700 font-semibold mb-1 hidden md:block">
                            {formatCompact(item.sum_total)}
                          </span>
                        )}

                        {/* กลุ่มแท่งกราฟ */}
                        <div className="w-full h-[85%] flex items-end justify-center gap-0.5 sm:gap-1 px-0.5">
                          {hasPrevYearData && (
                            <div
                              className="w-1/3 max-w-[14px] bg-slate-300 rounded-t transition-all duration-300"
                              style={{ height: `${prevPct}%` }}
                            />
                          )}
                          <div
                            className={`flex-1 max-w-[20px] rounded-t transition-all duration-300 ${
                              isSelected
                                ? "bg-indigo-700 ring-2 ring-indigo-300"
                                : "bg-indigo-600 group-hover:bg-indigo-500"
                            }`}
                            style={{ height: `${invPct}%` }}
                          />
                          <div
                            className="flex-1 max-w-[16px] bg-emerald-500 group-hover:bg-emerald-400 rounded-t transition-all duration-300"
                            style={{ height: `${colPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* โหมดรายปี */}
              {chartMode === "yearly" && (
                <div className="relative z-10 h-full flex items-end justify-around gap-4 px-4">
                  {yearly.map((item, idx) => {
                    const invPct = maxVal > 0 ? Math.max(0, (item.sum_total / maxVal) * 100) : 0;
                    const colPct = maxVal > 0 ? Math.max(0, (item.collected_amount / maxVal) * 100) : 0;
                    const prevYr = idx > 0 ? yearly[idx - 1] : null;
                    const yoyPct =
                      prevYr && prevYr.sum_total > 0
                        ? ((item.sum_total - prevYr.sum_total) / prevYr.sum_total) * 100
                        : null;
                    const isSelected = selectedYear && Number(selectedYear) === item.year;
                    const isHovered = hoveredIdx === idx;

                    return (
                      <div
                        key={item.year}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onClick={() => onSelectYear?.(item.year)}
                        className={`relative h-full flex-1 max-w-[160px] flex flex-col justify-end items-center cursor-pointer group rounded-t-lg transition-colors ${
                          isSelected ? "bg-indigo-50/70" : "hover:bg-gray-50/80"
                        }`}
                      >
                        {/* Tooltip */}
                        {isHovered && (
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-30 w-60 bg-gray-900 text-white text-xs rounded-lg p-3 shadow-xl pointer-events-none">
                            <div className="font-bold text-indigo-300 mb-1.5 flex items-center justify-between">
                              <span>ปี {item.year} ({item.invoice_count.toLocaleString()} บิล)</span>
                              {yoyPct !== null && (
                                <span className={yoyPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                                  {yoyPct >= 0 ? "+" : ""}
                                  {yoyPct.toFixed(1)}% YoY
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              <div className="flex justify-between">
                                <span className="text-gray-300">Sum of Value:</span>
                                <span className="font-mono">฿{formatCurrency(item.sum_value)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-300">ยอดขาย Invoice:</span>
                                <span className="font-mono font-semibold">฿{formatCurrency(item.sum_total)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-emerald-300">เก็บเงินแล้ว:</span>
                                <span className="font-mono text-emerald-300">
                                  ฿{formatCurrency(item.collected_amount)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-orange-300">ค้างรับ:</span>
                                <span className="font-mono text-orange-300">
                                  ฿{formatCurrency(item.outstanding_amount)}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-col items-center mb-1">
                          <span className="text-xs font-mono font-bold text-indigo-700">
                            ฿{formatCompact(item.sum_total)}
                          </span>
                          {yoyPct !== null && (
                            <span
                              className={`text-[10px] font-semibold ${
                                yoyPct >= 0 ? "text-emerald-600" : "text-rose-600"
                              }`}
                            >
                              {yoyPct >= 0 ? "▲ +" : "▼ "}
                              {yoyPct.toFixed(1)}%
                            </span>
                          )}
                        </div>

                        <div className="w-full h-[80%] flex items-end justify-center gap-2 px-3">
                          <div
                            className={`w-10 rounded-t-md transition-all duration-300 ${
                              isSelected
                                ? "bg-indigo-700 ring-2 ring-indigo-300"
                                : "bg-indigo-600 group-hover:bg-indigo-500"
                            }`}
                            style={{ height: `${invPct}%` }}
                          />
                          <div
                            className="w-8 bg-emerald-500 group-hover:bg-emerald-400 rounded-t-md transition-all duration-300"
                            style={{ height: `${colPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* แกน X (ป้ายเดือน / ป้ายปี) */}
          <div className="flex mt-2">
            <div className="w-14 shrink-0" />
            {chartMode === "monthly" ? (
              <div className="flex-1 grid grid-cols-12 gap-1 sm:gap-2 px-1 sm:px-2 text-center">
                {SHORT_THAI_MONTHS.map((label, idx) => {
                  const mNum = idx + 1;
                  const isSelected = selectedMonth && Number(selectedMonth) === mNum;
                  return (
                    <button
                      key={label}
                      onClick={() => onSelectMonth?.(mNum)}
                      className={`text-[11px] font-medium py-0.5 rounded transition-colors ${
                        isSelected
                          ? "text-indigo-700 font-bold bg-indigo-50"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex justify-around gap-4 px-4 text-center">
                {yearly.map((item) => {
                  const isSelected = selectedYear && Number(selectedYear) === item.year;
                  return (
                    <button
                      key={item.year}
                      onClick={() => onSelectYear?.(item.year)}
                      className={`flex-1 max-w-[160px] text-xs font-semibold py-0.5 rounded transition-colors ${
                        isSelected
                          ? "text-indigo-700 bg-indigo-50"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      ปี {item.year}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
