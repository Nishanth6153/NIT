"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteOfflineOrder, listOfflineOrders, saveOfflineOrder, type OfflineOrder } from "@/lib/offline/orders";

type Lang = "en" | "ta";
type Page = "overview" | "orders" | "production" | "inventory" | "reports";
const copy = {
  en: { brand: "Malar Foods", subtitle: "Factory Operations", overview: "Overview", orders: "Orders", production: "Production", inventory: "Inventory", reports: "Reports", today: "Factory Operations", goodMorning: "Welcome to your factory", intro: "Here's the pulse of your factory today.", newOrder: "New Order", todayOrders: "Orders today", awaiting: "Awaiting approval", finishedStock: "Finished stock", openDues: "Open receivables", orderFlow: "Order flow", liveView: "Live view", recent: "Recent activity", productionPlan: "Production floor", variance: "Variance watch", lowStock: "Stock to watch", orderNo: "Order", customer: "Customer", amount: "Amount", status: "Status", time: "Time", dispatched: "Dispatched", processing: "Processing", ready: "Ready", draft: "Create Field Order", chooseCustomer: "Choose customer", retailer: "Retailer A · Tamil Nadu", distributor: "Distributor B · Karnataka", product: "Product", quantity: "Packets", saveOffline: "Save Order", cancel: "Cancel", saved: "Order saved successfully!", queued: "Offline orders waiting to sync", online: "Online", offline: "Offline", sync: "Try Sync", delete: "Remove", noQueue: "No offline orders waiting", role: "Preview role", owner: "Owner", salesman: "Salesman", admin: "Factory Admin", bilingual: "தமிழ் · English", demo: "Demo mode · Sign in to sync orders", demoSignedIn: "Demo mode · Connected to your workspace", material: "Material issue", planned: "Planned", actual: "Actual", goodOutput: "Good packets", wastage: "Pouch wastage", yield: "Yield variance", stockLedger: "Stock ledger", exportCsv: "Download CSV", month: "This month", reportReady: "Auditor reports are generated from posted transactions.", noApi: "Sign in to sync queued orders securely when a connection is available.", welcome: "Good day", detail: "Built around traceable factory work", value: "₹", packets: "packets", kg: "kg", litres: "L", pending: "Pending", approved: "Approved", subtitleRole: "Workspace preview", settings: "Settings", help: "Help & Support", signIn: "Sign In", loginTitle: "Sign in to your workspace", password: "Password", email: "Email address", loginError: "Could not sign in. Check your details and try again.", signOut: "Sign Out", signedInAs: "Signed in as" },
  ta: { brand: "மலர் உணவுப் பொருட்கள்", subtitle: "தொழிற்சாலை செயல்பாடுகள்", overview: "கண்ணோட்டம்", orders: "ஆர்டர்கள்", production: "உற்பத்தி", inventory: "சரக்கு", reports: "அறிக்கைகள்", today: "தொழிற்சாலை செயல்பாடுகள்", goodMorning: "உங்கள் தொழிற்சாலைக்கு வரவேற்கிறோம்", intro: "இன்றைய தொழிற்சாலை நிலவரம்.", newOrder: "புதிய ஆர்டர்", todayOrders: "இன்றைய ஆர்டர்கள்", awaiting: "ஒப்புதலுக்காக காத்திருக்கும்", finishedStock: "முடிக்கப்பட்ட சரக்கு", openDues: "நிலுவைத் தொகை", orderFlow: "ஆர்டர் நிலை", liveView: "நேரடி பார்வை", recent: "சமீபத்திய செயல்பாடு", productionPlan: "உற்பத்தித் தளம்", variance: "மாறுபாடு கவனம்", lowStock: "குறைந்த சரக்கு", orderNo: "ஆர்டர்", customer: "வாடிக்கையாளர்", amount: "தொகை", status: "நிலை", time: "நேரம்", dispatched: "அனுப்பப்பட்டது", processing: "செயலாக்கத்தில்", ready: "தயார்", draft: "புதிய ஆர்டர் உருவாக்கு", chooseCustomer: "வாடிக்கையாளரை தேர்வு செய்க", retailer: "சில்லறை விற்பனையாளர் A · தமிழ்நாடு", distributor: "விநியோகஸ்தர் B · கர்நாடகா", product: "தயாரிப்பு", quantity: "பாக்கெட்டுகள்", saveOffline: "ஆர்டரை சேமி", cancel: "ரத்து செய்", saved: "ஆர்டர் வெற்றிகரமாக சேமிக்கப்பட்டது!", queued: "ஒத்திசைக்க காத்திருக்கும் ஆர்டர்கள்", online: "ஆன்லைன்", offline: "ஆஃப்லைன்", sync: "ஒத்திசை", delete: "நீக்கு", noQueue: "ஒத்திசைக்க காத்திருக்கும் ஆர்டர்கள் இல்லை", role: "முன்னோட்டப் பங்கு", owner: "உரிமையாளர்", salesman: "விற்பனையாளர்", admin: "தொழிற்சாலை நிர்வாகி", bilingual: "தமிழ் · English", demo: "மாதிரி தரவு · ஆர்டர்களை ஒத்திசைக்க உள்நுழைக", demoSignedIn: "மாதிரி தரவு · உங்கள் பணியிடத்துடன் இணைக்கப்பட்டது", material: "பொருள் பயன்பாடு", planned: "திட்டமிட்டது", actual: "உண்மையானது", goodOutput: "நல்ல பாக்கெட்டுகள்", wastage: "பை வீணாக்கம்", yield: "உற்பத்தி மாறுபாடு", stockLedger: "சரக்கு பதிவேடு", exportCsv: "CSV பதிவிறக்கு", month: "இந்த மாதம்", reportReady: "பதிவு செய்யப்பட்ட பரிவர்த்தனைகளிலிருந்து கணக்காய்வு அறிக்கைகள் உருவாகும்.", noApi: "இணைப்பு கிடைக்கும் போது ஆர்டர்களை பாதுகாப்பாக ஒத்திசைக்க உள்நுழைக.", welcome: "வணக்கம்", detail: "தடமறியக்கூடிய தொழிற்சாலைப் பணிக்காக உருவாக்கப்பட்டது", value: "₹", packets: "பாக்கெட்டுகள்", kg: "கிலோ", litres: "லி", pending: "நிலுவை", approved: "ஒப்புதல்", subtitleRole: "பணியிடம் முன்னோட்டம்", settings: "அமைப்புகள்", help: "உதவி", signIn: "உள்நுழை", loginTitle: "உங்கள் பணியிடத்தில் உள்நுழைக", password: "கடவுச்சொல்", email: "மின்னஞ்சல் முகவரி", loginError: "உள்நுழைய முடியவில்லை. விவரங்களை சரிபார்க்கவும்.", signOut: "வெளியேறு", signedInAs: "உள்நுழைந்தவர்" },
} as const;
const nav: { id: Page; icon: string; key: keyof typeof copy.en }[] = [{ id: "overview", icon: "◫", key: "overview" }, { id: "orders", icon: "↗", key: "orders" }, { id: "production", icon: "⌁", key: "production" }, { id: "inventory", icon: "▤", key: "inventory" }, { id: "reports", icon: "▧", key: "reports" }];

