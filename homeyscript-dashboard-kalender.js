// Dashboard kalender – HomeyScript
// Henter Google-kalendere (iCal) og gemmer de kommende aftaler i Logik-variablen
// "Dashboard kalender", som dashboardet læser. Kør det fra et flow hver 30. minut.

const KALENDERE = [
  // Fælles kopi: indsæt den hemmelige adresse i iCal-format fra Google Kalender
  { url: 'INDSÆT-HEMMELIG-ICAL-ADRESSE-HER', helligdag: false },
  // Helligdage i Danmark (offentlig kalender)
  { url: 'https://calendar.google.com/calendar/ical/da.danish%23holiday%40group.v.calendar.google.com/public/basic.ics', helligdag: true },
  // Aula: Kalender > Kalendersynkronisering giver to links pr. barn (ugekalender og årskalender).
  // Indsæt begge. "navn" sættes foran titlen i dashboardet, fx "Ida: Juleklippedag".
  // { url: 'INDSÆT-AULA-UGEKALENDER-LINK', navn: 'Ida' },
  // { url: 'INDSÆT-AULA-ÅRSKALENDER-LINK', navn: 'Ida' },
];
const VARIABEL = 'Dashboard kalender';
const DAGE_TILBAGE = 40;   // så resten af indeværende måned kan vises
const DAGE_FREM = 100;

const nu = new Date();
const fra = new Date(nu.getTime() - DAGE_TILBAGE * 864e5);
const til = new Date(nu.getTime() + DAGE_FREM * 864e5);

function tekst(v) {
  return String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
}

// Gør en iCal-dato til { s: tekststreng, a: heldag, d: Date }
function dato(prop) {
  if (!prop) return null;
  const v = prop.value;
  if (/VALUE=DATE(;|$)/.test(prop.params) || /^\d{8}$/.test(v)) {
    const s = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    return { s, a: true, d: new Date(`${s}T00:00:00`) };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const lokal = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  if (m[7] === 'Z') {
    const d = new Date(`${lokal}Z`);
    return { s: d.toISOString(), a: false, d };
  }
  // TZID=Europe/Copenhagen eller uden zone: lokal tid
  return { s: lokal, a: false, d: new Date(lokal) };
}

function laes(ics, helligdag, barn) {
  const linjer = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const ud = [];
  let ev = null;
  for (const linje of linjer) {
    if (linje === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (linje === 'END:VEVENT') {
      if (ev && ev.DTSTART && (ev.STATUS || {}).value !== 'CANCELLED') {
        const s = dato(ev.DTSTART);
        const e = dato(ev.DTEND) || s;
        if (s && e.d >= fra && s.d <= til) {
          const titel = tekst((ev.SUMMARY || {}).value) || '(uden titel)';
          const o = { t: barn ? `${barn}: ${titel}` : titel, s: s.s, e: e.s };
          if (s.a) o.a = 1;
          if (helligdag) o.h = 1;
          const sted = tekst((ev.LOCATION || {}).value);
          if (sted) o.l = sted;
          ud.push(o);
        }
      }
      ev = null;
      continue;
    }
    if (!ev) continue;
    const i = linje.indexOf(':');
    if (i < 0) continue;
    const venstre = linje.slice(0, i);
    const j = venstre.indexOf(';');
    const navn = j < 0 ? venstre : venstre.slice(0, j);
    const params = j < 0 ? '' : venstre.slice(j + 1);
    if (!ev[navn]) ev[navn] = { params, value: linje.slice(i + 1) };
  }
  return ud;
}

let alle = [];
const fejl = [];
for (const k of KALENDERE) {
  const url = String(k.url || '').replace(/^webcal:\/\//i, 'https://');  // Aula-links starter ofte med webcal://
  if (!/^https?:\/\//.test(url)) continue;
  try {
    const svar = await fetch(url);
    if (!svar.ok) throw new Error(`status ${svar.status}`);
    alle = alle.concat(laes(await svar.text(), k.helligdag, k.navn));
  } catch (e) {
    fejl.push(`${k.navn || 'kalender'} (${e.message})`);  // én kalender der fejler stopper ikke de andre
  }
}
if (!alle.length && fejl.length) throw new Error(`Kunne ikke hente: ${fejl.join(', ')}`);
// Aulas uge- og årskalender kan indeholde de samme begivenheder: fjern dubletter
const set = new Set();
alle = alle.filter((x) => { const n = `${x.t}|${x.s}`; if (set.has(n)) return false; set.add(n); return true; });
alle.sort((x, y) => (x.s < y.s ? -1 : 1));
alle = alle.slice(0, 500);

const variabler = await Homey.logic.getVariables();
const v = Object.values(variabler).find((x) => x.name === VARIABEL);
if (!v) throw new Error(`Opret først en tekst-variabel med navnet "${VARIABEL}" under Logik`);
await Homey.logic.updateVariable({ id: v.id, variable: { value: JSON.stringify({ u: Date.now(), ev: alle }) } });

return `${alle.length} aftaler gemt` + (fejl.length ? ` – kunne ikke hente: ${fejl.join(', ')}` : '');
