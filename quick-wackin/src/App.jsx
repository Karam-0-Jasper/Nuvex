import { useEffect, useMemo, useState } from "react";
import { SHOP, hasDb } from "./config.js";
import { DAYS, MENU, money } from "./menu.js";
import { HOURS, OPENS, cookedOn, isOpen, isOpeningDay, shopDay } from "./hours.js";
import { fetchMenu } from "./api.js";
import { Burger, PHOTOS, Pot } from "./art.jsx";
import Checkout from "./Checkout.jsx";

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
function useSaved(key, fallback) {
  const [v, set] = useState(() => read(key, fallback));
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } }, [key, v]);
  return [v, set];
}

const NAV = [["today", "Today"], ["breakfast", "Breakfast"], ["everyday", "Everyday"], ["burgers", "Burgers"], ["wings", "Wings"], ["addons", "Add ons"], ["drinks", "Drinks"], ["find", "Find us"]];

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const [menu, setMenu] = useState(MENU);
  const [bag, setBag] = useSaved("qw-bag", {});
  const [order, setOrder] = useSaved("qw-order", null);
  const [sheet, setSheet] = useState(false);
  const today = shopDay(now);
  const [day, setDay] = useState(today || 1);

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const refreshMenu = () => fetchMenu().then((m) => m?.length && setMenu(m.map((i) => ({ ...i, price: Number(i.price) })))).catch(() => {});
  useEffect(() => { if (hasDb) refreshMenu(); }, []);

  const byId = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const lines = Object.entries(bag).filter(([id, q]) => byId.has(id) && q > 0).map(([id, qty]) => ({ ...byId.get(id), qty }));
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.qty * l.price, 0);
  const setQty = (id, qty) => setBag((b) => { const n = { ...b, [id]: Math.min(50, qty) }; if (qty < 1) delete n[id]; return n; });

  const of = (section) => menu.filter((m) => m.section === section);
  const pots = of("specials").filter((m) => cookedOn(m, day));
  const Add = ({ item }) => <Stepper item={item} qty={bag[item.id] || 0} set={setQty} day={today} />;
  const Rows = ({ section }) => (
    <ul className="rows">
      {of(section).map((m) => (
        <li key={m.id}>
          <span className="dish">{m.name}{m.note && <small>{m.note}</small>}</span>
          <span className="price">{money(m.price)}</span>
          {Add({ item: m })}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <a className="skip" href="#today">Skip to the menu</a>
      <header className="top">
        <a href="#top" aria-label="Quick Wackin, top of page"><img src="/logo.svg" alt="Quick Wackin" width="98" height="60" /></a>
        <p className={isOpen(now) ? "open" : "shut"}>{isOpen(now) ? "Open now" : `Opens ${OPENS}`}</p>
        <button className="bag" onClick={() => setSheet(true)}>Bag{count > 0 && <b>{count}</b>}</button>
      </header>
      <nav className="jump" aria-label="Menu sections">{NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>

      <main id="top">
        <section className="hero" id="today">
          <div className="ticket">
            <h1 aria-label={`${DAYS[day]} specials`}><Arch text={DAYS[day]} /></h1>
            <p className="invite">{isOpeningDay(now) && day === today ? "We are opening today" : day === today ? "Cooking today" : `We cook this on ${DAYS[day]}`}</p>
            <div className="pots" data-n={pots.length}>
              {pots.map((m) => (
                <article key={m.id}>
                  {PHOTOS[m.id] ? <img src={PHOTOS[m.id]} alt="" loading="lazy" /> : <Pot id={m.id} />}
                  <h2>{m.name}</h2>
                  <p className="price">{money(m.price)}</p>
                  {day === today ? Add({ item: m }) : <span className="no">Order on {DAYS[day]}</span>}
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
          <div className="cols">
            <div>
              <h2 className="brush">Breakfast</h2>{Rows({ section: "breakfast" })}
              <h2 className="brush gap">Combo</h2>{Rows({ section: "combo" })}
            </div>
            <div><h2 className="brush">Pastries, every day</h2>{Rows({ section: "pastries" })}</div>
          </div>
          <div className="shelf" aria-hidden="true">
            <img src="/food/cornbread.webp" alt="" loading="lazy" width="349" height="234" />
            <img src="/food/sausageroll.webp" alt="" loading="lazy" width="502" height="248" />
            <img src="/food/pie.webp" alt="" loading="lazy" width="402" height="278" />
          </div>
        </section>

        <section className="band yellow" id="everyday">
          <div className="cols">
            <h2 className="poster">Everyday<br />Wackin</h2>
            <div>{Rows({ section: "everyday" })}</div>
          </div>
        </section>

        <section className="band red" id="burgers">
          <div className="cols">
            <div className="pic"><Burger /></div>
            <div><h2 className="brush">Burgers</h2>{Rows({ section: "burgers" })}</div>
          </div>
        </section>

        <section className="band white" id="wings">
          <div className="cols">
            <div><h2 className="brush">Wings</h2>{Rows({ section: "wings" })}</div>
            <div className="pic"><img src="/food/chicken.webp" alt="Fried chicken" loading="lazy" width="512" height="232" /></div>
          </div>
        </section>

        <section className="band red" id="addons">
          <div className="cols">
            <div>
              <h2 className="brush">Add ons</h2>{Rows({ section: "addons" })}
              <img className="plate" src="/food/plantain.webp" alt="Fried plantain" loading="lazy" width="354" height="356" />
            </div>
            <div id="drinks"><h2 className="brush">Drinks</h2>{Rows({ section: "drinks" })}</div>
          </div>
        </section>

        <section className="band yellow" id="find">
          <div className="cols">
            <h2 className="poster">Come<br />wack<br />something</h2>
            <div className="find">
              <p className="big">{SHOP.street}</p>
              <p>{SHOP.building}</p>
              <p className="big">{HOURS}</p>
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
        <p>Prices in US dollars. Bowls and burger are drawings, not photos.</p>
      </footer>

      {(count > 0 || order) && !sheet && (
        <button className="bar" onClick={() => setSheet(true)}>
          {count > 0 ? <><span>See your bag, {count} {count === 1 ? "item" : "items"}</span><b>{money(total)}</b></> : <span>See your last order</span>}
        </button>
      )}
      {sheet && (
        <Checkout {...{ lines, total, setQty, today, order, setOrder, refreshMenu }} open={isOpen(now)}
          clear={() => setBag({})} close={() => setSheet(false)} />
      )}
    </>
  );
}

function Stepper({ item, qty, set, day }) {
  if (!item.available) return <span className="no">Sold out</span>;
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