function getInitials(name: string): string {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

export default function Dashboard() {
  const [lang, setLang] = useState<Lang>("en");
  const [page, setPage] = useState<Page>("overview");
  const [role, setRole] = useState("owner");
  const [online, setOnline] = useState(true);
  const [orders, setOrders] = useState<OfflineOrder[]>([]);
  const [modal, setModal] = useState(false);
  const [customer, setCustomer] = useState("retailer");
  const [quantity, setQuantity] = useState("150");
  const [toast, setToast] = useState("");
  const [loginVisible, setLoginVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [signedUser, setSignedUser] = useState<{ name: string; roles: string[] } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const t = copy[lang];

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }, []);

  const refresh = useCallback(async () => setOrders(await listOfflineOrders()), []);
  useEffect(() => {
    const savedLanguage = localStorage.getItem("malar-language");
    if (savedLanguage === "ta") setLang("ta");
    setOnline(navigator.onLine);
    fetch("/api/auth/me").then(async (response) => response.ok ? response.json() : null).then((payload) => { if (payload?.user) setSignedUser(payload.user); }).catch(() => undefined);
    refresh().catch(() => undefined);
    const onlineEvent = () => setOnline(true);
    const offlineEvent = () => setOnline(false);
    window.addEventListener("online", onlineEvent);
    window.addEventListener("offline", offlineEvent);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => { window.removeEventListener("online", onlineEvent); window.removeEventListener("offline", offlineEvent); };
  }, [refresh]);
  useEffect(() => { document.documentElement.lang = lang === "ta" ? "ta" : "en"; localStorage.setItem("malar-language", lang); }, [lang]);
  const toggleLanguage = () => setLang((current) => current === "en" ? "ta" : "en");

  const submit = async () => {
    const count = Number(quantity);
    if (!Number.isSafeInteger(count) || count <= 0) { showToast("Enter a positive whole packet quantity."); return; }
    const order: OfflineOrder = { id: crypto.randomUUID(), customerCode: customer === "retailer" ? "RETAILER-A" : "DISTRIBUTOR-B", customer: customer === "retailer" ? "Retailer A · Tamil Nadu" : "Distributor B · Karnataka", items: [{ productSku: "MURUKKU-200G", product: "Murukku 200 g", quantity: count }], createdAt: new Date().toISOString(), state: "queued" };
    await saveOfflineOrder(order); await refresh(); setModal(false); setQuantity("150"); showToast(t.saved);
    if (navigator.onLine) void syncOne(order);
  };
  const syncOne = async (order: OfflineOrder) => {
    try {
      const response = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: order.id, customerCode: order.customerCode, items: order.items.map(({ productSku, quantity }) => ({ productSku, quantity })) }) });
      if (!response.ok) return;
      await deleteOfflineOrder(order.id); await refresh();
    } catch { /* Keep the order queued until a connected API is available. */ }
  };
  const syncAll = async () => { for (const order of orders) await syncOne(order); };
  useEffect(() => {
    if (!online || !signedUser?.roles.includes("SALESMAN")) return;
    void listOfflineOrders().then((queued) => Promise.all(queued.map(syncOne))).catch(() => undefined);
  }, [online, signedUser]);
  const signIn = async () => {
    setLoginError("");
    setLoginLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.loginError);
      setSignedUser(result.user); setLoginVisible(false); setPassword("");
      if (result.user.roles.includes("SALESMAN")) setRole("salesman");
      showToast(`${t.signedInAs} ${result.user.name}`);
    } catch (error) { setLoginError(error instanceof Error ? error.message : t.loginError); } finally { setLoginLoading(false); }
  };
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST" }); setSignedUser(null); setRole("owner"); showToast("Signed out"); };
  const downloadStockCsv = () => {
    const rows = [["Item", "On hand", "Unit"], ["Murukku 200 g", "238", "packets"], ["Flour", "120", "kg"], ["Cooking oil", "19.5", "L"], ["Pouches", "306", "piece"]];
    const blob = new Blob([rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "stock-summary-demo.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const downloadReportCsv = (reportName: string) => {
    const reportData: Record<string, string[][]> = {
      "Sales register": [["Invoice", "Customer", "Date", "Taxable (₹)", "GST (₹)", "Total (₹)"], ["2026/27/0001", "Retailer A", "2026-11-27", "7,500.00", "375.00", "7,875.00"]],
      "GST outward supplies summary": [["Place of Supply", "Invoices", "Taxable (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)", "Total (₹)"], ["Tamil Nadu", "1", "7,500.00", "187.50", "187.50", "0.00", "7,875.00"]],
      "Purchase register": [["Document", "Supplier", "Date", "Item", "Qty", "Rate (₹)"], ["PUR-DEMO-001", "Demo Flour Supplier", "2026-11-25", "Flour", "100 kg", "4.20"]],
      "Production yield and variance": [["Run", "Product", "Planned", "Actual", "Yield %", "Flagged"], ["PR-2026-114", "Murukku 200 g", "200", "188", "-6.00%", "Yes"]],
      "Collections & receivables ageing": [["Invoice", "Customer", "Total (₹)", "Paid (₹)", "Outstanding (₹)", "Age (days)", "Bucket"], ["2026/27/0001", "Retailer A", "7,875.00", "0.00", "7,875.00", "0", "0-30"]],
    };
    const data = reportData[reportName] ?? [["Report"], [reportName + " — data will appear from posted transactions"]];
    const blob = new Blob([data.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${reportName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-demo.csv`; a.click(); URL.revokeObjectURL(url);
    showToast(`Downloaded ${reportName}`);
  };
  const activeTitle = nav.find((item) => item.id === page)?.key ?? "overview";
  const profileName = signedUser?.name ?? "Aruna Kumar";
  const profileInitials = getInitials(profileName);
  const profileRole = signedUser ? signedUser.roles[0]?.toLowerCase().replace(/_/g, " ") ?? t.owner : t.owner;
  const profileRoleDisplay = profileRole.charAt(0).toUpperCase() + profileRole.slice(1);
  const visibleOrders = useMemo(() => [
    { no: "SO-2611-084", name: "Saravana Stores", city: "Trichy", amount: "₹7,875", status: t.dispatched, tone: "green", time: "09:42 AM", initials: "SS" },
    { no: "SO-2611-083", name: "Kovai Wholesale", city: "Coimbatore", amount: "₹12,480", status: t.processing, tone: "amber", time: "09:18 AM", initials: "KW" },
    { no: "SO-2611-082", name: "Lakshmi Mart", city: "Madurai", amount: "₹4,200", status: t.ready, tone: "blue", time: "08:56 AM", initials: "LM" },
  ], [t]);

  return <main className={`app-shell ${lang === "ta" ? "lang-ta" : ""}`}>
    <aside className="sidebar"><div className="brand"><div className="brand-mark">ம</div><div><b>{t.brand}</b><span>{t.subtitle}</span></div></div><div className="side-label">WORKSPACE</div><nav>{nav.map((item) => <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => setPage(item.id)}><i>{item.icon}</i><span>{t[item.key]}</span>{item.id === "orders" && <em>4</em>}</button>)}</nav><div className="side-bottom"><div className="help-link">? <span>{t.help}</span></div><div className="profile"><div className="avatar">{profileInitials}</div><div><b>{profileName}</b><span>{profileRoleDisplay}</span></div><button aria-label={t.settings}>···</button></div></div></aside>
    <section className="main-area"><header className="topbar"><div className="mobile-brand"><div className="brand-mark">ம</div><b>{t.brand}</b></div><div className="breadcrumbs">Operations <span>/</span> <b>{t[activeTitle]}</b></div><div className="top-actions"><span className={`connection ${online ? "is-online" : "is-offline"}`}><i />{online ? t.online : t.offline}</span><button className="language" onClick={toggleLanguage} aria-label={t.bilingual}>அ / EN <small>⌄</small></button><button className="bell" aria-label="Notifications">♧<b /></button><div className="top-avatar">{profileInitials}</div></div></header>
      <div className="content"><div className="page-head"><div><div className="eyebrow">{new Intl.DateTimeFormat(lang === "ta" ? "ta-IN" : "en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }).format(new Date())} <span className="demo-tag">DEMO</span></div><h1>{page === "overview" ? `${t.goodMorning}${signedUser ? `, ${signedUser.name}` : ""}` : t[activeTitle]}</h1><p>{page === "overview" ? t.intro : t.detail}</p></div><div className="head-actions"><label className="role-select"><span>{t.role}</span><select value={role} onChange={(event) => setRole(event.target.value)}><option value="owner">{t.owner}</option><option value="salesman">{t.salesman}</option><option value="admin">{t.admin}</option></select></label><button className="primary-button" onClick={() => setModal(true)}><span>＋</span> {t.newOrder}</button></div></div>
        <div className="demo-banner"><span>✦</span><div><b>{signedUser ? (lang === "ta" ? t.demoSignedIn : t.demoSignedIn) : t.demo}</b><small>{signedUser ? `${t.signedInAs} ${signedUser.name}` : t.noApi}</small></div>{signedUser ? <button className="sign-in-chip" onClick={signOut}>{signedUser.name} · {t.signOut}</button> : <button className="sign-in-chip" onClick={() => setLoginVisible(true)}>{t.signIn} →</button>}</div>
        {page === "overview" && <><div className="stats-grid"><article className="stat-card"><div className="stat-label">{t.todayOrders}<span className="stat-icon">↗</span></div><div className="stat-value">24 <small>+12.5%</small></div><div className="stat-foot">vs. yesterday</div><div className="sparkline"><span style={{ height: "26%" }} /><span style={{ height: "42%" }} /><span style={{ height: "37%" }} /><span style={{ height: "63%" }} /><span style={{ height: "50%" }} /><span style={{ height: "76%" }} /><span style={{ height: "68%" }} /><span style={{ height: "94%" }} /></div></article><article className="stat-card"><div className="stat-label">{t.awaiting}<span className="stat-icon amber-bg">◷</span></div><div className="stat-value">08</div><div className="stat-foot"><span className="dot amber-dot" />3 need attention</div></article><article className="stat-card"><div className="stat-label">{t.finishedStock}<span className="stat-icon mint-bg">▤</span></div><div className="stat-value">1,248 <small className="unit-small">{t.packets}</small></div><div className="progress-track"><span style={{ width: "68%" }} /></div><div className="stat-foot">68% of weekly target</div></article><article className="stat-card"><div className="stat-label">{t.openDues}<span className="stat-icon rose-bg">₹</span></div><div className="stat-value">₹84,250</div><div className="stat-foot"><span className="dot rose-dot" />5 overdue invoices</div></article></div>
          <div className="dashboard-grid"><section className="panel order-panel"><div className="panel-head"><div><h2>{t.orderFlow}</h2><p>{t.liveView}</p></div><button className="text-button" onClick={() => setPage("orders")}>{t.orders} <span>→</span></button></div><div className="chart-legend"><span><i className="legend-one" />Orders</span><span><i className="legend-two" />Dispatched</span><div className="period-select">This week ⌄</div></div><div className="chart-wrap"><div className="y-axis"><span>40</span><span>30</span><span>20</span><span>10</span><span>0</span></div><div className="chart"><div className="grid-lines"><i /><i /><i /><i /><i /></div><svg viewBox="0 0 640 190" preserveAspectRatio="none" aria-label="Orders and dispatches trend"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5d9b79" stopOpacity=".2" /><stop offset="1" stopColor="#5d9b79" stopOpacity="0" /></linearGradient></defs><path d="M0 144 C45 130 55 80 102 93 S164 120 205 91 S262 48 307 70 S361 111 410 73 S472 46 512 62 S585 35 640 22 V190 H0Z" fill="url(#area)" /><path d="M0 144 C45 130 55 80 102 93 S164 120 205 91 S262 48 307 70 S361 111 410 73 S472 46 512 62 S585 35 640 22" fill="none" stroke="#438264" strokeWidth="3" /><path d="M0 170 C48 166 65 143 102 150 S161 165 205 137 S267 126 307 144 S370 151 410 126 S466 115 512 133 S585 99 640 105" fill="none" stroke="#c3a36c" strokeWidth="2.5" strokeDasharray="6 5" /></svg><div className="x-axis"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div></div></section>
            <section className="panel floor-panel"><div className="panel-head"><div><h2>{t.productionPlan}</h2><p>Today · Run #PR-2026-114</p></div><button className="round-more">···</button></div><div className="run-product"><div className="product-thumb">🥨</div><div><b>Murukku 200 g</b><span>Batch 1 · BOM v1</span></div><span className="run-state">IN PROGRESS</span></div><div className="run-progress"><div><span>Batch completion</span><b>72%</b></div><div className="progress-track"><span style={{ width: "72%" }} /></div></div><div className="run-stats"><div><small>{t.planned}</small><b>200 <i>pkts</i></b></div><div><small>{t.actual}</small><b>188 <i>pkts</i></b></div><div><small>{t.yield}</small><b className="negative">−6.0%</b></div></div><div className="alert-line"><span>!</span><div><b>Oil usage variance</b><small>+5% above standard · Review run</small></div><button onClick={() => setPage("production")}>→</button></div></section></div>
          <section className="panel table-panel"><div className="panel-head"><div><h2>{t.recent}</h2><p>Latest updates from your sales network</p></div><button className="text-button" onClick={() => setPage("orders")}>View all <span>→</span></button></div><div className="table-scroll"><table><thead><tr><th>{t.orderNo}</th><th>{t.customer}</th><th>{t.amount}</th><th>{t.status}</th><th>{t.time}</th><th /></tr></thead><tbody>{visibleOrders.map((row) => <tr key={row.no}><td><b className="order-id">{row.no}</b></td><td><div className="customer-cell"><span className="customer-avatar">{row.initials}</span><span><b>{row.name}</b><small>{row.city}</small></span></div></td><td className="amount-cell">{row.amount}</td><td><span className={`status-pill ${row.tone}`}><i />{row.status}</span></td><td className="time-cell">{row.time}</td><td><button className="row-more">···</button></td></tr>)}</tbody></table></div></section>
          <div className="bottom-grid"><section className="panel variance-panel"><div className="panel-head"><div><h2>{t.variance}</h2><p>Production runs outside 3% tolerance</p></div><span className="count-pill">02</span></div><div className="variance-row"><div className="variance-mark">↗</div><div><b>Murukku 200 g · Yield</b><small>188 of 200 packets produced</small></div><strong>−6.0%</strong></div><div className="variance-row"><div className="variance-mark oil">↗</div><div><b>Cooking oil · Consumption</b><small>10.5 L used of 10 L planned</small></div><strong>+5.0%</strong></div></section><section className="panel stock-watch"><div className="panel-head"><div><h2>{t.lowStock}</h2><p>Materials approaching reorder level</p></div><button className="text-button" onClick={() => setPage("inventory")}>Inventory →</button></div><div className="stock-row"><span className="material-icon flour">F</span><div><b>Flour</b><small>Raw material · kg</small></div><strong>120 <small>kg</small></strong><span className="stock-ok">Healthy</span></div><div className="stock-row"><span className="material-icon oil">O</span><div><b>Cooking oil</b><small>Raw material · L</small></div><strong>19.5 <small>L</small></strong><span className="stock-low">Watch</span></div></section></div>
        </>}
        {page !== "overview" && <section className="panel subpage-panel"><div className="panel-head"><div><h2>{t[activeTitle]}</h2><p>{page === "orders" ? "Review active orders and device-saved drafts" : page === "production" ? "Production variance from the benchmark run" : page === "inventory" ? "Current benchmark balances from the stock ledger" : t.reportReady}</p></div>{page === "inventory" && <button className="secondary-button" onClick={downloadStockCsv}>{t.exportCsv} ↓</button>}</div>{page === "orders" && <><div className="queue-title"><div><b>{t.queued}</b><small>{signedUser ? `${t.signedInAs} ${signedUser.name}` : t.noApi}</small></div><button className="secondary-button" onClick={syncAll}>{t.sync} ↻</button></div>{orders.length === 0 ? <div className="empty-state">✓<b>{t.noQueue}</b><span>{signedUser ? `${t.signedInAs} ${signedUser.name}` : t.noApi}</span></div> : <div className="offline-list">{orders.map((order) => <article key={order.id}><span className="queue-icon">↗</span><div><b>{order.customer}</b><small>{order.items.map((i) => `${i.product} · ${i.quantity} ${t.packets}`).join(", ")}</small><small>{new Date(order.createdAt).toLocaleString(lang === "ta" ? "ta-IN" : "en-IN")}</small></div><span className="queue-status">{t.pending}</span><button className="row-more" aria-label={t.delete} onClick={async () => { await deleteOfflineOrder(order.id); await refresh(); }}>×</button></article>)}</div>}</>}{page === "production" && <div className="benchmark-grid"><div><small>{t.planned} {t.material}</small><b>Flour 40 kg · Oil 10 L · Spice 1.2 kg · Pouches 200</b></div><div><small>{t.actual} {t.material}</small><b>Flour 40 kg · Oil 10.5 L · Spice 1.2 kg · Pouches 194</b></div><div><small>{t.goodOutput}</small><b>188 / 200</b></div><div><small>{t.wastage}</small><b>6 pouches</b></div><div><small>{t.yield}</small><b className="negative">−6.0% · Flagged</b></div><div><small>Cost per packet</small><b>₹31.14 · Weighted average + overheads</b></div></div>}{page === "inventory" && <div className="inventory-list">{[["Murukku 200 g", "238", "packets", "Finished goods"], ["Flour", "120", "kg", "Raw material"], ["Cooking oil", "19.5", "L", "Raw material"], ["Salt & spice mix", "3.8", "kg", "Raw material"], ["200 g pouches", "306", "pcs", "Packaging"], ["Cartons", "21", "pcs", "Packaging"]].map((row) => <div key={row[0]}><span className="material-icon flour">{row[0][0]}</span><b>{row[0]}</b><small>{row[3]}</small><strong>{row[1]} <i>{row[2]}</i></strong></div>)}</div>}{page === "reports" && <div className="report-list">{["Sales register", "GST outward supplies summary", "Purchase register", "Stock summary & movement ledger", "Production yield and variance", "Collections & receivables ageing"].map((report) => <button key={report} onClick={() => report === "Stock summary & movement ledger" ? downloadStockCsv() : downloadReportCsv(report)}><span className="report-icon">▤</span><span><b>{report}</b><small>{t.month} · CSV export available</small></span><i>↓</i></button>)}</div>}</section>}
        <footer><span>© 2026 Malar Foods Operations</span><span>Secure workspace <i>·</i> {t.detail}</span></footer></div>
    </section>
    <nav className="mobile-nav">{nav.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><i>{item.icon}</i><span>{t[item.key]}</span></button>)}</nav>
    {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(false); }}><section className="order-modal"><button className="modal-close" onClick={() => setModal(false)} aria-label={t.cancel}>×</button><div className="eyebrow">FIELD SALES</div><h2>{t.draft}</h2><p>Order captured on this device and queued for secure sync.</p><label>{t.chooseCustomer}<select value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="retailer">{t.retailer}</option><option value="distributor">{t.distributor}</option></select></label><div className="product-select"><div className="product-thumb">🥨</div><div><b>Murukku 200 g</b><small>₹50.00 / packet</small></div><span>IN STOCK · 238</span></div><label>{t.quantity}<input type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" /></label><div className="modal-total"><span>Subtotal before GST</span><b>₹{(Number(quantity || 0) * 50).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</b></div><div className="modal-actions"><button className="secondary-button" onClick={() => setModal(false)}>{t.cancel}</button><button className="primary-button" onClick={submit}>{t.saveOffline} →</button></div></section></div>}
    {loginVisible && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setLoginVisible(false); }}><section className="order-modal login-modal"><button className="modal-close" onClick={() => setLoginVisible(false)} aria-label={t.cancel}>×</button><div className="brand-mark">ம</div><h2>{t.loginTitle}</h2><p>{t.bilingual}</p><label>{t.email}<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="owner@demo.local" /></label><label>{t.password}<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void signIn(); }} placeholder="Demo@NIT2026" /></label>{loginError && <div className="login-error" role="alert">{loginError}</div>}<div className="modal-actions"><button className="secondary-button" onClick={() => setLoginVisible(false)}>{t.cancel}</button><button className="primary-button" onClick={() => void signIn()} disabled={loginLoading}>{loginLoading ? "Signing in…" : `${t.signIn} →`}</button></div></section></div>}
    {toast && <div className="toast">{toast}</div>}
  </main>;
}
