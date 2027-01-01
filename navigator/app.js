// Браузердегі App: android/…/Engine.java, Nav.java, Drive.java логикасының JS нұсқасы. Қолданба ішінде App бұрыннан бар, бұл файл іске қосылмайды.
if (!window.App) (() => {
  const R = Math.PI / 180, hav = (a, b, c, d) => 12742000 * Math.asin(Math.sqrt(Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2));
  const bear = (a, b, c, d) => Math.atan2(Math.sin((d - b) * R) * Math.cos(c * R), Math.cos(a * R) * Math.sin(c * R) - Math.sin(a * R) * Math.cos(c * R) * Math.cos((d - b) * R)) / R;
  const get = (k, d) => { try { return localStorage.getItem('o_' + k) ?? d; } catch { return mem[k] ?? d; } }, mem = {}, put = (k, v) => { mem[k] = v; try { localStorage.setItem('o_' + k, v); } catch {} };
  let DEF = [['Монтайтас – Қазығұрт', 29.84, 88], ['Қазығұрт – Атамекен', 31.66, 0], ['Жібек жолы – Ақшолақ', 21.892, 0], ['Ақшолақ – Луговое', 72.458, 0], ['Луговое – Ақтоған', 28.485, 0], ['Ақтоған – Қайнар', 114.652, 0]].map(([n, len, lim]) => ({ n, len, lim }));
  const NEAR = 150, HIT = 80, REARM = 500;

  class Engine {
    constructor(say) { Object.assign(this, { say, secs: [], act: -1, from: 0, now: 0, odo: 0, has: false, hasHead: false, head: 0, speed: 0, el: 0, d: 0, avg: 0, adv: 0, wait: 0, over: false, rest: false, result: '', rover: false, began: 0 }); }
    set(list) {
      const keep = this.act >= 0 && list[this.act]?.n === this.secs[this.act].n;
      this.secs = list.map(s => ({ ...s, end: [s.a || null, s.b || null], min: [1e9, 1e9], t: [0, 0], o: [0, 0], armed: [true, true] }));
      if (this.has) this.secs.forEach(s => s.end.forEach((p, e) => { if (p && hav(this.lat, this.lon, p[0], p[1]) < NEAR) s.armed[e] = false; })); if (!keep) this.act = -1;
    }
    fix(la, lo, spd, acc, t) {
      if (acc > 60 || this.has && t <= this.now) return;
      if (this.has) {
        // Тұрған кездегі GPS секіруін жүріс деп санамау: орын нақты жылжығанша бұрынғы нүктеде қалады
        const far = hav(this.lat, this.lon, la, lo), dt = (t - this.held) / 1000, known = spd != null && spd >= 0, gate = Math.max(12, Math.min(acc, 40));
        const go = known ? spd > 4 || spd > (this.walk ? .5 : 1.2) && (this.mov || far > gate) || far > Math.max(40, acc * 2) : this.drift(la, lo, acc, t);
        if (!go) { if (known || t - this.held > 4000) { this.mov = false; this.speed = 0; } this.now = t; this.update(); return; }
        if (!known) spd = far / dt; if (!this.began) this.began = this.held; this.mov = true; this.odo += known && dt <= 3 ? spd * dt : far;
      } else this.hl = [la, lo];
      this.held = t;
      this.now = t; this.lat = la; this.lon = lo; this.has = true; this.speed = Math.max(0, spd || 0) * 3.6;
      if (hav(...this.hl, la, lo) > (this.walk ? 10 : 25)) { this.head = bear(...this.hl, la, lo); this.hasHead = true; this.hl = [la, lo]; }
      const hits = [];
      this.secs.forEach((s, i) => s.end.forEach((p, e) => {
        if (!p) return; const x = hav(la, lo, p[0], p[1]);
        if (!s.armed[e]) { if (x > REARM) { s.armed[e] = true; s.min[e] = 1e9; } return; }
        if (x < NEAR && x < s.min[e]) { s.min[e] = x; s.t[e] = t; s.o[e] = this.odo; }
        else if (s.min[e] < 1e9 && (x > s.min[e] + 25 || x >= NEAR)) { if (s.min[e] <= HIT) { s.armed[e] = false; hits.push([i, e, s.t[e], s.o[e]]); } s.min[e] = 1e9; }
      }));
      for (const [i, e, a, o] of hits) if (i === this.act && e !== this.from) this.finish(a, o);
      for (const [i, e, a, o] of hits) if (this.act < 0 && this.towards(i, e)) this.start(i, e, a, o);
      this.update();
    }
    // Жылдамдық берілмесе (үй іші, желі бойынша орын): соңғы 8 с пен одан бұрынғы 8 с орташа нүктелері анық алшақтаса ғана жүріс
    drift(la, lo, acc, t) {
      const w = this.win ||= []; w.push([la, lo, t]); while (w.length && t - w[0][2] > 16000) w.shift(); const a = w.filter(x => t - x[2] > 8000), b = w.filter(x => t - x[2] <= 8000); if (a.length < 2 || b.length < 2) return false;
      const m = (l, k) => l.reduce((s, x) => s + x[k], 0) / l.length; return hav(m(a, 0), m(a, 1), m(b, 0), m(b, 1)) > Math.max(25, acc * 1.6);
    }
    towards(i, e) { const a = this.secs[i].end[e], b = this.secs[i].end[1 - e]; if (!b || !this.hasHead) return true; let x = Math.abs(bear(...a, ...b) - this.head) % 360; if (x > 180) x = 360 - x; return x < 100; }
    start(i, e, t, o) { Object.assign(this, { act: i, from: e, t0: t, odo0: o, over: false, rest: false, endSaid: false, last: t }); const l = this.secs[i].lim; this.say(l > 0 ? `Орташа жылдамдық аймағы басталды, шек ${l}.` : 'Орташа жылдамдық аймағы басталды.'); }
    finish(t, o) {
      const s = this.secs[this.act]; if (!(s.len > 0)) s.len = Math.round((o - this.odo0) / 10) / 100;
      this.avg = s.len / Math.max(1, (t - this.t0) / 1000) * 3600; this.rover = s.lim > 0 && this.avg > s.lim; this.result = s.n + ': ' + this.avg.toFixed(1).replace('.', ',') + ' км/сағ'; this.act = -1; this.over = false;
      this.say(`Аймақ аяқталды, орташа жылдамдық ${this.rover ? Math.ceil(this.avg) : Math.round(this.avg)}${this.rover ? ', шектен асты.' : '.'}`, '', false, s.lim > 0 ? '' : 'Аймақ аяқталды.');
    }
    update() {
      if (this.act < 0) return; const s = this.secs[this.act], raw = (this.odo - this.odo0) / 1000;
      if (s.len > 0 && raw > s.len * 1.25 + 3 || this.now - this.t0 > 144e5) { this.act = -1; this.over = false; this.say('Орташа жылдамдық аймағынан шықтыңыз.'); return; }
      this.el = (this.now - this.t0) / 1000; this.d = s.len > 0 ? Math.min(raw, s.len) : raw; const left = s.len > 0 ? s.len - this.d : 0; this.avg = this.el > 5 ? this.d / this.el * 3600 : this.speed;
      if (this.el < 60) { this.adv = s.lim; return; } const q = this.now - this.last;
      if (!(s.lim > 0) || !(s.len > 0)) { this.adv = s.lim; this.over = s.lim > 0 && this.avg > s.lim; if (this.over && q > 6e4) { this.last = this.now; this.say(`Баяулаңыз, жылдамдықты ${s.lim} километрден асырмаңыз.`); } return; }
      const goal = s.lim - 1, tl = s.len / goal * 3600 - this.el, need = tl > 0 ? left / tl * 3600 : 1e9; this.adv = Math.min(s.lim, Math.floor(need));
      const was = this.over; this.over = this.avg > (was ? s.lim - .5 : s.lim); this.rest = this.over && left > .05 && need < 60; this.wait = this.rest ? tl - left / goal * 3600 : 0;
      const slow = this.over && this.speed <= this.adv + 1, end = !this.endSaid && left < 2 && left > .3; if (left <= .3) { this.adv = s.lim; this.rest = false; return; }
      const back = was && !this.over; if (!(end && this.over || back || this.over && (!was || !slow && q > (this.rest ? 12e4 : 9e4)))) { if (end) this.endSaid = true; return; }
      if (q < 15000 && !end) { if (!was && this.over) this.over = false; return; } if (end) this.endSaid = true; this.last = this.now;
      if (back) return this.say('Орташа жылдамдық қалыпты.');
      this.say(this.rest ? `Орташа жылдамдық асып кетті, жол жиегінде емес, демалыс орнында ${Math.max(1, Math.ceil(this.wait / 60))} минут кідіріңіз.` : `Баяулаңыз, жылдамдықты ${this.adv} километрден асырмаңыз.`);
    }
    mark(i, e) { if (!this.has || !this.secs[i]) return false; const s = this.secs[i]; s.end[e] = [this.lat, this.lon]; s.armed[e] = false; s.min[e] = 1e9; if (this.act === i && this.from !== e) this.finish(this.now, this.odo); else { this.act = -1; this.start(i, e, this.now, this.odo); } return true; }
    dump() { return this.secs.map(s => ({ n: s.n, len: s.len, lim: s.lim, ...(s.end[0] && { a: s.end[0] }), ...(s.end[1] && { b: s.end[1] }) })); }
    near() { let m = -1; if (this.has) this.secs.forEach(s => s.end.forEach(p => { if (p) { const x = hav(this.lat, this.lon, p[0], p[1]) / 1000; if (m < 0 || x < m) m = x; } })); return m; }
    trip() { const s = (this.now - this.began) / 1000; return this.began && s >= 10 ? this.odo / s * 3.6 : -1; }
  }

  const KN = ['', 'бірінші', 'екінші', 'үшінші', 'төртінші', 'бесінші'], cap = s => s[0].toUpperCase() + s.slice(1);
  const kk = s => { if (s.type === 'arrive') return 'межелі жерге жетесіз'; if (s.type === 'rotary' || s.type === 'roundabout') return s.exit > 0 && s.exit < 6 ? `айналма жолда ${KN[s.exit]} шығудан шығыңыз` : 'айналма жолға кіріңіз'; if (s.mod === 'uturn') return 'кері бұрылыңыз'; if (s.mod === 'straight') return 'тура жүріңіз'; const d = s.mod.endsWith('left') ? 'солға' : 'оңға'; return d + (s.mod.startsWith('slight') || s.type === 'fork' || s.type === 'merge' ? ' қарай ұстаңыз' : s.mod.startsWith('sharp') ? ' күрт бұрылыңыз' : ' бұрылыңыз'); };
  const dist = m => m < 950 ? Math.max(50, Math.round(m / 50) * 50) + ' метрден кейін' : Math.round(m / 1000) + ' километрден кейін';
  class Nav {
    constructor(j, say, walk) {
      this.walk = walk; if (j.code !== 'Ok') throw new Error(j.code); const r = j.routes[0]; this.p = r.geometry.coordinates; this.say = say; this.dur = r.duration; this.cum = [0]; for (let i = 1; i < this.p.length; i++) this.cum.push(this.cum[i - 1] + hav(this.p[i - 1][1], this.p[i - 1][0], this.p[i][1], this.p[i][0]));
      this.total = this.cum.at(-1); this.steps = []; let sum = 0; for (const l of r.legs) for (const x of l.steps) { const t = x.maneuver.type, mod = x.maneuver.modifier || '', st = !mod || mod === 'straight', round = /^(rot|roundabout)/.test(t); this.steps.push({ at: sum / Math.max(1, r.distance) * this.total, type: t, mod, exit: x.maneuver.exit || 0, name: x.name || x.ref || '', said: 0, quiet: t === 'depart' || t === 'notification' || t.startsWith('exit ') || t === 'new name' || st && !round && t !== 'arrive' }); sum += x.distance; }
      this.seg = 0; this.miss = 0; this.along = 0;
    }
    // Жол салынғанда «жол салынды» демей, бірден алғашқы бұрылысты айтады
    first() { const s = this.next(); if (!s || this.arrived || this.lost || s.said) return; const m = s.at - this.along; if (m > 2500) return; s.said = m <= 500 ? 2 : 1; this.say(dist(m) + ' ' + kk(s) + '.', s.type === 'arrive' ? '' : s.name); }
    dir() { const a = this.p[this.seg], b = this.p[Math.min(this.p.length - 1, this.seg + 1)]; return bear(a[1], a[0], b[1], b[0]); }
    next() { return this.steps.find(s => !s.quiet && s.at > this.along - 5); } left() { return Math.max(0, this.total - this.along); }
    scan(y, x, a, b, best) { const kx = 111194.9 * Math.cos(y * R), ky = 111194.9; for (let i = Math.max(0, a); i < Math.min(this.p.length - 1, b); i++) { const [p, q] = [this.p[i], this.p[i + 1]], ax = (p[0] - x) * kx, ay = (p[1] - y) * ky, dx = (q[0] - p[0]) * kx, dy = (q[1] - p[1]) * ky, z = dx * dx + dy * dy, f = z ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / z)) : 0, d = Math.hypot(ax + f * dx, ay + f * dy); if (d < best.d - 1e-6) best = { d, i, a: this.cum[i] + f * (this.cum[i + 1] - this.cum[i]) }; } return best; }
    fix(y, x, acc, v) {
      if (this.arrived) return; let e = this.seg; while (e < this.p.length - 1 && this.cum[e] < this.along + 400 + v * 3) e++;
      const tol = Math.max(45, acc * 1.5); let b = this.scan(y, x, this.seg - 3, e + 1, { d: 1e9 }); if (b.d > tol) b = this.scan(y, x, 0, this.p.length, b); if (b.d > tol) { if (++this.miss >= 5 && v > (this.walk ? 1.5 : 4)) this.lost = true; return; }
      this.miss = 0; this.seg = b.i; this.along = b.a; if (this.left() < (this.walk ? 15 : 35)) { this.arrived = true; this.say('Межелі жерге жеттіңіз.'); return; }
      const s = this.next(); if (!s) return; const m = s.at - this.along, F = v > 70, mid = F ? 500 : 220, W = this.walk > 1 ? 2 : 1, lvl = this.walk ? m <= 15 * W ? 3 : m <= 110 * W ? 2 : 0 : m <= (F ? 130 : 45) ? 3 : m <= mid ? 2 : m <= (F ? 2100 : 550) ? 1 : 0; if (lvl <= s.said || s.type === 'arrive' && lvl === 3) return;
      const soon = s.said === 1 && lvl === 2 && m < 60; s.said = lvl === 1 && m < mid * 1.6 ? 2 : lvl; if (soon) return;
      this.say(lvl === 3 ? cap(kk(s)) + '.' : dist(m) + ' ' + kk(s) + '.', s.type === 'arrive' ? '' : s.name);
    }
  }

  // --- дауыс: жазылған сөйлемдер, WebAudio арқылы
  let ac, gain, tail = 0; const cache = new Map(), hash = s => { let x = 0; for (const c of s.toLowerCase()) x = Math.imul(31, x) + c.charCodeAt(0) | 0; return (x >>> 0).toString(16); };
  const unlock = () => { try { ac ||= new (window.AudioContext || webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} };
  const load = k => { if (!cache.has(k)) cache.set(k, fetch('v/i/' + k + '.ogg').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).catch(() => { cache.delete(k); return null; })); if (cache.size > 60) cache.delete(cache.keys().next().value); return cache.get(k); };
  const phone = t => { try { const V = speechSynthesis.getVoices(), v = V.find(x => /^kk/i.test(x.lang)); if (!v) return false; const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; speechSynthesis.speak(u); return true; } catch { return false; } };
  // Экранда толық сөйлем, ал айтылатыны – ISSAI дауысымен жазылған 161 сөйлемнің жақыны. Жылдамдық төмен, кідіріс жоғары қарай дөңгелектеледі
  const down = (n, l) => l.filter(x => x <= n).at(-1), up = (n, l) => l.find(x => x >= n) ?? l.at(-1);
  const clip = t => t
    .replace(/, шек (\d+)\.$/, (a, n) => n == 88 || n >= 40 && n <= 140 && n % 10 === 0 ? a : '.')
    .replace(/жылдамдықты (\d+) кило/, (a, n) => `жылдамдықты ${down(+n, [40, 50, 60, 65, 70, 75, 80, 85, 88, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140]) ?? n} кило`)
    .replace(/^(Аймақ аяқталды, орташа жылдамдық) \d+(, шектен асты)?\.$/, (a, b, c) => b + (c ? ' шектен асты.' : ' қалыпты.'))
    .replace(/кетті, жол жиегінде емес, демалыс орнында (\d+)/, (a, n) => `кетті, демалыс орнында ${up(+n, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30])}`)
    .replace(/^(\d+) метрден/, (a, n) => (n < 175 ? 100 : n < 275 ? 200 : n < 400 ? 300 : n < 800 ? 500 : '1 кило') + (n < 800 ? ' метрден' : 'метрден'))
    .replace(/^(\d+) километрден/, (a, n) => Math.min(2, n) + ' километрден');
  async function voice(t, extra, force, c) {
    st.said = t; const m = get('u_voice', ''); if (m === 'off' && !force) return; if (m === 'phone' && !force && phone(t + (extra ? ' ' + extra + '.' : ''))) return;
    unlock(); if (!ac) return; const b = await load(hash(c || clip(t))); if (!b) { phone(t); return; } if (tail - ac.currentTime > 6) return;
    const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); const at = Math.max(ac.currentTime + .03, tail); s.start(at); tail = at + b.duration + .15;
  }

  // --- қызмет
  const st = { run: false, demo: false, said: '', acc: -1, last: 0, geo: '[]', geoVer: 0, want: null, name: '', err: '', loading: false, again: 0 };
  let eng = null, nav = null, watch = null, sim = null, lock = null, ver = 0, did = 0;
  const secs = () => { try { const l = JSON.parse(get('secs', '')); if (Array.isArray(l)) return l; } catch {} return DEF; };
  const keep = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.run) { keep(); unlock(); } });
  function guide(acc) {
    if (st.demo) return; const t = Date.now(), fresh = did !== ver; if (!st.want) { if (nav || st.geo !== '[]') { nav = null; st.geo = '[]'; st.geoVer++; } st.err = ''; did = ver; return; }
    while (st.via?.length && eng.has && hav(eng.lat, eng.lon, st.via[0][1], st.via[0][0]) < 70) st.via.shift();
    if (nav && !fresh) { nav.fix(eng.lat, eng.lon, acc, eng.speed); if (nav.arrived) { st.want = null; ver++; } }
    if (st.loading || t < st.again && !fresh || !(fresh || !nav || nav.lost)) return; route(!fresh && !!nav);
  }
  const gait = () => ({ foot: 1, bike: 2, scooter: 2 })[get('u_mode', 'car')] || 0, xy = (a, b) => a.toFixed(6) + ',' + b.toFixed(6);
  const road = (w, q) => (window.API && window.OWN_ROUTE !== false ? `${API}/route/${w > 1 ? 'bike' : w ? 'foot' : 'car'}/` : w ? `https://routing.openstreetmap.de/routed-${w > 1 ? 'bike/route/v1/bike' : 'foot/route/v1/foot'}/` : 'https://router.project-osrm.org/route/v1/driving/') + q;
  async function route(re) {
    const mine = did = ver, w = st.want, walk = gait(); eng.walk = walk; st.loading = true; st.again = Date.now() + 15000; const pts = [[eng.lon, eng.lat], ...(st.via || []), [w[1], w[0]]], base = road(walk, `${pts.map(x => xy(...x)).join(';')}?overview=full&geometries=geojson&steps=true`), ask = async u => { const r = await fetch(u); return r.json(); };
    let n = null, err = ''; try { let j = null; if (eng.hasHead && eng.speed > 20) { j = await ask(base + '&bearings=' + (Math.round(eng.head) % 360 + 360) % 360 + ',60' + ';'.repeat(pts.length - 1)).catch(() => null); if (j?.code !== 'Ok') j = null; } j ||= await ask(base); if (j.code === 'NoRoute' || j.code === 'NoSegment') err = 'Бұл жерге жол табылмады'; else { n = new Nav(j, voice, walk); if (get('u_mode') === 'scooter') n.dur = n.total / 4.2; } } catch { err = 'Жол салынбады, интернетті тексеріңіз'; }
    st.loading = false; if (mine !== ver || !st.run) return; st.err = err; if (!n) return; nav = n; st.geo = JSON.stringify(n.p); st.geoVer++; n.fix(eng.lat, eng.lon, 20, eng.speed); n.first();
  }
  function stop() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; clearInterval(sim); sim = null; st.run = st.demo = false; st.last = 0; nav = null; st.geo = '[]'; st.geoVer++; st.want = null; ver++; lock?.release?.().catch(() => {}); lock = null; }
  // Дәлдігі нашар орын (ноутбук, үй іші): жол салуға жарайды, бірақ жылдамдық пен қақпа есебіне қосылмайды
  let rough = null; function place0(q) { if (!(q.acc < 5000)) return; const k = eng.secs; eng.secs = []; eng.has = false; eng.fix(q.la, q.lo, 0, 60, Date.now()); eng.secs = k; st.coarse = true; st.acc = q.acc; }
  function start(demo) {
    const w = st.want, nm = st.name, vi = st.via; stop(); st.want = w; st.name = nm; st.via = vi; unlock(); eng = new Engine(voice); st.run = true; st.coarse = false; st.demo = demo; st.said = ''; st.acc = -1; keep();
    if (demo) { // 1 секунд = 20 секунд жол
      eng.set([{ n: 'Сынақ – Жол', len: 29.84, lim: 88, a: [42, 69.5], b: [42 + 29840 / 111194.9, 69.5] }]); let y = 41.996, t = 1e6;
      sim = setInterval(() => { for (let k = 0; k < 5; k++) { const v = (eng.act >= 0 && eng.el > 480 ? Math.max(60, eng.adv - 1) : 104) / 3.6; y += v / 111194.9; t += 1000; eng.fix(y, 69.5, v, 5, t); } st.last = Date.now(); st.acc = 5; if (y > 42.2735) { clearInterval(sim); setTimeout(() => { if (st.demo) stop(); }, 8000); } }, 250); return;
    }
    eng.walk = st.want ? gait() : 0; eng.set(eng.walk ? [] : secs()); if (!navigator.geolocation) { stop(); window.denied(); return; }
    if (rough && Date.now() - rough.at < 12e4) { place0(rough); guide(rough.acc); }
    watch = navigator.geolocation.watchPosition(p => { const c = p.coords; st.last = Date.now(); st.acc = c.accuracy; rough = { la: c.latitude, lo: c.longitude, acc: c.accuracy, at: Date.now() };
      if (c.accuracy > 60 && (!eng.has || st.coarse)) place0(rough); else { if (st.coarse && c.accuracy <= 60) { eng.has = false; st.coarse = false; } eng.fix(c.latitude, c.longitude, c.speed, c.accuracy, p.timestamp); }
      guide(c.accuracy); }, e => { if (e.code === 1) { stop(); window.denied(); } }, { enableHighAccuracy: true, maximumAge: 0 });
  }
  // Тұрған жерде GPS жаңа нүкте жібермеуі мүмкін: салынбай қалған жолды соңғы орыннан қайта сұрайды
  setInterval(() => { if (st.run && !st.demo && st.want && eng?.has && !st.loading && (!nav || did !== ver)) guide(st.acc > 0 ? st.acc : 20); }, 1500);
  document.addEventListener('pointerdown', unlock);
  window.App = {
    start, stop, state() {
      if (!st.run) return '{"run":false}'; const e = eng, a = e.act >= 0, s = a ? e.secs[e.act] : null; let n = null;
      if (st.want && !st.demo) { n = { via: st.via, name: st.name, lat: st.want[0], lon: st.want[1], err: st.err, loading: st.loading, ready: !!nav && !nav.lost }; if (nav) { const q = nav.next(); n.left = nav.left() / 1000; n.min = nav.dur / 60 * nav.left() / Math.max(1, nav.total); if (q) Object.assign(n, { txt: cap(kk(q)), way: q.name, mod: q.type === 'arrive' ? 'arrive' : q.type.startsWith('ro') ? 'round' : q.mod, m: Math.max(0, q.at - nav.along) }); } }
      return JSON.stringify({ run: true, demo: st.demo, walk: eng.walk || 0, gps: st.last > 0 && Date.now() - st.last < (e.speed < 5 ? 90000 : 8000), acc: st.acc, speed: e.speed, act: e.act, from: e.from, name: a ? s.n : '', len: a ? s.len : 0, lim: a ? s.lim : 0, avg: e.avg, el: e.el, d: e.d, adv: e.adv, over: e.over, rest: e.rest, wait: e.wait, said: st.said, result: e.result, rover: e.rover, near: e.near(), lat: e.lat, lon: e.lon, head: !e.hasHead && nav ? nav.dir() : e.head, has: e.has, reps: [], trip: e.trip(), nav: n, geoVer: st.geoVer });
    },
    secs: () => JSON.stringify(secs()), save(j) { put('secs', j); if (st.run && !st.demo && !eng.walk) eng.set(JSON.parse(j)); return true; },
    mark(i, e) { if (!st.run || st.demo || Date.now() - st.last > 5000 || st.acc > 60 || !eng.mark(i, e)) return false; put('secs', JSON.stringify(eng.dump())); return true; },
    go(la, lo, n, via) { st.via = via || []; st.want = [la, lo]; st.name = n; ver++; if (!st.run || st.demo) start(false); else { eng.walk = gait(); eng.set(eng.walk ? [] : secs()); if (eng.has) guide(st.acc > 0 ? st.acc : 20); } }, cancel() { st.want = null; ver++; if (st.run && !st.demo) { eng.walk = 0; eng.set(secs()); if (eng.has) guide(20); } }, geo: () => st.geo,
    // at = [бойлық, ендік] берілсе, тек сол қала төңірегінен (шамамен 35 км) іздейді; табылмаса, барлық жерден
    async find(q, at) {
      const mine = this.fid = (this.fid || 0) + 1, e = encodeURIComponent(q), ask = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }, wait = t => new Promise(r => setTimeout(r, t));
      const box = at && [at[0] - .5, at[1] - .32, at[0] + .5, at[1] + .32].map(x => x.toFixed(4)).join(',');
      const nom = b => ask('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&accept-language=kk,ru&countrycodes=kz,uz,kg,ru' + (b ? `&bounded=1&viewbox=${b}` : '') + '&q=' + e);
      const pho = async b => (await ask('https://photon.komoot.io/api/?limit=10&bbox=' + (b || '46,39,88,56') + (at ? `&lat=${at[1].toFixed(2)}&lon=${at[0].toFixed(2)}` : '&lat=48&lon=67') + '&q=' + e)).features.map(f => { const a = f.properties; return { name: a.name || '', address: { road: a.street, house_number: a.housenumber, city: a.city || a.county, state: a.state }, display_name: [a.name || a.street || q, a.city, a.county, a.state, a.country].filter((x, k, l) => x && l.indexOf(x) === k).join(', '), type: a.osm_value, osm_type: a.osm_type, osm_id: a.osm_id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }; });
      const get1 = async b => { try { return await nom(b); } catch { return pho(b); } };
      try {
        let l = await get1(box), all = !box; if (box && !l.length) { await wait(1100); if (mine !== this.fid) return; l = await get1(''); all = true; }
        if (mine === this.fid) found(l, all ? (box ? 'far' : 'all') : 'near');
      } catch { if (mine === this.fid) found(null); }
    },
    // Картадағы нысанның OSM нөмірі болса, дәл соның деректері; аты сәйкеспесе, нүкте бойынша іздеу
    // Таңдалған жерге машинамен және жаяу: [минут, км] не null
    defs(l) { DEF = l; if (st.run && !st.demo && !eng.walk) eng.set(secs()); },
    async plan(pts, mode, full) { const w = { foot: 1, bike: 2, scooter: 2 }[mode] || 0; try { const r = await fetch(road(w, pts.map(x => xy(...x)).join(';') + (full ? '?overview=full&geometries=geojson' : '?overview=false'))), j = await r.json(), q = j.code === 'Ok' && j.routes[0]; return q ? { min: (mode === 'scooter' ? q.distance / 4.2 : q.duration) / 60, km: q.distance / 1000, geo: q.geometry?.coordinates } : null; } catch { return null; } },
    async eta(a, b, mode) { const r = await this.plan([a, b], mode); return r && [r.min, r.km]; },
    async addr(la, lo) { try { const a = (await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=kk,ru&lat=${la.toFixed(6)}&lon=${lo.toFixed(6)}`)).json()).address || {}; return [a.road, a.house_number].filter(Boolean).join(', ') || a.suburb || a.city || a.village || ''; } catch { return ''; } },
    // Тегін фото (Wikimedia Commons): нысанның өз суреті, болмаса 70 м маңайда түсірілгендер
    async photos(la, lo, t = {}) {
      const api = async (h, q) => { for (let n = 0; ; n++) { const j = await (await fetch(`https://${h}/w/api.php?format=json&origin=*&${q}`)).json(); if (!/busy/.test(j.error?.code || '') || n > 1) return j; await new Promise(r => setTimeout(r, 1500)); } }, info = '&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=640&iiextmetadatafilter=Artist|LicenseShortName';
      const txt = h => new DOMParser().parseFromString(h || '', 'text/html').body.textContent.trim().slice(0, 60), out = j => Object.values(j.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map(x => ({ i: x.imageinfo?.[0], t: x.title })).filter(x => x.i && /jpe?g|png|webp/.test(x.i.mime) && /^https:\/\/[a-z]+\.wikimedia\.org\//.test(x.i.thumburl || '')).map(x => ({ src: x.i.thumburl, page: x.i.descriptionurl, by: [txt(x.i.extmetadata?.Artist?.value), txt(x.i.extmetadata?.LicenseShortName?.value)].filter(Boolean).join(', ') }));
      const files = async l => l.length ? out(await api('commons.wikimedia.org', 'action=query&titles=' + encodeURIComponent(l.join('|')) + info)) : [];
      try {
        let f = []; const own = [t.wikimedia_commons, t.image].map(x => /File:([^?#]+)/.exec(decodeURIComponent(x || ''))?.[0]).filter(Boolean);
        if (!own.length && /^Q\d+$/.test(t.wikidata || '')) { const j = await api('www.wikidata.org', 'action=wbgetclaims&property=P18&entity=' + t.wikidata); (j.claims?.P18 || []).slice(0, 3).forEach(c => { const v = c.mainsnak?.datavalue?.value; if (v) own.push('File:' + v); }); }
        f = await files(own); if (f.length) return { own: true, l: f };
        return { own: false, l: out(await api('commons.wikimedia.org', `action=query&generator=geosearch&ggscoord=${la.toFixed(5)}|${lo.toFixed(5)}&ggsradius=70&ggsnamespace=6&ggslimit=8` + info)) };
      } catch { return { own: false, l: [] }; }
    },
    async place(la, lo, id, name, isNamed) {
      const B = 'https://nominatim.openstreetmap.org/', Q = 'format=jsonv2&addressdetails=1&extratags=1&namedetails=1&accept-language=kk,ru', ask = async u => { const r = await fetch(B + u); return r.ok ? r.json() : null; };
      const fit = x => x && [x.name, ...Object.values(x.namedetails || {})].some(v => same(v, name));
      try { if (/^[NWR]\d+$/.test(id)) { const x = (await ask(`lookup?${Q}&osm_ids=${id}`))?.[0]; if (fit(x) || x && !isNamed) return named(la, lo, x); await new Promise(r => setTimeout(r, 1100)); } } catch {}
      try { named(la, lo, await ask(`reverse?${Q}&zoom=18&lat=${la.toFixed(6)}&lon=${lo.toFixed(6)}`)); } catch {}
    },
    boot() { // ашылғанда: алдымен жылдам шамалас орын, сосын дәлі
      const g = navigator.geolocation; if (!g) return; let fine = false; const ok = p => { rough = { la: p.coords.latitude, lo: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; here(p.coords.latitude, p.coords.longitude, p.coords.accuracy); };
      g.getCurrentPosition(p => { if (!fine) ok(p); }, () => {}, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
      g.getCurrentPosition(p => { fine = true; ok(p); }, e => { if (e.code === 1) denied(); }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 10000 });
    },
    locate() { navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => here(p.coords.latitude, p.coords.longitude, p.coords.accuracy), e => e.code === 1 ? denied() : here(null), { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }) : here(null); },
    pref: k => get('u_' + k, ''), setPref: (k, v) => put('u_' + k, v), sample() { voice('Баяулаңыз, жылдамдықты 80 километрден асырмаңыз.', '', true); }, server: () => '', setServer() {}, report: () => false, vote() {},
  };
  window.__t = { Engine, Nav, hash, clip };
})();
