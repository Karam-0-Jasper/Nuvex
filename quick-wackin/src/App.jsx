import { useEffect, useMemo, useState } from "react";
import { SETTINGS, SHOP, hasDb } from "./config.js";
import { DAYS, MENU, money } from "./menu.js";
import { ABOUT } from "./about.js";
import { clock, cookedOn, hours, isOpen, shopDay } from "./hours.js";
import { shopInfo } from "./api.js";
import { Food, hasPhoto, photoOf } from "./food.jsx";
import Checkout from "./Checkout.jsx";
import Orders from "./Orders.jsx";
import Credits from "./Credits.jsx";
import Sheet from "./Sheet.jsx";

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
function useSaved(key, fallback) {
  const [v, set] = useState(() => read(key, fallback));
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } }, [key, v]);
  return [v, set];
}

const NAV = [["today", "Today"], ["breakfast", "Breakfast"], ["everyday", "Everyday"], ["burgers", "Burgers"], ["wings", "Wings"], ["addons", "Add ons"], ["drinks", "Drinks"], ["find", "Find us"]];

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [shop, setShop] = useState({ settings: SETTINGS, zones: [], menu: MENU, popular: [], rating: null });
  const [bag, setBag] = useSaved("qw-bag", {});
  const [orders, setOrders] = useSaved("qw-orders", []);
  const [sheet, setSheet] = useState("");      // "", bag, orders, credits, or a dish id
  const [find, setFind] = useState("");
  const { settings, menu } = shop;
  const today = shopDay(now), open = isOpen(settings, now);
  const [day, setDay] = useState(today || 1);

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const refresh = () => shopInfo().then((s) => s?.menu?.length && setShop({ ...s, menu: s.menu.map((m) => ({ ...m, price: Number(m.price) })) })).catch(() => {});
  useEffect(() => { if (hasDb) refresh(); }, []);

  const byId = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const lines = Object.entries(bag).filter(([id, q]) => byId.has(id) && q > 0).map(([id, qty]) => ({ ...byId.get(id), qty }));
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.qty * l.price, 0);
  const setQty = (id, qty) => setBag((b) => { const n = { ...b, [id]: Math.min(50, byId.get(id)?.left ?? 50, qty) }; if (n[id] < 1) delete n[id]; return n; });
  // One order changed: newest first, and keep the last 20 on this phone.
  const saveOrder = (o) => setOrders((all) => [o, ...all.filter((x) => x.token !== o.token)].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20));
  const again = (o) => { setBag(Object.fromEntries(o.items.filter((l) => byId.has(l.id)).map((l) => [l.id, l.qty]))); setSheet("bag"); };
  const running = orders.find((o) => !["done", "cancelled"].includes(o.status));

  const Add = (item) => <Stepper item={item} qty={bag[item.id] || 0} set={setQty} day={today} />;
  const Row = (m) => (
    <li key={m.id}>
      <button className="look" onClick={() => setSheet(m.id)} aria-label={`About ${m.name}`}><Food id={m.id} size="s" /></button>
      <span className="dish">{m.name}
        {shop.popular.includes(m.id) && <em>Selling most</em>}
        {m.note && <small>{m.note}</small>}
        {m.left > 0 && m.left <= 10 && <small className="few">{m.left} left today</small>}
        <span className="price">{money(m.price)}</span>
      </span>
      {Add(m)}
    </li>
  );
  const of = (section) => menu.filter((m) => m.section === section);
  const Rows = ({ section }) => <ul className="rows menu">{of(section).map(Row)}</ul>;
  const pots = of("specials").filter((m) => cookedOn(m, day));
  const wanted = find.trim().toLowerCase();
  const found = wanted ? menu.filter((m) => `${m.name} ${m.note} ${ABOUT[m.id] || ""}`.toLowerCase().includes(wanted)) : [];
  const dish = byId.get(sheet);

  return (
    <>
      <a className="skip" href="#today">Skip to the menu</a>
      <header className="top">
        <a href="#top" aria-label="Quick Wackin, top of page"><img src="/logo.svg" alt="Quick Wackin" width="98" height="60" /></a>
        <p className={open ? "open" : "shut"}>{open ? "Open now" : settings.closed_days.includes(today) ? "Closed today" : `Opens ${clock(settings.opens)}`}</p>
        <button className="bag" onClick={() => setSheet("bag")}>Bag{count > 0 && <b>{count}</b>}</button>
      </header>
      <nav className="jump" aria-label="Menu sections">{NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setFind("")}>{label}</a>)}</nav>

      <main id="top">
        {settings.notice && <p className="notice">{settings.notice}</p>}
        <div className="search">
          <label htmlFor="find-food">Find a dish</label>
          <input id="find-food" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Cassava leaf, wings, Coke…" />
        </div>
        {wanted ? (
          <section className="band white found" aria-live="polite">
            <div className="narrow">
              {found.length ? <ul className="rows menu">{found.map(Row)}</ul> : <p>Nothing on the menu matches “{find.trim()}”.</p>}
            </div>
          </section>
        ) : (
          <>
            <section className="hero" id="today">
              <div className="ticket">
                <h1 aria-label={`${DAYS[day]} specials`}><Arch text={DAYS[day]} /></h1>
                <p className="invite">{day === today ? "Cooking today" : `We cook this on ${DAYS[day]}`}</p>
                <div className="pots" data-n={pots.length}>
                  {pots.map((m) => (
                    <article key={m.id}>
                      <button className="look" onClick={() => setSheet(m.id)} aria-label={`About ${m.name}`}><Food id={m.id} size="l" /></button>
                      <h2>{m.name}</h2>
                      <p className="price">{money(m.price)}{day === today && m.left > 0 && m.left <= 10 && <small> {m.left} left</small>}</p>
                      {day === today ? Add(m) : <span className="no">Order on {DAYS[day]}</span>}
                    </article>
                  ))}
                </div>
                <div className="days" role="group" aria-label="Choose a day">
                  {DAYS.slice(1).map((d, i) => (
                    <button key={d} aria-pressed={day === i + 1} onClick={() => setDay(i + 1)}>
                      {d.slice(0, 3)}{today === i + 1 && <small>today</small>}
                    </button>
                  ))}
                </div>
                {today === 0 && <p className="fine">No Liberian special is listed for Sunday. Call before you come: {SHOP.phones[0].show}.</p>}
                <p className="where"><b>{SHOP.street}</b><br />{SHOP.building}</p>
              </div>
            </section>

            <section className="band white" id="breakfast">
              <div className="cols top-align">
                <div>
                  <h2 className="brush">Breakfast</h2><Rows section="breakfast" />
                  <h2 className="brush gap">Combo</h2><Rows section="combo" />
                </div>
                <div><h2 className="brush">Pastries, every day</h2><Rows section="pastries" /></div>
              </div>
            </section>
            <section className="band yellow" id="everyday">
              <div className="cols">
                <h2 className="poster">Everyday<br />Wackin</h2>
                <Rows section="everyday" />
              </div>
            </section>
            <section className="band red" id="burgers">
              <div className="cols top-align">
                <div><h2 className="brush">Burgers</h2><Rows section="burgers" /></div>
                <div id="wings"><h2 className="brush">Wings</h2><Rows section="wings" /></div>
              </div>
            </section>
            <section className="band white" id="addons">
              <div className="cols top-align">
                <div><h2 className="brush">Add ons</h2><Rows section="addons" /></div>
                <div id="drinks"><h2 className="brush">Drinks</h2><Rows section="drinks" /></div>
              </div>
            </section>
          </>
        )}

        <section className="band yellow" id="find">
          <div className="cols">
            <h2 className="poster">Come<br />wack<br />something</h2>
            <div className="find">
              <p className="big">{SHOP.street}</p>
              <p>{SHOP.building}</p>
              <p className="big">{hours(settings)}</p>
              {settings.closed_days.length > 0 && <p>Closed {settings.closed_days.map((d) => DAYS[d]).join(" and ")}</p>}
              {shop.rating && <p>{shop.rating.average} out of 5 from {shop.rating.count} orders</p>}
              <p className="calls">{SHOP.phones.map((p) => <a key={p.dial} href={`tel:${p.dial}`}>Call {p.show}</a>)}</p>
              <p className="more">
                <a href="https://www.google.com/maps/search/?api=1&query=DB+Heights+Building+9th+Street+Sinkor+Monrovia" target="_blank" rel="noreferrer">Find it on the map</a>
                <a href={SHOP.facebook} target="_blank" rel="noreferrer">Facebook</a>
              </p>
            </div>
          </div>
        </section>
      </main>
      <footer>
        <img src="/logo.svg" alt="" width="98" height="60" loading="lazy" />
        <p>Prices in US dollars. Photos show the kind of dish, not the shop's own plate. <button className="link" onClick={() => setSheet("credits")}>Who took the photos</button></p>
        <p>{orders.length > 0 && <button className="link" onClick={() => setSheet("orders")}>My orders</button>} <a href="#staff">Staff</a></p>
      </footer>

      {!sheet && (count > 0 || running) && (
        <button className="bar" onClick={() => setSheet(count > 0 ? "bag" : "orders")}>
          {count > 0 ? <><span>See your bag, {count} {count === 1 ? "item" : "items"}</span><b>{money(total)}</b></> : <span>Follow your order{running.number ? ` ${running.number}` : ""}</span>}
        </button>
      )}
      {sheet === "bag" && <Checkout {...{ lines, total, setQty, today, now, settings, open, saveOrder, refresh }} zones={shop.zones} clear={() => setBag({})} close={() => setSheet("")} showOrders={() => setSheet("orders")} />}
      {sheet === "orders" && <Orders {...{ orders, saveOrder, again }} forget={(o) => setOrders((all) => all.filter((x) => x.token !== o.token))} close={() => setSheet("")} clear={() => setBag({})} back={() => setSheet("bag")} />}
      {sheet === "credits" && <Credits menu={menu} close={() => setSheet("")} />}
      {dish && <Dish {...{ dish }} close={() => setSheet("")}>{Add(dish)}</Dish>}
    </>
  );
}

