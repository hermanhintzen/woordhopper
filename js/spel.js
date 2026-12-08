// Woordhopper: spel, profiel en statistieken. Taalneutraal; teksten komen uit talen/<taal>.json.
(() => {
  "use strict";

  const vraag = new URLSearchParams(location.search);
  const gevraagd = vraag.get("taal") || "nl";
  const TAAL = /^[a-z]{2}$/.test(gevraagd) ? gevraagd : "nl";
  // Testmodus: ?test is vandaag, ?test=1 is morgen, enzovoort. Met een eigen profiel.
  const TESTDAG = vraag.has("test") ? Math.trunc(Number(vraag.get("test"))) || 0 : null;
  // Profiel per taal, alleen in deze browser.
  const SLEUTEL = TESTDAG === null ? `woordhopper:${TAAL}` : `woordhopper:test:${TAAL}`;
  // "server": api/vandaag geeft alleen de dag zelf. "bestand": online voorvertoning zonder server.
  const BRON = document.querySelector('meta[name="puzzelbron"]').content;
  const LENGTE = 4;

  const $ = (id) => document.getElementById(id);

  let taal, puzzel, woorden, profiel, dag, geopendOm;
  let invoer = "";
  let opslagWerkt = true;

  const t = (sleutel, waarden = {}) =>
    taal.teksten[sleutel].replace(/\{(\w+)\}/g, (_, naam) => waarden[naam]);

  function element(soort, klasse, tekst) {
    const e = document.createElement(soort);
    if (klasse) e.className = klasse;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  // ---------- profiel ----------

  function laadProfiel() {
    try {
      const p = JSON.parse(localStorage.getItem(SLEUTEL));
      if (p && p.versie === 1) return p;
    } catch (_) { /* leeg of onleesbaar profiel: opnieuw beginnen */ }
    return { versie: 1, uitlegGezien: false, dagen: {} };
  }

  function bewaar() {
    try {
      localStorage.setItem(SLEUTEL, JSON.stringify(profiel));
    } catch (_) {
      opslagWerkt = false;
    }
  }

  // Eerst opnieuw lezen: in een tweede tabblad kan intussen gespeeld zijn. Zo blijft het 1x per dag.
  function haalDag() {
    if (opslagWerkt) {
      const vers = laadProfiel();
      if (vers.dagen[puzzel.datum]) profiel = vers;
    }
    let d = profiel.dagen[puzzel.datum];
    const anderPaar = d && (d.start !== puzzel.start || d.eind !== puzzel.eind);
    if (!d || (anderPaar && !d.klaar)) {
      d = { nr: puzzel.nr, start: puzzel.start, eind: puzzel.eind, woorden: [], klaar: false };
      profiel.dagen[puzzel.datum] = d;
    }
    return d;
  }

  // ---------- tekenen ----------

  function rij(woord, { label = "", doel, vorige, klasse = "" } = {}) {
    const r = element("li", `rij ${klasse}`);
    r.append(element("span", "label", label));
    for (let i = 0; i < LENGTE; i++) {
      const vak = element("span", "vak", woord[i] || "");
      if (doel && woord[i] === doel[i]) vak.classList.add("goed");
      if (vorige && woord[i] !== vorige[i]) vak.classList.add("nieuw");
      r.append(vak);
    }
    return r;
  }

  function teken() {
    const ladder = $("ladder");
    ladder.replaceChildren(rij(dag.start, { doel: dag.eind }));
    let vorige = dag.start;
    dag.woorden.forEach((woord, i) => {
      ladder.append(rij(woord, { label: String(i + 1), doel: dag.eind, vorige }));
      vorige = woord;
    });
    if (!dag.klaar) {
      ladder.append(rij(invoer, { label: String(dag.woorden.length + 1), klasse: "invoer" }));
    }
    ladder.scrollTop = ladder.scrollHeight;

    const doel = $("doelrij");
    doel.replaceChildren(...rij(dag.eind, { label: t("doel") }).childNodes);
    $("toetsenbord").hidden = dag.klaar;
    if (dag.klaar) {
      meld(t("klaar_regel", { n: dag.woorden.length, optimum: dag.optimum }));
    }
  }

  function meld(tekst) {
    $("melding").textContent = tekst;
  }

  function weiger(tekst) {
    meld(tekst);
    const r = $("ladder").querySelector(".invoer");
    if (!r) return;
    r.classList.remove("schud");
    void r.offsetWidth;          // animatie opnieuw starten
    r.classList.add("schud");
  }

  // ---------- spelen ----------

  const verschil = (a, b) => [...a].filter((letter, i) => letter !== b[i]).length;

  function doeZet() {
    if (invoer.length < LENGTE) return weiger(t("te_kort"));
    dag = haalDag();
    if (dag.klaar) { invoer = ""; return teken(); }
    const vorige = dag.woorden.at(-1) ?? dag.start;
    const anders = verschil(invoer, vorige);
    if (anders === 0) return weiger(t("zelfde"));
    if (anders !== 1) return weiger(t("een_letter"));
    if (!woorden.has(invoer)) return weiger(t("onbekend", { woord: invoer.toUpperCase() }));

    dag.woorden.push(invoer);
    invoer = "";
    meld("");
    if (dag.woorden.at(-1) === dag.eind) {
      dag.klaar = true;
      dag.optimum = puzzel.optimum;
    }
    bewaar();
    teken();
    if (!opslagWerkt) meld(t("niet_bewaard"));
    if (dag.klaar) setTimeout(() => open("stand"), 700);
  }

  function toets(naam) {
    if (dag.klaar) return;
    if (naam === "Enter") return doeZet();
    if (naam === "Backspace") invoer = invoer.slice(0, -1);
    else if (invoer.length < LENGTE) invoer += naam;
    meld("");
    teken();
  }

  function bouwToetsenbord() {
    const letters = taal.toetsenbord;
    letters.forEach((regel, i) => {
      const r = element("div", "toetsrij");
      const maak = (naam, opschrift, klasse = "") => {
        const knop = element("button", `toets ${klasse}`, opschrift);
        knop.type = "button";
        knop.addEventListener("click", () => toets(naam));
        r.append(knop);
        return knop;
      };
      const laatste = i === letters.length - 1;
      if (laatste) maak("Enter", t("enter"), "breed");
      [...regel].forEach((letter) => maak(letter, letter));
      if (laatste) maak("Backspace", "⌫", "breed").setAttribute("aria-label", t("wissen"));
      $("toetsenbord").append(r);
    });

    const bekend = new Set(letters.join(""));
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      // Enter op een knop in de kopbalk moet die knop bedienen, niet een zet doen.
      if (e.key === "Enter" && e.target.closest("nav, #testbalk")) return;
      const naam = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (naam === "Enter" || naam === "Backspace" || bekend.has(naam)) {
        e.preventDefault();
        toets(naam);
      }
    });
  }

  // ---------- statistieken ----------

  function statistiek() {
    const gehaald = Object.entries(profiel.dagen).filter(([, d]) => d.klaar).sort();
    const data = new Set(gehaald.map(([datum]) => datum));
    const verdeling = [0, 0, 0, 0, 0, 0, 0];
    let extra = 0;
    for (const [, d] of gehaald) {
      const meer = d.woorden.length - d.optimum;
      extra += meer;
      verdeling[Math.max(0, Math.min(meer, 6))] += 1;
    }
    // Lopende reeks: terugtellen vanaf vandaag, of vanaf gisteren als vandaag nog open staat.
    let reeks = 0;
    for (let d = data.has(puzzel.datum) ? puzzel.datum : dagErvoor(puzzel.datum);
      data.has(d); d = dagErvoor(d)) reeks += 1;
    let beste = 0;
    let loop = 0;
    for (const [datum] of gehaald) {
      loop = data.has(dagErvoor(datum)) ? loop + 1 : 1;
      beste = Math.max(beste, loop);
    }
    return { aantal: gehaald.length, gemiddeld: gehaald.length ? extra / gehaald.length : 0,
      reeks, beste, verdeling };
  }

  const getal = (x, decimalen = 0) => x.toLocaleString(taal.locale,
    { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });

  const korteDatum = (iso) => new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString(taal.locale, { day: "numeric", month: "short", year: "numeric" });

  function tekenStand() {
    const s = statistiek();
    $("s-gehaald").textContent = getal(s.aantal);
    $("s-gemiddeld").textContent = getal(s.gemiddeld, 1);
    $("s-reeks").textContent = getal(s.reeks);
    $("s-beste").textContent = getal(s.beste);

    const hoogste = Math.max(1, ...s.verdeling);
    $("verdeling").replaceChildren(...s.verdeling.map((n, i) => {
      const r = element("div", "balk");
      const balk = element("i");
      balk.style.width = `${(100 * n) / hoogste}%`;
      r.append(element("span", "", i === 6 ? "6+" : String(i)), balk, element("span", "", getal(n)));
      return r;
    }));

    const rijen = Object.entries(profiel.dagen).filter(([, d]) => d.woorden.length)
      .sort().reverse().slice(0, 30);
    if (!rijen.length) {
      $("historie").replaceChildren(element("p", "", t("nog_niets")));
    } else {
      const tabel = element("table");
      const kop = element("tr");
      ["datum", "woorden", "zetten", "optimum"].forEach((k) => kop.append(element("th", "", t(k))));
      tabel.append(kop);
      for (const [datum, d] of rijen) {
        const r = element("tr");
        [korteDatum(datum), `${d.start} → ${d.eind}`.toUpperCase(),
          d.klaar ? d.woorden.length : "–", d.klaar ? d.optimum : "–"]
          .forEach((waarde) => r.append(element("td", "", waarde)));
        tabel.append(r);
      }
      $("historie").replaceChildren(tabel);
    }

    $("resultaat").hidden = !dag.klaar;
    if (dag.klaar) {
      const meer = dag.woorden.length - dag.optimum;
      $("mijn-zetten").textContent = getal(dag.woorden.length);
      $("optimum").textContent = getal(dag.optimum);
      $("oordeel").textContent = meer <= 0 ? t("precies")
        : meer === 1 ? t("extra_1") : t("extra_n", { n: meer });
      tikAf();
    }
  }

  // ---------- tijd en puzzel ----------

  // Datum en tijd in Nederland, waar ook de speler zit.
  function amsterdam() {
    const d = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam", hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date()).map((deel) => [deel.type, deel.value]));
    return { datum: `${d.year}-${d.month}-${d.day}`,
      seconden: d.hour * 3600 + d.minute * 60 + Number(d.second) };
  }

  function schuif(iso, dagen) {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dagen);
    return d.toISOString().slice(0, 10);
  }

  const dagErvoor = (iso) => schuif(iso, -1);

  async function haalPuzzel() {
    const nu = amsterdam();
    const datum = schuif(nu.datum, TESTDAG || 0);
    if (BRON === "server") {
      const extra = TESTDAG === null ? "" : `&datum=${datum}`;
      return haal(`api/vandaag?taal=${TAAL}${extra}`, "json");
    }
    const reeks = await haal(`puzzels/${TAAL}.json`, "json");
    const p = reeks.find((x) => x.datum === datum);
    if (!p) throw new Error(`geen puzzel voor ${datum}`);
    return { datum, nr: p.nr, start: p.start, eind: p.eind, optimum: p.optimum,
      gisteren: reeks.find((x) => x.datum === dagErvoor(datum)) || null,
      seconden_tot_nieuw: 86400 - nu.seconden };
  }

  function toonTestbalk() {
    if (TESTDAG === null) return;
    const ga = (n) => {
      const q = new URLSearchParams(location.search);
      q.set("test", n);
      location.search = q;
    };
    $("testbalk").hidden = false;
    document.querySelectorAll("#testbalk [data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
    $("test-vorige").addEventListener("click", () => ga(TESTDAG - 1));
    $("test-volgende").addEventListener("click", () => ga(TESTDAG + 1));
    $("test-wis").addEventListener("click", () => {
      try { localStorage.removeItem(SLEUTEL); } catch (_) { /* niets om te wissen */ }
      ga(0);
    });
  }

  function secondenTeGaan() {
    return Math.max(0, puzzel.seconden_tot_nieuw - Math.floor((performance.now() - geopendOm) / 1000));
  }

  function tikAf() {
    const s = secondenTeGaan();
    const tijd = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map((n) => String(n).padStart(2, "0")).join(":");
    $("aftellen").textContent = t("nieuw_over", { tijd });
  }

  // Staat de pagina na middernacht nog open, haal dan de nieuwe puzzel op.
  async function controleerDag() {
    if (document.visibilityState !== "visible") return;
    try {
      const nu = await haalPuzzel();
      if (nu.datum !== puzzel.datum) location.reload();
    } catch (_) { /* geen verbinding: later opnieuw */ }
  }

  // ---------- vensters ----------

  function route(houder, lijst) {
    houder.replaceChildren(...lijst.map((woord, i) => {
      const r = rij(woord, { vorige: i ? lijst[i - 1] : undefined });
      r.firstChild.remove();      // geen label in deze compacte weergave
      return r;
    }));
  }

  function open(id) {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    if (id === "stand") {
      dag = haalDag();
      tekenStand();
    }
    $(id).showModal();
  }

  function vulTeksten() {
    document.documentElement.lang = TAAL;
    document.title = taal.naam;
    $("naam").textContent = taal.naam;
    document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
    $("puzzelregel").textContent = t("puzzel", { nr: puzzel.nr, datum: korteDatum(puzzel.datum) });
    route($("voorbeeld"), taal.voorbeeld);

    const g = puzzel.gisteren;
    $("gisteren-uitleg").textContent = g ? t("gisteren_uitleg", { n: g.optimum }) : t("gisteren_geen");
    if (g) route($("gisteren-route"), g.route);
  }

  async function haal(url, soort) {
    const antwoord = await fetch(url, { cache: "no-store" });
    if (!antwoord.ok) throw new Error(`${url}: ${antwoord.status}`);
    return antwoord[soort]();
  }

  async function begin() {
    taal = await haal(`talen/${TAAL}.json`, "json");
    toonTestbalk();   // eerst, zodat je ook terug kunt als een testdag geen puzzel heeft
    const [vandaag, lijst] = await Promise.all([
      haalPuzzel(),
      haal(`talen/${TAAL}/woorden.txt`, "text"),
    ]);
    puzzel = vandaag;
    geopendOm = performance.now();
    woorden = new Set(lijst.split("\n").filter(Boolean));
    profiel = laadProfiel();
    dag = haalDag();

    vulTeksten();
    bouwToetsenbord();
    document.querySelectorAll("[data-open]").forEach((knop) =>
      knop.addEventListener("click", () => { knop.blur(); open(knop.dataset.open); }));
    teken();

    if (!profiel.uitlegGezien) {
      profiel.uitlegGezien = true;
      bewaar();
      open("uitleg");
    }

    setInterval(() => {
      if ($("stand").open && dag.klaar) tikAf();
      if (secondenTeGaan() === 0) controleerDag();
    }, 1000);
    document.addEventListener("visibilitychange", controleerDag);
  }

  begin().catch((fout) => {
    console.error(fout);
    meld(taal ? t("laden_mislukt") : "Het spel kon niet worden geladen. Probeer het later opnieuw.");
  });
})();
