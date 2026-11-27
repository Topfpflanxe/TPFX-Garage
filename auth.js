/* TPFX Garage – Anmeldung (Benutzername + Passwort, Supabase), Kreidetafel, Admin-Bereich
   Einrichtung: siehe supabase-setup.sql und die Schritte im Chat. */
(() => {
  // === HIER EINTRAGEN (Supabase → Project Settings → API) ===
  const SUPABASE_URL = 'https://jixristlyofoqibfkowc.supabase.co';       // z.B. https://abcdxyz.supabase.co
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppeHJpc3RseW9mb3FpYmZrb3djIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3NzYxMjMsImV4cCI6MjExMTM1MjEyM30.DhFqIsm5z1y3RM6ngiiMhoc2kkCLDfj6wPFFXABw-lg';  // "anon public" Key (der ist für den Browser gedacht)
  // ==========================================================

  // Supabase verlangt intern eine E-Mail. Wir bauen sie aus dem Benutzernamen – es wird nie eine Mail verschickt.
  const FAKE_DOMAIN = '@topfpflanxe.github.io';
  const toEmail = name => name.toLowerCase() + FAKE_DOMAIN;
  const VERSION = 'v6';

  const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l4.6 4.2L12 4l4.4 7.2L21 7l-1.8 11.2H4.8L3 7zm2.2 12.6h13.6V22H5.2v-2.4z"/></svg>';
  const crownEl = () => { const s = document.createElement('span'); s.className = 'crown'; s.innerHTML = CROWN; return s; };

  const $ = id => document.getElementById(id);
  const auth = $('auth'), form = $('authForm'), done = $('authDone');
  const nameIn = $('auName'), passIn = $('auPass'), err = $('auErr'), submit = $('auSubmit');
  const btn = $('authBtn'), list = $('chalkList'), sub = $('chalkSub'), cta = $('chalkCta');
  if (!auth || !list) return;

  const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  const ready = !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
  const sb = ready ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

  let me = null;            // { name, admin }
  let signedIn = false;     // es gibt eine Sitzung (auch wenn das Profil mal fehlt)
  let loginMode = false;    // false = Konto anlegen, true = Anmelden
  let dev = lsGet('tpfx_dev') === '1';
  let lastFocus = null;


  /* ---------- Diagnose: zeigt auf der Seite, was kaputt ist ---------- */
  const diag = document.createElement('pre');
  diag.hidden = true;
  diag.style.cssText = 'margin:0 0 12px;padding:10px 12px;max-height:240px;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#000;border:1px solid rgba(255,255,255,.18);border-radius:4px;color:#d7ff3a;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;user-select:text;-webkit-user-select:text';
  err.after(diag);

  async function diagnose(x) {
    const L = [`auth.js ${VERSION}`], tips = [];
    L.push('Supabase-Bibliothek: ' + (window.supabase ? 'geladen' : 'FEHLT'));
    if (!window.supabase) tips.push('Die Supabase-Bibliothek wurde nicht geladen. Prüf, ob index.html die neue Version ist und ob dein Netz/Adblocker cdn.jsdelivr.net blockiert.');
    L.push('URL und Key: ' + (SUPABASE_URL && SUPABASE_ANON_KEY ? 'gesetzt' : 'FEHLEN'));
    if (!(SUPABASE_URL && SUPABASE_ANON_KEY)) tips.push('Trag URL und Key oben in auth.js ein.');
    if (x) L.push(`Fehler: status=${x.status ?? '-'} code=${x.code ?? '-'} msg=${x.message || x}`);
    if (ready) {
      try {
        const r = await fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_ANON_KEY } });
        const j = await r.json();
        if (!r.ok) throw new Error(j.msg || j.message || r.status);
        L.push(`Supabase erreichbar: ja`);
        L.push(`Neue Registrierungen erlaubt: ${j.disable_signup ? 'NEIN' : 'ja'}`);
        L.push(`"Confirm email": ${j.mailer_autoconfirm ? 'aus (gut)' : 'AN – muss aus!'}`);
        if (j.disable_signup) tips.push('Supabase → Authentication → Sign In / Providers: "Allow new users to sign up" einschalten.');
        if (!j.mailer_autoconfirm) tips.push('Supabase → Authentication → Sign In / Providers → Email: "Confirm email" AUSSCHALTEN und Save.');
      } catch (e) {
        L.push('Supabase erreichbar: NEIN (' + e.message + ')');
        tips.push('Die URL stimmt vermutlich nicht oder das Projekt ist pausiert (Dashboard öffnen und "Restore" klicken).');
      }
      for (const t of ['profiles', 'settings']) {
        const { error } = await sb.from(t).select('*').limit(1);
        L.push(`Tabelle ${t}: ${error ? 'FEHLER ' + (error.code || '') + ' ' + error.message : 'ok'}`);
        if (error) tips.push(error.code === '42501' ? 'Zugriffsrechte fehlen: den GRANT-Block (Abschnitt 8 in supabase-setup.sql) im SQL Editor ausführen.' : 'Tabelle "' + t + '" fehlt: supabase-setup.sql im SQL Editor komplett ausführen (Run).');
      }
    }
    const m = String((x && x.message) || '').toLowerCase();
    if (m.includes('database error')) tips.push('Der SQL-Teil mit dem Trigger fehlt oder ist kaputt: supabase-setup.sql nochmal komplett im SQL Editor ausführen.');
    if (m.includes('invalid') && m.includes('email')) tips.push('Supabase lehnt die interne Adresse ab. Schick mir diese Diagnose.');
    if (m.includes('failed to fetch') || m.includes('networkerror')) tips.push('Keine Verbindung zu Supabase: URL prüfen (nur https://….supabase.co, ohne /rest/v1/).');
    if (tips.length) L.push('', ...[...new Set(tips)].map(t => '→ ' + t));
    return L.join('\n');
  }
  async function showDiag(x) {
    diag.hidden = false; diag.textContent = 'Prüfe …';
    try { diag.textContent = await diagnose(x); } catch (e) { diag.textContent = 'Diagnose-Fehler: ' + e.message; }
  }

  /* ---------- Tafel ---------- */
  function li(v, i) {
    const el = document.createElement('li');
    el.style.setProperty('--i', i);
    const no = document.createElement('span'); no.className = 'chalk__no'; no.textContent = String(i + 1).padStart(2, '0');
    const nm = document.createElement('span'); nm.className = 'chalk__name'; nm.textContent = v.username;
    if (v.is_admin) {
      el.classList.add('is-admin');
      const tag = document.createElement('span'); tag.className = 'chalk__tag'; tag.textContent = 'Founder';
      el.append(no, crownEl(), nm, tag);
    } else {
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'chalk__del'; del.textContent = '×';
      del.dataset.id = v.id; del.dataset.name = v.username;
      del.setAttribute('aria-label', v.username + ' entfernen');
      el.append(no, nm, del);
    }
    return el;
  }
  async function renderBoard() {
    if (!ready) { sub.textContent = 'Die Tafel wird gerade eingerichtet'; return; }
    const { data, error } = await sb.from('profiles').select('id,username,is_admin').order('created_at', { ascending: true });
    if (error) { sub.textContent = 'Die Tafel ist gerade nicht erreichbar'; return; }
    data.sort((a, b) => Number(b.is_admin) - Number(a.is_admin));
    list.replaceChildren(...data.map(li));
    sub.textContent = data.length
      ? `${data.length} ${data.length === 1 ? 'Besucher war' : 'Besucher waren'} schon hier`
      : 'Noch leer – sei der Erste';
  }

  // Admin: Konto entfernen (Rechte werden vom Server geprüft)
  list.addEventListener('click', async e => {
    const b = e.target.closest('.chalk__del');
    if (!b || !sb) return;
    if (!confirm(`„${b.dataset.name}" von der Tafel entfernen? Das Konto wird gelöscht.`)) return;
    b.disabled = true;
    const { error } = await sb.rpc('admin_delete_user', { target: b.dataset.id });
    if (error) { alert('Das hat nicht geklappt – hast du die neue SQL ausgeführt?'); b.disabled = false; return; }
    renderBoard();
  });

  /* ---------- Timer-Datum (gemeinsam, nur Admin darf ändern) ---------- */
  const TKEY = 'tpfx_target';
  const applyTarget = iso => { const ms = Date.parse(iso); if (window.poloTimer && Number.isFinite(ms)) window.poloTimer.set(ms); };
  const pad = n => String(n).padStart(2, '0');
  const toLocalInput = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fillDate = () => { if (window.poloTimer) $('devDate').value = toLocalInput(window.poloTimer.get()); };

  async function loadTarget() {
    const cached = lsGet(TKEY); if (cached) applyTarget(cached);
    if (!ready) return;
    const { data } = await sb.from('settings').select('value').eq('key', 'polo_target').maybeSingle();
    if (data && data.value) { applyTarget(data.value); lsSet(TKEY, data.value); fillDate(); }
  }
  $('devSave').addEventListener('click', async () => {
    const msg = $('devMsg'), v = $('devDate').value;
    if (!v) { msg.textContent = 'Bitte Datum und Uhrzeit wählen'; return; }
    const iso = new Date(v).toISOString();
    msg.textContent = 'Speichere …';
    const { error } = await sb.from('settings').upsert({ key: 'polo_target', value: iso });
    if (error) { msg.textContent = 'Fehler – hast du die neue SQL ausgeführt?'; return; }
    applyTarget(iso); lsSet(TKEY, iso);
    msg.textContent = 'Gespeichert ✓';
    setTimeout(() => { msg.textContent = ''; }, 3000);
  });

  /* ---------- Drei-Punkte-Menü / Entwickleransicht ---------- */
  const devWrap = $('devWrap'), devBtn = $('devBtn'), devMenu = $('devMenu'), devToggle = $('devToggle');
  const menu = open => { devMenu.hidden = !open; devBtn.setAttribute('aria-expanded', String(open)); };
  devBtn.addEventListener('click', () => menu(devMenu.hidden));
  document.addEventListener('click', e => { if (!devWrap.contains(e.target)) menu(false); });
  devToggle.addEventListener('click', () => { dev = !dev; lsSet('tpfx_dev', dev ? '1' : '0'); applyDev(); });
  function applyDev() {
    const isAdmin = !!(me && me.admin);
    const on = isAdmin && dev;
    devWrap.hidden = !isAdmin;
    if (!isAdmin) menu(false);
    devToggle.setAttribute('aria-checked', String(on));
    document.documentElement.classList.toggle('dev-on', on);
    if (on) fillDate();
  }

  /* ---------- UI ---------- */
  function paint() {
    btn.replaceChildren();
    if (me && me.admin) btn.append(crownEl());
    btn.append(me ? me.name : 'Anmelden');
    cta.hidden = signedIn;
    form.hidden = !!me;
    done.hidden = !me;
    $('authOut2').hidden = !(signedIn && !me);
    if (me) $('auHi').textContent = me.name;
    const ma = $('menuAuth'); if (ma) ma.textContent = signedIn ? 'Abmelden' + (me ? ' (' + me.name + ')' : '') : 'Anmelden';
    applyDev();
  }
  function setMode(login) {
    loginMode = login;
    $('auMode').textContent = login ? 'Anmelden' : 'Registrieren';
    submit.textContent = login ? 'Anmelden' : 'Konto anlegen';
    $('auSwitch').textContent = login ? 'Neu hier? Konto anlegen' : 'Schon ein Konto? Anmelden';
    passIn.autocomplete = login ? 'current-password' : 'new-password';
    err.textContent = '';
  }
  function open() {
    lastFocus = document.activeElement;
    err.textContent = ''; diag.hidden = true;
    paint();
    auth.classList.add('open'); auth.setAttribute('aria-hidden', 'false');
    setTimeout(() => (me ? done.querySelector('a,button') : nameIn).focus(), 50);
  }
  function close() {
    auth.classList.remove('open'); auth.setAttribute('aria-hidden', 'true');
    if (lastFocus) lastFocus.focus();
  }
  btn.addEventListener('click', open);
  cta.addEventListener('click', open);
  auth.addEventListener('click', e => { if (e.target.closest('[data-auth-close]')) close(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (auth.classList.contains('open')) close();
    menu(false);
  });
  $('auSwitch').addEventListener('click', () => setMode(!loginMode));

  /* ---------- Konto anlegen / Anmelden ---------- */
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!ready) { err.textContent = 'Die Anmeldung ist noch nicht eingerichtet.'; showDiag(); return; }
    const name = nameIn.value.trim(), pass = passIn.value;
    if (!/^[A-Za-z0-9_.\-]{3,20}$/.test(name)) { err.textContent = 'Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ . -).'; return; }
    if (pass.length < 6) { err.textContent = 'Das Passwort braucht mindestens 6 Zeichen.'; return; }

    submit.disabled = true; err.textContent = ''; diag.hidden = true;
    try {
      const res = loginMode
        ? await sb.auth.signInWithPassword({ email: toEmail(name), password: pass })
        : await sb.auth.signUp({ email: toEmail(name), password: pass, options: { data: { username: name } } });
      if (res.error) throw res.error;
      if (!loginMode && !res.data.session) throw new Error('confirm_on');
      passIn.value = '';
      nameIn.value = '';
    } catch (x) {
      const m = String(x && x.message || '').toLowerCase();
      err.textContent =
        m.includes('already') ? 'Der Name ist schon vergeben.'
        : m.includes('invalid login') ? 'Name oder Passwort falsch.'
        : m.includes('confirm_on') ? 'Server-Einstellung fehlt: „Confirm email" in Supabase ausschalten.'
        : m.includes('rate') ? 'Zu viele Versuche – bitte kurz warten.'
        : m.includes('password') ? 'Das Passwort ist zu schwach oder zu kurz.'
        : 'Das hat nicht geklappt: ' + (x && x.message ? x.message : 'unbekannter Fehler');
      showDiag(x);
    } finally { submit.disabled = false; }
  });

  // Abmelden: räumt die Sitzung auf diesem Gerät immer ab, auch wenn der Server nicht antwortet
  async function logout() {
    try { if (sb) await sb.auth.signOut({ scope: 'local' }); } catch (_) {}
    signedIn = false; me = null; paint(); renderBoard();
    close();
  }
  $('authOut').addEventListener('click', logout);
  $('authOut2').addEventListener('click', logout);

  // Mobiles Menü: Anmelden / Abmelden
  const menuAuth = $('menuAuth');
  if (menuAuth) menuAuth.addEventListener('click', e => {
    e.preventDefault();
    setTimeout(() => { const b = $('burger'); if (b && b.classList.contains('open')) b.click(); }, 0);
    if (signedIn) logout(); else open();
  });

  /* ---------- Session ---------- */
  async function loadMe(session) {
    signedIn = !!session;
    if (!session) { me = null; paint(); return; }
    const { data, error } = await sb.from('profiles').select('username,is_admin').eq('id', session.user.id).maybeSingle();
    me = data ? { name: data.username, admin: data.is_admin } : null;
    paint();
    renderBoard();
    if (!me) {
      open();
      err.textContent = 'Angemeldet, aber es wurde kein Profil angelegt.';
      showDiag(error || { message: 'database error: profil fehlt (Trigger)' });
    }
  }

  setMode(false);
  paint();
  renderBoard();
  loadTarget();
  if (sb) {
    sb.auth.onAuthStateChange((_evt, session) => { setTimeout(() => loadMe(session), 0); });
    sb.auth.getSession().then(({ data }) => loadMe(data.session));
  }
})();