function Dish({ dish, close, children }) {
  return (
    <Sheet label={dish.name} close={close}>
      <div className={hasPhoto(dish.id) ? "bigpic" : "bigpic drawn"}><Food id={dish.id} size="xl" /></div>
      <h2 className="dishname">{dish.name}</h2>
      {ABOUT[dish.id] && <p>{ABOUT[dish.id]}</p>}
      {dish.note && <p>{dish.note}.</p>}
      {dish.days && <p>Cooked on {dish.days.map((d) => DAYS[d]).join(", ")}.</p>}
      {photoOf(dish.id)?.like && <p className="fine">{photoOf(dish.id).like}</p>}
      <div className="buy"><span className="price">{money(dish.price)}</span>{children}</div>
    </Sheet>
  );
}

function Stepper({ item, qty, set, day }) {
  if (!item.available || item.left === 0) return <span className="no">Sold out</span>;
  if (!cookedOn(item, day)) return <span className="no">{item.days.map((d) => DAYS[d].slice(0, 3)).join(", ")} only</span>;
  if (!qty) return <button className="add" onClick={() => set(item.id, 1)} aria-label={`Add ${item.name}`}>Add</button>;
  return (
    <span className="step">
      <button onClick={() => set(item.id, qty - 1)} aria-label={`One less ${item.name}`}>−</button>
      <output aria-label={`${qty} ${item.name} in bag`}>{qty}</output>
      <button onClick={() => set(item.id, qty + 1)} aria-label={`One more ${item.name}`}>+</button>
    </span>
  );
}

// The bent lettering from their opening flyer: each letter slides down and leans along an arch.
function Arch({ text }) {
  const mid = (text.length - 1) / 2;
  return (
    <span className="arch" aria-hidden="true" style={{ "--n": text.length }}>
      {[...text].map((c, i) => {
        const x = (i - mid) / mid;
        return <span key={i} style={{ transform: `translateY(${(x * x * 0.24).toFixed(3)}em) skewY(${(x * 14).toFixed(1)}deg) scaleY(${(1 + x * x * 0.16).toFixed(3)})` }}>{c}</span>;
      })}
    </span>
  );
}
