import { useState, useRef, useEffect, useCallback } from "react";
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Receipt,
  NotebookPen,
  MessageSquareHeart,
  X,
  ChevronDown,
  List,
  LayoutGrid,
} from "lucide-react";
import { useMenuData } from "../hooks/useMenuData";
import StaffTablePicker from "./StaffTablePicker";
import { SLIDER_IMAGES } from "../constants/sliderImages";
import { T, LANG_OPTS } from "../translations";
import { fmt } from "../utils/formatters";
import {
  sendTelegramOrder,
  sendTelegramBill,
  sendTelegramNote,
  sendTelegramFeedback,
} from "../utils/telegram";

// Sized at 55% so the +/- fit the variable round-button sizes; rendered as
// icons (not text glyphs) so they stay optically centered across fonts.
function PlusIcon() {
  return <Plus width="55%" height="55%" strokeWidth={2.5} aria-hidden="true" />;
}

function MinusIcon() {
  return <Minus width="55%" height="55%" strokeWidth={2.5} aria-hidden="true" />;
}

function isCategoryAvailable(cat) {
  const { available_from, available_until } = cat;
  if (!available_from && !available_until) return true;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  if (available_from && available_until) {
    const from = toMin(available_from);
    const until = toMin(available_until);
    if (from === until) return true; // same start and end = all day
    // A window like 18:00–02:00 runs past midnight.
    return from < until
      ? cur >= from && cur < until
      : cur >= from || cur < until;
  }
  if (available_from) return cur >= toMin(available_from);
  return cur < toMin(available_until);
}

function ItemPhoto({
  src,
  alt,
  className,
  placeholderClassName = "photo-ph",
  eager = false,
}) {
  if (!src) {
    return (
      <div
        className={`${className} ${placeholderClassName}`}
        aria-hidden="true"
      >
        <svg
          className="photo-ph-ico"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M26 10c-2.2 2.4-2.2 4.8 0 7.2M34 8.5c-2.2 2.4-2.2 4.8 0 7.2" />
          <path d="M14 25h32v8c0 8.8-7.2 16-16 16s-16-7.2-16-16v-8z" />
          <path d="M46 28h4.5a5.5 5.5 0 0 1 0 11H49" />
          <path d="M12 55h36" />
        </svg>
      </div>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      decoding="async"
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
    />
  );
}

export default function MenuApp({
  lang,
  onChangeLang,
  tableNum: initialTable,
  staffMode = false, // this device is the café's staff iPad
  staffPrompt = false, // opened via /?staff=1: ask for the PIN right away
  onStaffUnlock,
  onStaffPickTable,
}) {
  const [langOpen, setLangOpen] = useState(false);
  const langWrapRef = useRef(null);
  const [activeCat, setActiveCat] = useState("");
  const [cart, setCart] = useState({});
  const [cartAddons, setCartAddons] = useState({}); // { [itemId]: addonObject }
  const [selectedAddon, setSelectedAddon] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [orderNum] = useState(() => Math.floor(Math.random() * 9000) + 1000);
  const [screen, setScreen] = useState("menu"); // "menu" | "success" | "error"
  const [sending, setSending] = useState(false);
  const tableNum = initialTable;
  const [modal, setModal] = useState(staffPrompt ? "staff" : null); // null | "bill" | "note" | "feedback" | "staff"
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "list"
  const [selectedItem, setSelectedItem] = useState(null); // item detail modal
  const [sliderIdx, setSliderIdx] = useState(0);
  const [sliderOffset, setSliderOffset] = useState(0);
  const [noteText, setNoteText] = useState("");
  const [modalSending, setModalSending] = useState(false);
  const [modalDone, setModalDone] = useState(false);
  const [fbStars, setFbStars] = useState({ staff: 0, service: 0, hygiene: 0 });
  const [fbContact, setFbContact] = useState("");
  const [fbComments, setFbComments] = useState("");

  // Fetch live menu data from Supabase
  const {
    categories,
    itemsByCategory,
    allItems,
    loading: menuLoading,
    error: menuError,
  } = useMenuData();

  const visibleCategories = categories.filter(
    (cat) => isCategoryAvailable(cat) && (itemsByCategory[cat.id]?.length > 0)
  );

  const toastRef = useRef(null);
  const catBarRef = useRef(null);
  const sectionRefs = useRef({});
  const scrollRef = useRef(null);
  const ignoreScrollRef = useRef(false);
  const sliderRef = useRef(null);
  const sliderDrag = useRef({
    active: false,
    startX: 0,
    startIdx: 0,
    offset: 0,
  });

  const t = T[lang];
  const isRTL = lang === "ar" || lang === "ku";

  // Set first category as active when data loads
  useEffect(() => {
    if (visibleCategories.length > 0 && !activeCat) {
      setActiveCat(visibleCategories[0].id);
    }
  }, [visibleCategories, activeCat]);

  // If the active category becomes hidden (e.g. breakfast past noon), switch to the first visible one
  useEffect(() => {
    if (activeCat && !visibleCategories.find((c) => c.id === activeCat)) {
      setActiveCat(visibleCategories[0]?.id ?? null);
    }
  }, [visibleCategories.map((c) => c.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!langOpen) return;
    const onDocClick = (e) => {
      if (!langWrapRef.current?.contains(e.target)) setLangOpen(false);
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [langOpen]);

  const currentLang = LANG_OPTS.find((l) => l.code === lang);

  const totalQty = Object.values(cart).reduce((s, q) => s + q, 0);
  const itemPrice = (item) => item.price + (cartAddons[item.id]?.price || 0);
  const totalIQD = Object.entries(cart).reduce((s, [id, q]) => {
    const item = allItems.find((i) => String(i.id) === id);
    return s + (item ? itemPrice(item) * q : 0);
  }, 0);

  const showToast = (msg) => {
    setToast(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(""), 2000);
  };

  const add = (item, addon) => {
    setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + 1 }));
    if (addon) setCartAddons((c) => ({ ...c, [item.id]: addon }));
    showToast(`${item.name[lang]} ✓`);
  };

  const remove = (item) => {
    setCart((c) => {
      const n = { ...c };
      if ((n[item.id] || 0) <= 1) {
        delete n[item.id];
        setCartAddons((ca) => { const x = { ...ca }; delete x[item.id]; return x; });
      } else {
        n[item.id]--;
      }
      return n;
    });
  };

  const cartItems = allItems.filter((i) => cart[i.id]);

  const placeOrder = async () => {
    setSending(true);
    try {
      await sendTelegramOrder({
        tableNum,
        cartItems,
        cart,
        cartAddons,
        note,
        totalIQD,
        lang,
      });
      setDrawerOpen(false);
      setSending(false);
      setCart({});
      setNote("");
      setScreen("success");
    } catch {
      setSending(false);
      setDrawerOpen(false);
      setScreen("error");
    }
  };

  const reset = () => setScreen("menu");

  // A new table means a new customer: drop whatever the previous one left.
  const clearOrder = () => {
    setCart({});
    setCartAddons({});
    setNote("");
    setDrawerOpen(false);
  };

  const pickStaffTable = (n) => {
    if (n !== tableNum) clearOrder();
    onStaffPickTable?.(n);
    setModal(null);
  };

  // Slider auto-advance (skipped when the user prefers reduced motion)
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const id = setInterval(() => {
      if (!sliderDrag.current.active) {
        setSliderIdx((i) => (i + 1) % SLIDER_IMAGES.length);
      }
    }, 4000);
    return () => clearInterval(id);
  }, []);

  // Scroll to category
  const handleCatClick = (catId) => {
    setActiveCat(catId);
    const el = sectionRefs.current[catId];
    const container = scrollRef.current;
    if (el && container) {
      ignoreScrollRef.current = true;
      const top = el.offsetTop - 170;
      // Old Safari (iPad 2) has no element.scrollTo — jump instead of throwing.
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top, behavior: "smooth" });
      } else {
        container.scrollTop = top;
      }
      setTimeout(() => {
        ignoreScrollRef.current = false;
      }, 800);
    }
    // scrollIntoView options are ignored by old Safari, which would scroll the
    // whole page instead; only centre the category pill where it's supported.
    if ("scrollBehavior" in document.documentElement.style) {
      catBarRef.current?.querySelector(`[data-cat="${catId}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  };

  // Scroll spy
  const handleScroll = useCallback(() => {
    if (ignoreScrollRef.current || query.trim()) return;
    const container = scrollRef.current;
    if (!container) return;
    const scrollTop = container.scrollTop + 200;
    let current = visibleCategories[0]?.id || "";
    for (const cat of visibleCategories) {
      const el = sectionRefs.current[cat.id];
      if (el && el.offsetTop <= scrollTop) current = cat.id;
    }
    setActiveCat((prev) => (prev !== current ? current : prev));
  }, [query, visibleCategories]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Same options on add & remove: old Safari reads the object as
    // useCapture=true, so a bare remove would never detach the listener.
    const opts = { passive: true };
    el.addEventListener("scroll", handleScroll, opts);
    return () => el.removeEventListener("scroll", handleScroll, opts);
  }, [handleScroll]);

  // Drag category bar
  useEffect(() => {
    const el = catBarRef.current;
    if (!el) return;
    let down = false,
      startX = 0,
      sl = 0;
    const onDown = (e) => {
      down = true;
      el.classList.add("drag");
      startX = e.pageX - el.offsetLeft;
      sl = el.scrollLeft;
    };
    const onUp = () => {
      down = false;
      el.classList.remove("drag");
    };
    const onMove = (e) => {
      if (!down) return;
      e.preventDefault();
      el.scrollLeft = sl - (e.pageX - el.offsetLeft - startX);
    };
    el.addEventListener("mousedown", onDown);
    el.addEventListener("mouseleave", onUp);
    el.addEventListener("mouseup", onUp);
    el.addEventListener("mousemove", onMove);
    return () => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("mouseleave", onUp);
      el.removeEventListener("mouseup", onUp);
      el.removeEventListener("mousemove", onMove);
    };
  }, []);

  const filtered = query.trim()
    ? allItems.filter(
        (i) =>
          i.name[lang].toLowerCase().includes(query.toLowerCase()) ||
          i.ingredients[lang].toLowerCase().includes(query.toLowerCase()),
      )
    : null;

  const itemCard = (item, idx = 0, eagerEligible = false) => {
    const qty = cart[item.id] || 0;
    const eager = eagerEligible && idx < 4;
    const openDetail = () => {
      setSelectedItem(item);
      setSelectedAddon(item.addons?.[0] ?? null);
    };
    const cardKeyDown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetail();
      }
    };
    const cardLabel = `${item.name[lang]}, ${fmt(item.price)} IQD`;
    if (viewMode === "list") {
      return (
        <div
          key={item.id}
          className={`l-card${qty > 0 ? " incart" : ""}`}
          role="button"
          tabIndex={0}
          aria-label={cardLabel}
          onClick={openDetail}
          onKeyDown={cardKeyDown}
        >
          <div className="l-body">
            <div className="l-name">{item.name[lang]}</div>
            <div className="l-price">IQD {fmt(item.price)}</div>
            <div className="l-ing">{item.ingredients[lang]}</div>
          </div>
          <div className="l-img-wrap">
            <ItemPhoto
              className="l-img"
              src={item.photo}
              alt={item.name[lang]}
              eager={eager}
            />
            {qty > 0 && <div className="img-badge">{qty}</div>}
          </div>
        </div>
      );
    }
    return (
      <div
        key={item.id}
        className={`g-card${qty > 0 ? " incart" : ""}`}
        role="button"
        tabIndex={0}
        aria-label={cardLabel}
        onClick={openDetail}
        onKeyDown={cardKeyDown}
      >
        <ItemPhoto
          className="g-img"
          src={item.photo}
          alt={item.name[lang]}
          eager={eager}
        />
        {qty > 0 && <div className="img-badge">{qty}</div>}
        <div className="g-body">
          <div className="g-name">{item.name[lang]}</div>
          <div className="g-price">{fmt(item.price)} IQD</div>
          <div className="g-foot">
            <div className="g-tags">
              {item.tags.includes("hot") && (
                <span className="tag t-hot">{t.hot}</span>
              )}
              {item.tags.includes("cold") && (
                <span className="tag t-cold">{t.cold}</span>
              )}
              {item.tags.includes("vegan") && (
                <span className="tag t-vegan">{t.vegan}</span>
              )}
              {item.tags.includes("new") && (
                <span className="tag t-new">{t.new}</span>
              )}
            </div>
            <div className="qty-r" onClick={(e) => e.stopPropagation()}>
              {!tableNum ? (
                ""
              ) : qty === 0 ? (
                <button className="qb solid" onClick={() => add(item)}>
                  <PlusIcon />
                </button>
              ) : (
                <>
                  <button className="qb" onClick={() => remove(item)}>
                    <MinusIcon />
                  </button>
                  <span className="qnum">{qty}</span>
                  <button className="qb" onClick={() => add(item)}>
                    <PlusIcon />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Loading state
  if (menuLoading) {
    return (
      <div className="app">
        <div className="skel-header" />
        <div className="skel-cats">
          {[...Array(4)].map((_, i) => <div key={i} className="skel-cat-pill" />)}
        </div>
        <div className="skel-grid">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="skel-card">
              <div className="skel-img" />
              <div className="skel-body">
                <div className="skel-line skel-line-lg" />
                <div className="skel-line skel-line-sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (menuError) {
    return (
      <div
        className="app"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <div style={{ color: "#e63946", fontSize: 16 }}>
          Failed to load menu. Please refresh.
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Cairo:wght@300;400;500;600;700;800&display=swap');
        @font-face{font-family:'DroidKufi';src:url('/fonts/DroidKufi-Regular.ttf') format('truetype');font-weight:400;font-style:normal;font-display:swap;}
        @font-face{font-family:'DroidKufi';src:url('/fonts/DroidKufi-Bold.ttf') format('truetype');font-weight:700;font-style:normal;font-display:swap;}
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
        :root{
          color-scheme:dark;
          --f:${lang==="ku"?"'DroidKufi'" : lang==="ar"?"'Cairo'":"'Plus Jakarta Sans'"},sans-serif;
          --bg:#112619;--surface:#193224;--surface-2:#21402f;--surface-3:#284b38;
          --line:rgba(255,255,255,.08);--line-strong:#2d5a42;
          --mint:#52b788;--mint-deep:#40916c;--gold:#e3c17e;
          --text:#f1f8f3;--text-dim:#9cc0ac;--text-faint:#83ab94;
          --r-sm:10px;--r:16px;--r-lg:22px;--r-xl:28px;
          --sh-card:0 2px 10px rgba(0,0,0,.22);--sh-pop:0 18px 50px rgba(0,0,0,.55);--glow:0 8px 26px rgba(64,145,108,.42);
          --ease:cubic-bezier(.22,1,.36,1);
        }
        body{background:var(--bg);font-family:var(--f);min-height:100vh;min-height:var(--app-h,100vh);min-height:100dvh;-webkit-font-smoothing:antialiased;}
        /* Declare a native dark theme so force-dark browsers (Samsung Internet)
           detect we already handle dark mode and don't re-tint the page. */
        @media (prefers-color-scheme:dark){
          :root{--bg:#112619;--surface:#193224;--surface-2:#21402f;--surface-3:#284b38;--line:rgba(255,255,255,.08);--line-strong:#2d5a42;--mint:#52b788;--mint-deep:#40916c;--gold:#e3c17e;--text:#f1f8f3;--text-dim:#9cc0ac;--text-faint:#83ab94;}
          body{background:var(--bg);}
        }
        input,textarea,select,button{color-scheme:dark;}
        input,textarea{-webkit-text-fill-color:currentColor;caret-color:var(--mint);}
        input:-webkit-autofill,input:-webkit-autofill:focus,textarea:-webkit-autofill{-webkit-text-fill-color:#fff;-webkit-box-shadow:0 0 0 1000px var(--surface-2) inset;caret-color:#fff;transition:background-color 9999s ease-in-out 0s;}
        :focus-visible{outline:2px solid var(--mint);outline-offset:2px;border-radius:4px;}
        @media (prefers-reduced-motion:reduce){
          *,*::before,*::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;transition-duration:.001ms !important;scroll-behavior:auto !important;}
        }
        .app{width:100%;max-width:430px;min-height:100vh;min-height:var(--app-h,100vh);min-height:100dvh;height:100vh;height:var(--app-h,100vh);height:100dvh;background:linear-gradient(180deg,#1b3a2d 0%,#16301f 55%,#112619 100%);color:var(--text);direction:${isRTL ? "rtl" : "ltr"};display:flex;flex-direction:column;position:relative;overflow:hidden;margin:0 auto;}
        .hdr{background:linear-gradient(180deg,rgba(20,39,28,.94),rgba(20,39,28,.74));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);padding:14px 16px 0;flex-shrink:0;border-bottom:1px solid var(--line);z-index:10;}
        .hdr-top{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;margin-bottom:13px;}
        .hdr-title{font-size:19px;font-weight:800;letter-spacing:.01em;color:#fff;text-align:center;justify-self:center;white-space:nowrap;}
        .hdr-right{display:flex;align-items:center;gap:6px;justify-self:end;}
        .lang-wrap{position:relative;z-index:300;justify-self:start;}
        .lang-btn{display:flex;align-items:center;justify-content:center;gap:4px;min-width:38px;height:36px;padding:0 10px;background:var(--surface-2);border:1px solid var(--line);border-radius:var(--r-sm);cursor:pointer;font-family:var(--f);color:var(--mint);transition:background .2s,border-color .2s,color .2s;}
        .lang-btn:hover,.lang-btn.open{background:var(--surface-3);border-color:var(--mint);color:#fff;}
        .lang-btn-badge{font-size:11px;font-weight:800;line-height:1;letter-spacing:.06em;color:inherit;}
        .chev{transition:transform .25s var(--ease),color .2s;color:var(--text-faint);flex-shrink:0;}
        .lang-btn:hover .chev,.lang-btn.open .chev{color:inherit;}
        .chev.open{transform:rotate(180deg);}
        .lang-drop{position:absolute;top:calc(100% + 8px);${isRTL ? "right" : "left"}:0;background:rgba(22,42,31,.97);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid var(--line);border-radius:var(--r);padding:6px;z-index:301;min-width:176px;box-shadow:var(--sh-pop);color:#fff;}
        .lang-opt{display:flex;align-items:center;gap:10px;padding:11px 12px;font-size:14px;font-weight:500;cursor:pointer;color:var(--text);border-radius:11px;transition:background .15s;}
        .lang-opt:hover{background:rgba(82,183,136,.12);color:#fff;}
        .lang-opt.sel{background:rgba(82,183,136,.18);color:#fff;}
        .lang-opt-badge{font-size:11px;font-weight:800;line-height:1;letter-spacing:.05em;color:var(--mint);background:rgba(82,183,136,.14);padding:5px 7px;border-radius:7px;min-width:30px;text-align:center;flex-shrink:0;}
        .lang-opt.sel .lang-opt-badge{color:#fff;background:rgba(82,183,136,.4);}
        .lang-opt-text{flex:1;font-weight:600;color:inherit;}
        .lang-opt-check{color:var(--mint);font-size:14px;font-weight:800;opacity:0;}
        .lang-opt.sel .lang-opt-check{opacity:1;}
        .photo-ph{display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 38%,#2a4a37,#193224);color:#5f9c78;}
        .photo-ph-ico{width:42%;max-width:58px;height:auto;opacity:.85;}
        .g-img.photo-ph{height:140px;font-size:34px;}
        .l-img.photo-ph{min-height:100px;font-size:28px;}
        .d-img.photo-ph{width:46px;height:46px;font-size:18px;border-radius:12px;}
        .det-img.photo-ph{font-size:56px;}
        .icon-btn{background:none;border:none;color:var(--text-dim);cursor:pointer;padding:5px;display:flex;align-items:center;justify-content:center;position:relative;transition:color .2s;}
        .icon-btn:hover{color:#fff;}
        .icon-btn.active{color:var(--mint);}
        .search-row{display:flex;align-items:center;gap:9px;background:rgba(25,50,36,.8);border:1px solid var(--line);border-radius:14px;padding:11px 14px;margin-bottom:14px;color:var(--text-faint);transition:border-color .2s;}
        .search-row:focus-within{border-color:var(--mint);color:var(--mint);}
        .search-row input{flex:1;background:none;border:none;outline:none;color:#fff;font-size:14px;font-family:var(--f);}
        .search-row input::placeholder{color:var(--text-faint);}
        .clr-btn{background:none;border:none;color:var(--text-faint);cursor:pointer;font-size:13px;padding:0;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
        .cats{display:flex;gap:4px;padding:6px 12px 2px;overflow-x:auto;scrollbar-width:none;cursor:grab;user-select:none;-webkit-overflow-scrolling:touch;}
        .cats::-webkit-scrollbar{display:none;}
        .cats.drag{cursor:grabbing;}
        .cat-item{display:flex;flex-direction:column;align-items:center;gap:7px;min-width:72px;padding:4px 4px 12px;cursor:pointer;flex-shrink:0;transition:transform .2s var(--ease);background:none;border:none;font-family:inherit;}
        .cat-item.active{transform:translateY(-2px);}
        .cat-icon{width:56px;height:56px;background:var(--surface-2);border-radius:18px;display:flex;align-items:center;justify-content:center;border:1px solid var(--line);transition:border-color .22s,box-shadow .22s;flex-shrink:0;overflow:hidden;}
        .cat-icon img{width:100%;height:100%;object-fit:cover;}
        .cat-icon-fallback{font-size:24px;line-height:1;}
        .cat-item.active .cat-icon{border-color:var(--mint);box-shadow:0 0 0 1.5px var(--mint),0 6px 18px rgba(82,183,136,.3);}
        .cat-lbl{font-size:10.5px;font-weight:600;color:var(--text-faint);text-align:center;line-height:1.3;transition:color .2s;white-space:nowrap;}
        .cat-item.active .cat-lbl{color:var(--mint);}
        .scroll-body{flex:1;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;}
        .scroll-body::-webkit-scrollbar{width:3px;}
        .scroll-body::-webkit-scrollbar-thumb{background:var(--line-strong);border-radius:2px;}
        .menu-body{padding:16px 12px 140px;padding:16px 12px calc(140px + env(safe-area-inset-bottom));}
        .sec-head{display:flex;align-items:center;gap:10px;padding:6px 2px 12px;font-size:16px;font-weight:800;color:#fff;border-bottom:1px solid var(--line);margin-bottom:14px;margin-top:18px;letter-spacing:.01em;}
        .sec-head:first-child{margin-top:0;}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:22px;}
        .g-card{background:linear-gradient(180deg,var(--surface),#152e1e);border-radius:var(--r);overflow:hidden;border:1px solid var(--line);transition:transform .2s var(--ease),border-color .2s,box-shadow .2s;position:relative;box-shadow:var(--sh-card);}
        .g-card:hover{transform:translateY(-3px);box-shadow:0 10px 26px rgba(0,0,0,.35);}
        .g-card:active{transform:translateY(-1px) scale(.99);}
        .g-card.incart{border-color:var(--mint);box-shadow:0 0 0 1px var(--mint),0 8px 22px rgba(82,183,136,.2);}
        .g-img{width:100%;height:140px;object-fit:cover;display:block;}
        .g-body{padding:11px 11px 12px;}
        .g-name{font-size:13.5px;font-weight:700;color:#fff;line-height:1.3;margin-bottom:5px;min-height:2.6em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
        .g-price{font-size:14px;font-weight:800;color:var(--gold);margin-bottom:9px;letter-spacing:.01em;}
        .g-foot{display:flex;justify-content:space-between;align-items:center;gap:4px;}
        .g-tags{display:flex;gap:4px;flex-wrap:wrap;flex:1;}
        .tag{font-size:9px;font-weight:800;padding:3px 6px;border-radius:7px;text-transform:uppercase;letter-spacing:.05em;white-space:nowrap;}
        .t-hot{background:rgba(244,132,95,.16);color:#f4a07f;}
        .t-cold{background:rgba(116,192,252,.16);color:#9bd0ff;}
        .t-vegan{background:rgba(105,219,124,.16);color:#86e69a;}
        .t-new{background:rgba(204,93,232,.16);color:#dd8cf0;}
        .qty-r{display:flex;align-items:center;gap:5px;}
        .qb{width:28px;height:28px;border-radius:50%;border:1.5px solid var(--mint);background:transparent;color:var(--mint);font-size:16px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .15s var(--ease);line-height:1;font-family:var(--f);}
        .qb svg{width:58%;height:58%;}
        .qb:hover,.qb.solid{background:var(--mint);color:#11261a;border-color:var(--mint);}
        .qb.solid{box-shadow:0 3px 10px rgba(82,183,136,.4);}
        .qnum{font-size:13px;font-weight:800;min-width:16px;text-align:center;color:#fff;}
        .no-order-badge{width:26px;height:26px;border-radius:50%;background:#243f30;border:1.5px solid #2d5a42;display:flex;align-items:center;justify-content:center;font-size:12px;opacity:0.6;}
        .img-badge{position:absolute;top:9px;${isRTL ? "left" : "right"}:9px;background:var(--mint-deep);color:#fff;font-size:11px;font-weight:800;width:23px;height:23px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.4);}
        .search-results{padding:14px 12px 140px;padding:14px 12px calc(140px + env(safe-area-inset-bottom));}
        .sec-lbl{font-size:13px;font-weight:600;color:var(--text-dim);margin-bottom:14px;padding:0 2px;}
        .btm-bar{position:absolute;bottom:0;left:0;right:0;padding:12px 12px 24px;padding:12px 12px calc(24px + env(safe-area-inset-bottom));background:linear-gradient(to top,#112619 58%,rgba(17,38,25,.82) 82%,transparent);pointer-events:none;z-index:20;}
        .vob{width:100%;background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;border-radius:16px;padding:15px 18px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;display:flex;justify-content:space-between;align-items:center;pointer-events:all;box-shadow:var(--glow);transition:transform .18s var(--ease),box-shadow .2s;}
        .vob:hover{transform:translateY(-2px);box-shadow:0 12px 32px rgba(64,145,108,.55);}
        .vob:active{transform:translateY(0);}
        .vob-l{display:flex;align-items:center;gap:11px;}
        .vob-n{background:rgba(255,255,255,.22);width:26px;height:26px;border-radius:9px;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;}
        .overlay{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.62);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);z-index:30;opacity:0;pointer-events:none;transition:opacity .3s;}
        .overlay.open{opacity:1;pointer-events:all;}
        .drawer{position:absolute;bottom:0;left:0;right:0;background:linear-gradient(180deg,#1d3a2b,#152e1e);border-top-left-radius:var(--r-xl);border-top-right-radius:var(--r-xl);z-index:40;max-height:88%;display:flex;flex-direction:column;transition:transform .4s var(--ease);transform:translateY(100%);direction:${isRTL ? "rtl" : "ltr"};box-shadow:var(--sh-pop);border-top:1px solid var(--line);}
        .drawer.open{transform:translateY(0);}
        .d-handle{width:38px;height:4px;background:var(--line-strong);border-radius:2px;margin:11px auto 0;flex-shrink:0;}
        .d-head{padding:14px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;flex-shrink:0;}
        .d-title{font-size:18px;font-weight:800;}
        .d-close{width:30px;height:30px;background:var(--surface-2);border:1px solid var(--line);border-radius:50%;color:var(--text-dim);cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center;transition:all .15s;}
        .d-close:hover{color:#fff;border-color:var(--mint);}
        .d-list{flex:1;overflow-y:auto;padding:12px 18px;}
        .d-list::-webkit-scrollbar{width:3px;}
        .d-list::-webkit-scrollbar-thumb{background:var(--line-strong);border-radius:2px;}
        .d-item{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);gap:10px;}
        .d-item:last-child{border-bottom:none;}
        .d-l{display:flex;align-items:center;gap:11px;flex:1;min-width:0;}
        .d-img{width:46px;height:46px;border-radius:12px;object-fit:cover;flex-shrink:0;}
        .d-name{font-size:13px;font-weight:600;}
        .d-unit{font-size:11px;color:var(--text-faint);margin-top:2px;}
        .d-r{display:flex;align-items:center;gap:8px;}
        .d-tot{font-size:13px;font-weight:800;color:var(--gold);min-width:65px;text-align:${isRTL ? "left" : "right"};}
        .note-sec{padding:0 18px 10px;flex-shrink:0;}
        .note-lbl{font-size:11px;color:var(--text-dim);margin-bottom:6px;}
        .note-ta{width:100%;background:var(--surface-2);border:1px solid var(--line);border-radius:12px;color:#fff;font-family:var(--f);font-size:13px;padding:10px 12px;outline:none;resize:none;transition:border-color .2s;}
        .note-ta:focus{border-color:var(--mint);}
        .note-ta::placeholder{color:var(--text-faint);}
        .d-foot{padding:14px 18px 24px;padding:14px 18px calc(24px + env(safe-area-inset-bottom));border-top:1px solid var(--line);flex-shrink:0;}
        .s-row{display:flex;justify-content:space-between;font-size:13px;color:var(--text-dim);margin-bottom:5px;}
        .t-row{display:flex;justify-content:space-between;font-size:16px;font-weight:800;margin:8px 0 14px;padding-top:12px;border-top:1px solid var(--line);}
        .t-row span:last-child{color:var(--gold);}
        .place-btn{width:100%;background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;border-radius:14px;padding:15px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;transition:transform .15s var(--ease),box-shadow .2s,opacity .2s;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:var(--glow);}
        .place-btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 12px 30px rgba(64,145,108,.5);}
        .place-btn:disabled{opacity:.55;cursor:not-allowed;box-shadow:none;}
        .empty-c{text-align:center;padding:48px 20px;color:var(--text-faint);}
        .empty-c .e-ico{font-size:52px;margin-bottom:14px;}
        .empty-c p{font-size:14px;line-height:1.7;white-space:pre-line;}
        .toast{position:absolute;bottom:114px;left:50%;transform:translateX(-50%) translateY(8px);background:rgba(25,50,36,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--mint);color:var(--mint);padding:9px 20px;border-radius:30px;font-size:13px;font-weight:700;z-index:50;opacity:0;transition:all .25s var(--ease);pointer-events:none;white-space:nowrap;box-shadow:var(--sh-card);}
        .toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
        .fullscreen{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(180deg,#1b3a2d,#112619);z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 32px;transform:translateY(100%);transition:transform .4s var(--ease);direction:${isRTL ? "rtl" : "ltr"};}
        .fullscreen.show{transform:translateY(0);}
        .s-icon{font-size:70px;margin-bottom:18px;}
        .s-title{font-size:27px;font-weight:800;color:var(--mint);margin-bottom:10px;}
        .s-msg{font-size:14px;color:var(--text-dim);line-height:1.7;margin-bottom:24px;white-space:pre-line;}
        .s-num{font-size:17px;font-weight:800;color:var(--gold);padding:13px 26px;border:1px solid var(--line);border-radius:14px;background:var(--surface);margin-bottom:32px;letter-spacing:.04em;}
        .s-back{background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;padding:14px 30px;border-radius:14px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;transition:transform .15s,box-shadow .2s;box-shadow:var(--glow);}
        .s-back:hover{transform:translateY(-1px);}
        .err-icon{font-size:62px;margin-bottom:18px;}
        .err-title{font-size:23px;font-weight:800;color:#e63946;margin-bottom:10px;}
        .err-msg{font-size:14px;color:var(--text-dim);line-height:1.7;margin-bottom:28px;}
        .err-btn{background:#e63946;color:#fff;border:none;padding:14px 30px;border-radius:14px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;transition:opacity .2s;}
        .err-btn:hover{opacity:.9;}
        @keyframes spin{to{transform:rotate(360deg)}}

        .spinner{width:18px;height:18px;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite;}

        /* SLIDER */
        .slider-wrap{position:relative;width:100%;height:200px;overflow:hidden;border-radius:var(--r-lg);margin-bottom:22px;user-select:none;-webkit-user-select:none;direction:ltr;box-shadow:var(--sh-card);}
        .slider-wrap::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(to top,rgba(17,38,25,.5),transparent 45%);pointer-events:none;z-index:1;}
        .slider-track{display:flex;height:100%;}
        .slide-item{height:100%;flex-shrink:0;}
        .slide-img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;-webkit-user-drag:none;user-drag:none;}
        .slider-dots{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:2;}
        .dot{width:7px;height:7px;border-radius:4px;background:rgba(255,255,255,.5);cursor:pointer;transition:width .25s var(--ease),background .2s;border:none;padding:0;-webkit-appearance:none;appearance:none;}
        .dot.active{background:#fff;width:20px;}

        /* SECTION HEAD with toggle */
        .list-toggle{background:var(--surface-2);border:1px solid var(--line);border-radius:9px;color:var(--text-dim);cursor:pointer;width:32px;height:32px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .15s var(--ease);padding:0;}
        .list-toggle:hover{border-color:var(--mint);color:var(--mint);background:var(--surface-3);}

        /* LIST VIEW CARDS */
        .list-view{display:flex;flex-direction:column;gap:11px;margin-bottom:22px;}
        .l-card{background:linear-gradient(135deg,var(--surface),#152e1e);border-radius:var(--r);border:1px solid var(--line);display:flex;justify-content:space-between;align-items:stretch;overflow:hidden;cursor:pointer;transition:transform .18s var(--ease),border-color .2s,box-shadow .2s;box-shadow:var(--sh-card);}
        .l-card:hover{border-color:var(--surface-3);transform:translateY(-2px);}
        .l-card.incart{border-color:var(--mint);box-shadow:0 0 0 1px var(--mint);}
        .l-body{padding:15px 15px;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:5px;}
        .l-name{font-size:15px;font-weight:700;color:#fff;line-height:1.3;}
        .l-price{font-size:13.5px;font-weight:800;color:var(--gold);}
        .l-ing{font-size:12px;color:var(--text-dim);line-height:1.5;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
        .l-img-wrap{position:relative;width:118px;flex-shrink:0;}
        .l-img{width:100%;height:100%;object-fit:cover;display:block;}

        /* ITEM DETAIL MODAL */
        @keyframes det-up{from{transform:translateY(100%);opacity:0;}to{transform:translateY(0);opacity:1;}}
        .det-overlay{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.78);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:70;display:flex;align-items:flex-end;}
        .det-sheet{position:relative;background:linear-gradient(180deg,#1d3a2b,#14271c);border-top-left-radius:var(--r-xl);border-top-right-radius:var(--r-xl);width:100%;max-height:88%;display:flex;flex-direction:column;overflow:hidden;animation:det-up .3s var(--ease);box-shadow:var(--sh-pop);}
        .det-handle{position:absolute;top:12px;left:50%;transform:translateX(-50%);width:40px;height:4px;background:rgba(255,255,255,.55);border-radius:2px;z-index:3;backdrop-filter:blur(4px);}
        .det-img-wrap{position:relative;width:100%;flex-shrink:0;overflow:hidden;}
        .det-img{position:relative;z-index:1;width:100%;height:auto;max-height:56vh;object-fit:cover;display:block;}
        .det-img.photo-ph{height:240px;font-size:64px;display:flex;align-items:center;justify-content:center;}
        .det-img-wrap::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(to top,#14271c,transparent 38%);pointer-events:none;z-index:2;}
        .det-close{position:absolute;top:12px;right:12px;width:36px;height:36px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);border-radius:50%;color:#fff;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:20;}
        .det-tags{position:absolute;bottom:12px;left:12px;display:flex;gap:4px;z-index:3;}
        .det-body{overflow-y:auto;flex:1;min-height:0;}
        .det-content{padding:18px 20px;}
        .det-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:6px;}
        .det-name{font-size:23px;font-weight:800;color:#fff;line-height:1.25;flex:1;}
        .det-price{font-size:15px;font-weight:800;color:#11261a;white-space:nowrap;background:var(--gold);border-radius:20px;padding:6px 13px;flex-shrink:0;margin-top:3px;box-shadow:0 4px 14px rgba(227,193,126,.25);}
        .det-divider{height:1px;background:var(--line);margin:16px 0;}
        .det-ing-label{font-size:11px;font-weight:800;color:var(--mint);text-transform:uppercase;letter-spacing:.1em;margin-bottom:7px;}
        .det-ing{font-size:14px;color:var(--text-dim);line-height:1.8;font-weight:300;}
        .det-addons{margin-top:18px;margin-bottom:4px;}
        .addon-opt{display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:12px;border:1.5px solid var(--line);background:var(--surface);margin-bottom:8px;cursor:pointer;transition:border-color .15s,background .15s;}
        .addon-opt input[type=radio]{accent-color:#52b788;width:16px;height:16px;flex-shrink:0;}
        .addon-opt.selected{border-color:var(--mint);background:rgba(82,183,136,.1);}
        .addon-name{flex:1;font-size:14px;color:var(--text);font-weight:500;}
        .addon-price{font-size:13px;color:var(--gold);font-weight:800;white-space:nowrap;}
        .d-addon-lbl{font-size:12px;color:var(--text-dim);font-weight:400;}
        .det-actions{flex-shrink:0;padding:12px 20px 14px;padding:12px 20px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(20,39,28,0),#14271c 22%);border-top:1px solid var(--line);}
        .det-add{width:100%;background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;border-radius:14px;padding:16px;font-family:var(--f);font-size:16px;font-weight:700;cursor:pointer;transition:transform .15s var(--ease),box-shadow .2s;box-shadow:var(--glow);}
        .det-add:hover{transform:translateY(-1px);box-shadow:0 12px 30px rgba(64,145,108,.5);}
        .det-qty-row{display:flex;align-items:center;gap:12px;background:var(--bg);border-radius:14px;padding:12px 16px;border:1px solid var(--line);}
        .act-btn{background:var(--surface-2);border:1px solid var(--line);border-radius:11px;color:var(--text-dim);cursor:pointer;width:36px;height:36px;display:flex;align-items:center;justify-content:center;transition:all .18s var(--ease);padding:0;flex-shrink:0;}
        .act-btn:hover{border-color:var(--mint);color:var(--mint);background:var(--surface-3);transform:translateY(-1px);}
        .svc-bar{display:flex;gap:8px;margin:0 16px 12px;}
        .svc-btn{flex:1;display:flex;align-items:center;justify-content:center;height:44px;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;color:#e7efe9;cursor:pointer;padding:0;transition:all .15s var(--ease);}
        .svc-btn:hover{background:var(--surface-3);border-color:var(--mint);color:#fff;}
        .svc-btn:active{transform:scale(.97);}
        .m-overlay{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.7);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:80;display:flex;align-items:flex-end;justify-content:center;}
        .m-sheet{background:linear-gradient(180deg,#1d3a2b,#14271c);border-top-left-radius:var(--r-xl);border-top-right-radius:var(--r-xl);width:100%;padding:0 20px 32px;padding:0 20px calc(32px + env(safe-area-inset-bottom));max-height:80vh;display:flex;flex-direction:column;border-top:1px solid var(--line);box-shadow:var(--sh-pop);}
        .m-handle{width:38px;height:4px;background:var(--line-strong);border-radius:2px;margin:12px auto 18px;flex-shrink:0;}
        .m-title{font-size:18px;font-weight:800;color:#fff;margin-bottom:18px;flex-shrink:0;}
        .note-sugs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;}
        .note-sug{background:var(--surface-2);border:1px solid var(--line);border-radius:20px;color:var(--text-dim);font-family:var(--f);font-size:13px;font-weight:600;padding:8px 13px;cursor:pointer;transition:all .15s var(--ease);white-space:nowrap;}
        .note-sug:hover{border-color:var(--mint);color:var(--mint);background:var(--surface-3);}
        .note-sug:active{transform:scale(.96);}
        .m-textarea{width:100%;background:var(--surface-2);border:1px solid var(--line);border-radius:12px;color:#fff;font-family:var(--f);font-size:14px;padding:12px 14px;outline:none;resize:none;transition:border-color .2s;margin-bottom:14px;}
        .m-textarea:focus{border-color:var(--mint);}
        .m-textarea::placeholder{color:var(--text-faint);}
        .m-input{width:100%;background:var(--surface-2);border:1px solid var(--line);border-radius:12px;color:#fff;font-family:var(--f);font-size:14px;padding:12px 14px;outline:none;transition:border-color .2s;margin-bottom:14px;}
        .m-input:focus{border-color:var(--mint);}
        .m-input::placeholder{color:var(--text-faint);}
        .m-send-btn{width:100%;background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;border-radius:14px;padding:14px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:transform .15s var(--ease),box-shadow .2s,opacity .2s;flex-shrink:0;box-shadow:var(--glow);}
        .m-send-btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 12px 30px rgba(64,145,108,.5);}
        .m-send-btn:disabled{opacity:.45;cursor:not-allowed;box-shadow:none;}
        .m-btn-yes{flex:1;background:linear-gradient(135deg,#40916c,#52b788);color:#fff;border:none;border-radius:14px;padding:14px;font-family:var(--f);font-size:15px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:transform .15s,box-shadow .2s;box-shadow:var(--glow);}
        .m-btn-yes:hover{transform:translateY(-1px);}
        .m-btn-no{flex:1;background:var(--surface-2);color:var(--text-dim);border:1px solid var(--line);border-radius:14px;padding:14px;font-family:var(--f);font-size:15px;font-weight:600;cursor:pointer;transition:all .15s;}
        .m-btn-no:hover{border-color:var(--mint);color:#fff;}
        .m-done{display:flex;flex-direction:column;align-items:center;padding:12px 0 4px;text-align:center;}
        .m-done-icon{font-size:52px;margin-bottom:14px;display:flex;align-items:center;justify-content:center;line-height:1;}
        .m-done-text{font-size:16px;font-weight:600;color:var(--mint);line-height:1.5;}
        .m-scroll{flex:0 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;margin-bottom:14px;}
        .m-scroll::-webkit-scrollbar{width:3px;}
        .m-scroll::-webkit-scrollbar-thumb{background:var(--line-strong);border-radius:2px;}
        .fb-row{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);}
        .fb-row:last-of-type{border-bottom:none;}
        .fb-label{font-size:15px;font-weight:600;color:#fff;}
        .fb-stars{display:flex;gap:6px;}
        .star-btn{background:none;border:none;font-size:26px;color:var(--line-strong);cursor:pointer;padding:2px;line-height:1;transition:color .1s,transform .1s;outline:none;-webkit-tap-highlight-color:transparent;user-select:none;}
        .star-btn span{display:block;line-height:1;pointer-events:none;}
        .star-btn.lit{color:var(--gold);}
        @media (hover:hover){.star-btn:hover{transform:scale(1.15);}}
        .star-btn:active{transform:scale(1.15);}
        .star-btn:focus{outline:none;}
        .fb-field-label{font-size:12px;font-weight:700;color:var(--mint);margin-bottom:6px;margin-top:14px;}
        .m-btn-row{display:flex;gap:10px;margin-top:8px;}

        /* STAFF IPAD (table picker). Margins instead of gap so iOS 9/12 lay it out. */
        .staff-bar{display:flex;justify-content:center;margin:-4px 0 10px;}
        .staff-btn{background:var(--surface-2);border:1px solid var(--line-strong);color:#fff;border-radius:999px;padding:7px 16px;font-family:var(--f);font-size:13px;font-weight:700;cursor:pointer;}
        .staff-btn.none{border-color:var(--gold);color:var(--gold);}
        .staff-err{color:#ff8a8a;font-size:13px;font-weight:600;margin:-6px 0 12px;}
        .staff-tables{display:flex;flex-wrap:wrap;margin:0 -4px 8px;overflow-y:auto;-webkit-overflow-scrolling:touch;min-height:0;flex:0 1 auto;}
        .staff-tbl{width:calc(20% - 8px);margin:4px;height:52px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line);color:#fff;font-family:var(--f);font-size:17px;font-weight:800;cursor:pointer;}
        .staff-tbl.sel{background:linear-gradient(135deg,#40916c,#52b788);border-color:transparent;}

        /* OLD BROWSERS (e.g. café iPad 2 on iOS 9 / Safari 9): no flexbox gap and
           no CSS grid. Every current browser supports both, so they skip these. */
        @supports not (gap:1px){
          .lang-btn>*+*,.cats>*+*,.g-foot>*+*,.det-tags>*+*{-webkit-margin-start:4px;}
          .qty-r>*+*{-webkit-margin-start:5px;}
          .hdr-right>*+*,.slider-dots>*+*,.fb-stars>*+*{-webkit-margin-start:6px;}
          .d-r>*+*,.place-btn>*+*,.svc-bar>*+*,.m-send-btn>*+*,.m-btn-yes>*+*{-webkit-margin-start:8px;}
          .search-row>*+*{-webkit-margin-start:9px;}
          .lang-opt>*+*,.d-item>*+*,.addon-opt>*+*,.sec-head>*+*,.m-btn-row>*+*{-webkit-margin-start:10px;}
          .vob-l>*+*,.d-l>*+*{-webkit-margin-start:11px;}
          .det-row>*+*,.det-qty-row>*+*{-webkit-margin-start:12px;}
          .l-body>*+*{margin-top:5px;}
          .cat-item>*+*{margin-top:7px;}
          .list-view>*+*{margin-top:11px;}
          .g-tags>*{-webkit-margin-end:4px;margin-bottom:4px;}
          .note-sugs>*{-webkit-margin-end:8px;margin-bottom:8px;}
        }
        @supports not (display:grid){
          .grid{display:flex;flex-wrap:wrap;justify-content:space-between;}
          .grid>*{width:calc(50% - 6px);margin-bottom:12px;}
          .hdr-top{display:flex;align-items:center;}
          .hdr-top>.lang-wrap,.hdr-top>.hdr-right{flex:1 1 0%;min-width:0;}
          .hdr-top>.hdr-right{justify-content:flex-end;}
          .hdr-title{margin:0 8px;}
        }
        /* skeleton CSS lives in index.html so it works before React mounts */
      `}</style>

      <div className="app">
        {/* HEADER */}
        <header className="hdr">
          <div className="hdr-top">
            <div className="lang-wrap" ref={langWrapRef}>
              <button
                type="button"
                className={`lang-btn${langOpen ? " open" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLangOpen((v) => !v);
                }}
                aria-expanded={langOpen}
                aria-haspopup="listbox"
                aria-label={`Language: ${currentLang?.label}`}
                title={currentLang?.label}
              >
                <span className="lang-btn-badge">{currentLang?.badge}</span>
                <ChevronDown
                  className={`chev${langOpen ? " open" : ""}`}
                  size={13}
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              </button>
              {langOpen && (
                <div className="lang-drop" role="listbox">
                  {LANG_OPTS.map((lo) => (
                    <div
                      key={lo.code}
                      role="option"
                      aria-selected={lang === lo.code}
                      className={`lang-opt${lang === lo.code ? " sel" : ""}`}
                      onClick={() => {
                        onChangeLang?.(lo.code);
                        setLangOpen(false);
                      }}
                    >
                      <span className="lang-opt-badge">{lo.badge}</span>
                      <span className="lang-opt-text">{lo.label}</span>
                      <span className="lang-opt-check">✓</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <h1 className="hdr-title">{t.appName}</h1>

            <div className="hdr-right">
              <button
                type="button"
                className={`icon-btn${searchOpen ? " active" : ""}`}
                onClick={() => {
                  setSearchOpen((v) => {
                    if (v) setQuery("");
                    return !v;
                  });
                }}
                aria-label={t.search}
                aria-expanded={searchOpen}
              >
                <Search size={20} strokeWidth={2} aria-hidden="true" />
              </button>
              {tableNum && (
                <>
                  <button
                    className="icon-btn"
                    onClick={() => setDrawerOpen(true)}
                    aria-label={`${t.yourOrder}${totalQty > 0 ? ` (${totalQty})` : ""}`}
                  >
                    <ShoppingBag size={22} strokeWidth={1.8} aria-hidden="true" />
                    {totalQty > 0 && (
                      <span
                        style={{
                          position: "absolute",
                          top: -4,
                          right: -5,
                          background: "#e63946",
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: 800,
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {totalQty}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          {staffMode && (
            <div className="staff-bar">
              <button
                type="button"
                className={`staff-btn${tableNum ? "" : " none"}`}
                onClick={() => setModal("staff")}
              >
                {tableNum ? `${t.tableLabel} ${tableNum}` : t.chooseTable}
              </button>
            </div>
          )}

          {tableNum && (
            <div className="svc-bar">
              <button
                type="button"
                className="svc-btn"
                title={t.billTitle}
                aria-label={t.billTitle}
                onClick={() => {
                  setModal("bill");
                  setModalDone(false);
                }}
              >
                <Receipt size={22} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="svc-btn"
                title={t.noteTitle}
                aria-label={t.noteTitle}
                onClick={() => {
                  setModal("note");
                  setModalDone(false);
                  setNoteText("");
                }}
              >
                <NotebookPen size={22} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="svc-btn"
                title={t.feedbackTitle}
                aria-label={t.feedbackTitle}
                onClick={() => {
                  setModal("feedback");
                  setModalDone(false);
                  setFbStars({ staff: 0, service: 0, hygiene: 0 });
                  setFbContact("");
                  setFbComments("");
                }}
              >
                <MessageSquareHeart size={22} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          )}

          {searchOpen && (
            <div className="search-row">
              <Search size={15} strokeWidth={2} aria-hidden="true" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.search}
              />
              <button
                className="clr-btn"
                aria-label="Close search"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
              >
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          )}

          {!query && visibleCategories.length > 0 && (
            <nav className="cats" ref={catBarRef} aria-label="Menu categories">
              {visibleCategories.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  data-cat={c.id}
                  className={`cat-item${activeCat === c.id ? " active" : ""}`}
                  aria-current={activeCat === c.id ? "true" : undefined}
                  onClick={() => handleCatClick(c.id)}
                >
                  <span className="cat-icon">
                    {c.image_url?.trim() ? (
                      <img src={c.image_url} alt="" />
                    ) : (
                      <span className="cat-icon-fallback">🍵</span>
                    )}
                  </span>
                  <span className="cat-lbl">{c[`label_${lang}`]}</span>
                </button>
              ))}
            </nav>
          )}
        </header>

        <main className="scroll-body" ref={scrollRef}>
          {filtered ? (
            <div className="search-results">
              <div className="sec-lbl">
                {filtered.length} {t.results} "{query}"
              </div>
              {filtered.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    color: "#4a7a5a",
                    padding: "44px 0",
                  }}
                >
                  <div style={{ fontSize: 44, marginBottom: 12 }}>🫖</div>
                  <div style={{ fontSize: 14 }}>{t.noItems}</div>
                </div>
              ) : (
                <div className="grid">
                  {filtered.map((it, i) => itemCard(it, i, true))}
                </div>
              )}
            </div>
          ) : (
            <div className="menu-body">
              {/* SLIDER */}
              {(() => {
                const n = SLIDER_IMAGES.length;
                const startDrag = (clientX) => {
                  sliderDrag.current = {
                    active: true,
                    startX: clientX,
                    startIdx: sliderIdx,
                    offset: 0,
                  };
                };
                const moveDrag = (clientX) => {
                  if (!sliderDrag.current.active) return;
                  const w = sliderRef.current?.offsetWidth || 390;
                  const raw = clientX - sliderDrag.current.startX;
                  const clamped = Math.max(-(w * 0.7), Math.min(w * 0.7, raw));
                  setSliderOffset(clamped);
                };
                const endDrag = (clientX) => {
                  if (!sliderDrag.current.active) return;
                  sliderDrag.current.active = false;
                  const w = sliderRef.current?.offsetWidth || 390;
                  const dx = clientX - sliderDrag.current.startX;
                  setSliderOffset(0);
                  if (Math.abs(dx) > w * 0.18) {
                    setSliderIdx((i) =>
                      Math.max(0, Math.min(n - 1, i + (dx < 0 ? 1 : -1))),
                    );
                  }
                };
                const w = sliderRef.current?.offsetWidth || 390;
                const trackX = -sliderIdx * w + sliderOffset;
                const isDragging = sliderDrag.current.active;
                return (
                  <div
                    className="slider-wrap"
                    ref={sliderRef}
                    style={{
                      cursor: isDragging ? "grabbing" : "grab",
                      direction: "ltr",
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      startDrag(e.clientX);
                    }}
                    onMouseMove={(e) => moveDrag(e.clientX)}
                    onMouseUp={(e) => endDrag(e.clientX)}
                    onMouseLeave={(e) => {
                      if (sliderDrag.current.active) endDrag(e.clientX);
                    }}
                    onTouchStart={(e) => startDrag(e.touches[0].clientX)}
                    onTouchMove={(e) => {
                      e.stopPropagation();
                      moveDrag(e.touches[0].clientX);
                    }}
                    onTouchEnd={(e) => endDrag(e.changedTouches[0].clientX)}
                  >
                    <div
                      className="slider-track"
                      style={{
                        transform: `translateX(${trackX}px)`,
                        transition: sliderDrag.current.active
                          ? "none"
                          : "transform .35s cubic-bezier(.4,0,.2,1)",
                        width: `${n * 100}%`,
                        direction: "ltr",
                      }}
                    >
                      {SLIDER_IMAGES.map((img, i) => (
                        <div
                          key={i}
                          className="slide-item"
                          style={{ width: `${100 / n}%` }}
                        >
                          <img
                            src={img}
                            alt="Tea Leaves Cafe"
                            className="slide-img"
                            draggable="false"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="slider-dots">
                      {SLIDER_IMAGES.map((_, i) => (
                        <button
                          type="button"
                          key={i}
                          className={`dot${i === sliderIdx ? " active" : ""}`}
                          aria-label={`Go to slide ${i + 1}`}
                          aria-current={i === sliderIdx ? "true" : undefined}
                          onClick={() => setSliderIdx(i)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}

              {visibleCategories.map((cat, catIdx) => (
                <div
                  key={cat.id}
                  ref={(el) => (sectionRefs.current[cat.id] = el)}
                >
                  <div className="sec-head">
                    <button
                      type="button"
                      className="list-toggle"
                      onClick={() =>
                        setViewMode((v) => (v === "grid" ? "list" : "grid"))
                      }
                      title="Toggle view"
                    >
                      {viewMode === "grid" ? (
                        <List size={16} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />
                      )}
                    </button>
                    <span>{cat[`label_${lang}`]}</span>
                  </div>
                  <div className={viewMode === "list" ? "list-view" : "grid"}>
                    {(itemsByCategory[cat.id] || []).map((it, i) =>
                      itemCard(it, i, catIdx === 0),
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        {tableNum && totalQty > 0 && !drawerOpen && (
          <div className="btm-bar">
            <button className="vob" onClick={() => setDrawerOpen(true)}>
              <div className="vob-l">
                <span className="vob-n">{totalQty}</span>
                <span>{t.viewOrder}</span>
              </div>
              <span>{fmt(totalIQD)} IQD</span>
            </button>
          </div>
        )}

        <div
          className={`overlay${drawerOpen ? " open" : ""}`}
          onClick={() => setDrawerOpen(false)}
        />

        {/* CART DRAWER */}
        <div className={`drawer${drawerOpen ? " open" : ""}`}>
          <div className="d-handle" />
          <div className="d-head">
            <div className="d-title">🍵 {t.yourOrder}</div>
            <button className="d-close" onClick={() => setDrawerOpen(false)}>
              <X size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
          <div className="d-list">
            {cartItems.length === 0 ? (
              <div className="empty-c">
                <div className="e-ico">🫖</div>
                <p>{t.empty}</p>
              </div>
            ) : (
              cartItems.map((item) => (
                <div key={item.id} className="d-item">
                  <div className="d-l">
                    <ItemPhoto
                      className="d-img"
                      src={item.photo}
                      alt={item.name[lang]}
                    />
                    <div>
                      <div className="d-name">
                        {item.name[lang]}
                        {cartAddons[item.id] && (
                          <span className="d-addon-lbl"> · {cartAddons[item.id][`name_${lang}`] || cartAddons[item.id].name_en}</span>
                        )}
                      </div>
                      <div className="d-unit">
                        {fmt(itemPrice(item))} IQD {t.each}
                      </div>
                    </div>
                  </div>
                  <div className="d-r">
                    <div className="qty-r">
                      <button
                        className="qb"
                        style={{ width: 23, height: 23 }}
                        onClick={() => remove(item)}
                      >
                        <MinusIcon />
                      </button>
                      <span className="qnum">{cart[item.id]}</span>
                      <button
                        className="qb"
                        style={{ width: 23, height: 23 }}
                        onClick={() => add(item)}
                      >
                        <PlusIcon />
                      </button>
                    </div>
                    <div className="d-tot">
                      {fmt(itemPrice(item) * cart[item.id])}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          {cartItems.length > 0 && (
            <>
              <div className="note-sec">
                <div className="note-lbl">📝 {t.specialNote}</div>
                <textarea
                  className="note-ta"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.notePlaceholder}
                />
              </div>
              <div className="d-foot">
                <div className="t-row">
                  <span>{t.total}</span>
                  <span>{fmt(totalIQD)} IQD</span>
                </div>
                <button
                  className="place-btn"
                  onClick={placeOrder}
                  disabled={sending}
                >
                  {sending ? (
                    <>
                      <div className="spinner" />
                      {t.sending}
                    </>
                  ) : (
                    `${t.placeOrder} · ${fmt(totalIQD)} IQD`
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {/* MODAL OVERLAY */}
        {modal && (
          <div
            className="m-overlay"
            onClick={() => !modalSending && setModal(null)}
          >
            <div className="m-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="m-handle" />

              {modal === "staff" && (
                <StaffTablePicker
                  t={t}
                  currentTable={tableNum}
                  unlocked={staffMode}
                  onUnlock={() => onStaffUnlock?.()}
                  onPick={pickStaffTable}
                />
              )}

              {modal === "bill" &&
                (modalDone ? (
                  <div className="m-done">
                    <div className="m-done-icon">💳</div>
                    <div className="m-done-text">{t.billSent}</div>
                  </div>
                ) : (
                  <>
                    <div className="m-title">{t.billTitle}</div>
                    <div className="m-btn-row">
                      <button
                        className="m-btn-no"
                        onClick={() => setModal(null)}
                      >
                        {t.billNo}
                      </button>
                      <button
                        className="m-btn-yes"
                        onClick={async () => {
                          setModalSending(true);
                          try {
                            await sendTelegramBill(tableNum);
                          } catch {}
                          setModalSending(false);
                          setModalDone(true);
                          setTimeout(() => setModal(null), 2200);
                        }}
                      >
                        {modalSending ? (
                          <>
                            <div className="spinner" />
                          </>
                        ) : (
                          t.billYes
                        )}
                      </button>
                    </div>
                  </>
                ))}

              {modal === "note" &&
                (modalDone ? (
                  <div className="m-done">
                    <div className="m-done-icon">📝</div>
                    <div className="m-done-text">{t.noteSent}</div>
                  </div>
                ) : (
                  <>
                    <div className="m-title">{t.noteTitle}</div>
                    <div className="note-sugs">
                      {t.noteSuggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="note-sug"
                          onClick={() =>
                            setNoteText((cur) =>
                              cur.trim() ? `${cur.trim()}, ${s}` : s,
                            )
                          }
                        >
                          + {s}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="m-textarea"
                      rows={4}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder={t.noteMsgPlaceholder}
                      autoFocus
                    />
                    <button
                      className="m-send-btn"
                      disabled={!noteText.trim() || modalSending}
                      onClick={async () => {
                        setModalSending(true);
                        try {
                          await sendTelegramNote(tableNum, noteText);
                        } catch {}
                        setModalSending(false);
                        setModalDone(true);
                        setTimeout(() => setModal(null), 2200);
                      }}
                    >
                      {modalSending ? (
                        <>
                          <div className="spinner" />
                          {t.noteSendingNote}
                        </>
                      ) : (
                        t.noteSend
                      )}
                    </button>
                  </>
                ))}

              {modal === "feedback" &&
                (modalDone ? (
                  <div className="m-done">
                    <div className="m-done-icon">
                      <MessageSquareHeart
                        size={50}
                        strokeWidth={1.6}
                        color="#52b788"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="m-done-text">{t.feedbackSent}</div>
                  </div>
                ) : (
                  <>
                    <div className="m-title">{t.feedbackTitle}</div>
                    <div className="m-scroll">
                      {[
                        { key: "staff", label: t.feedbackStaff },
                        { key: "service", label: t.feedbackService },
                        { key: "hygiene", label: t.feedbackHygiene },
                      ].map(({ key, label }) => (
                        <div key={key} className="fb-row">
                          <div className="fb-label">{label}</div>
                          <div className="fb-stars">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={`${key}-${n}`}
                                type="button"
                                className={`star-btn${fbStars[key] >= n ? " lit" : ""}`}
                                onClick={() =>
                                  setFbStars((s) => ({ ...s, [key]: n }))
                                }
                              >
                                <span aria-hidden="true">★</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="fb-field-label">{t.feedbackContact}</div>
                      <input
                        className="m-input"
                        type="tel"
                        value={fbContact}
                        onChange={(e) => setFbContact(e.target.value)}
                        placeholder="+964 7XX XXX XXXX"
                      />
                      <div className="fb-field-label">{t.feedbackComments}</div>
                      <textarea
                        className="m-textarea"
                        rows={3}
                        value={fbComments}
                        onChange={(e) => setFbComments(e.target.value)}
                        placeholder="…"
                      />
                    </div>
                    <button
                      className="m-send-btn"
                      disabled={
                        modalSending ||
                        (!fbStars.staff && !fbStars.service && !fbStars.hygiene)
                      }
                      onClick={async () => {
                        setModalSending(true);
                        try {
                          await sendTelegramFeedback(
                            tableNum,
                            fbStars,
                            fbContact,
                            fbComments,
                          );
                        } catch {}
                        setModalSending(false);
                        setModalDone(true);
                        setTimeout(() => setModal(null), 2500);
                      }}
                    >
                      {modalSending ? (
                        <>
                          <div className="spinner" />
                          {t.feedbackSending}
                        </>
                      ) : (
                        t.feedbackSend
                      )}
                    </button>
                  </>
                ))}
            </div>
          </div>
        )}

        {/* ITEM DETAIL MODAL */}
        {selectedItem &&
          (() => {
            const item = selectedItem;
            const qty = cart[item.id] || 0;
            return (
              <div
                className="det-overlay"
                onClick={() => setSelectedItem(null)}
              >
                <div className="det-sheet" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="det-close"
                    onClick={() => setSelectedItem(null)}
                    aria-label="Close"
                  >
                    <X size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <div className="det-body">
                  <div className="det-img-wrap">
                    <div className="det-handle" />
                    <ItemPhoto
                      className="det-img"
                      src={item.photo}
                      alt={item.name[lang]}
                    />
                    {item.tags.length > 0 && (
                      <div className="det-tags">
                        {item.tags.includes("hot") && (
                          <span className="tag t-hot">{t.hot}</span>
                        )}
                        {item.tags.includes("cold") && (
                          <span className="tag t-cold">{t.cold}</span>
                        )}
                        {item.tags.includes("vegan") && (
                          <span className="tag t-vegan">{t.vegan}</span>
                        )}
                        {item.tags.includes("new") && (
                          <span className="tag t-new">{t.new}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="det-content">
                    <div className="det-row">
                      <div className="det-name">{item.name[lang]}</div>
                      <div className="det-price">IQD {fmt(item.price + (selectedAddon?.price || 0))}</div>
                    </div>
                    <div className="det-divider" />
                    <div className="det-ing-label">
                      {isRTL
                        ? "المكونات"
                        : lang === "ku"
                          ? "پێکهاتەکان"
                          : "Ingredients"}
                    </div>
                    <div className="det-ing">{item.ingredients[lang]}</div>
                    {item.addons?.length > 0 && (
                      <div className="det-addons">
                        <div className="det-ing-label">
                          {lang === "ar" ? "الإضافات" : lang === "ku" ? "زیادەکان" : "Add-ons"}
                        </div>
                        {item.addons.map((addon) => (
                          <label
                            key={addon.id}
                            className={`addon-opt${selectedAddon?.id === addon.id ? " selected" : ""}`}
                          >
                            <input
                              type="radio"
                              name={`addon-${item.id}`}
                              checked={selectedAddon?.id === addon.id}
                              onChange={() => setSelectedAddon(addon)}
                            />
                            <span className="addon-name">{addon[`name_${lang}`] || addon.name_en}</span>
                            {addon.price > 0 && (
                              <span className="addon-price">+{fmt(addon.price)} IQD</span>
                            )}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  </div>
                  {tableNum && (
                    <div className="det-actions">
                      {qty === 0 ? (
                        <button
                          className="det-add"
                          onClick={() => {
                            add(item, selectedAddon);
                            setSelectedItem(null);
                          }}
                        >
                          +{" "}
                          {lang === "ar"
                            ? "أضف للطلب"
                            : lang === "ku"
                              ? "زیادبکە"
                              : "Add to Order"}
                        </button>
                      ) : (
                        <div className="det-qty-row">
                          <button
                            className="qb"
                            style={{ width: 36, height: 36 }}
                            onClick={() => remove(item)}
                          >
                            <MinusIcon />
                          </button>
                          <span
                            style={{
                              fontSize: 18,
                              fontWeight: 800,
                              minWidth: 28,
                              textAlign: "center",
                            }}
                          >
                            {qty}
                          </span>
                          <button
                            className="qb solid"
                            style={{ width: 36, height: 36 }}
                            onClick={() => add(item)}
                          >
                            <PlusIcon />
                          </button>
                          <div style={{ flex: 1 }} />
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 700,
                              color: "#52b788",
                            }}
                          >
                            IQD {fmt(itemPrice(item) * qty)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

        <div className={`toast${toast ? " show" : ""}`}>{toast}</div>

        <div className={`fullscreen${screen === "success" ? " show" : ""}`}>
          <div className="s-icon">☕</div>
          <div className="s-title">{t.orderPlaced}</div>
          <div className="s-msg">{t.orderMsg}</div>
          <div className="s-num">Order #TL-{orderNum}</div>
          <button className="s-back" onClick={reset}>
            {t.orderMore}
          </button>
        </div>

        <div className={`fullscreen${screen === "error" ? " show" : ""}`}>
          <div className="err-icon">⚠️</div>
          <div className="err-title">{t.errorTitle}</div>
          <div className="err-msg">{t.errorMsg}</div>
          <button
            className="err-btn"
            onClick={() => {
              setScreen("menu");
              setDrawerOpen(true);
            }}
          >
            {t.tryAgain}
          </button>
        </div>
      </div>
    </>
  );
}
