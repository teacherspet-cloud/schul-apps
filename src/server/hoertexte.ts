/**
 * Hörtexte für die Lernenden per QR-Code (02.10.2026).
 *
 * Wunsch der Lehrkraft: „Generierte Hörverstehenstexte sollen auf dem VPS gespeichert werden und
 * über einen QR-Code auf dem Material dann für Schüler abrufbar sein."
 *
 *  - Jede Aufnahme (audio:speak, audio:import) bekommt eine Freigabe mit 128-Bit-Zufallskennung:
 *    https://<server>/h/<kennung>. Die Adresse kommt mit dem Ergebnis zurück; die Oberfläche trägt
 *    sie als QR-Adresse am Hörtext ein (AudioBlock.url) – der vorhandene QR-Weg druckt sie.
 *  - /h/<kennung> ist eine schlichte Abspielseite OHNE Anmeldung (Schülerinnen und Schüler haben
 *    dort keine Konten nötig); sie enthält keine personenbezogenen Daten, nur Titel und Ton.
 *  - Dieselbe Aufnahme behält ihre Adresse (auch nach dem Neuvertonen) – gedruckte Blätter
 *    bleiben gültig. Widerrufen geht in der Verwaltung.
 *
 * Transkript für Lernende (23.10.2026, Barrierefreiheit/Nachteilsausgleich, Entscheidung der Lehrkraft): Schalter JE
 * Freigabe, Vorgabe „aus"; sonst „für alle" oder „nur für ausgewählte" Lernende. Der Text ist das Skript des Hörtexts
 * (AudioBlock.transcript): beim Vertonen aus der Anfrage (TtsRequest.skript), sonst beim Speichern der Einstellung aus
 * der Oberfläche. Text und Auswahl liegen verschlüsselt in der Freigabe (feldschutz.ts). Die Abspielseite entscheidet am
 * Server aus der Sitzung (transkriptErlaubt): Ohne Anmeldung und für Gastkonten nur bei „für alle"; ist es nicht
 * erlaubt, steht der Text NICHT in der Seite.
 *   GET  /server/hoertext/transkript?kennung=          Einstellung (nur die eigene Freigabe)
 *   POST /server/hoertext/transkript {kennung, wer, schueler, text?}
 */
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { datenbank, fehlerKurz, protokolliereServer, type NutzerInfo } from './datenbank'
import { nutzerOrdner } from './pfade'
import { json, type Anfrage } from './http'
import { klarZumStreamen } from './shims/fs'
import { antwortPruefen, fuerLernendeFrei, korbAbgelaufen, zuordnungText, type Kontrollfrage, type VideoFuerLernende } from '@shared/lernvideo'
import type { EigenerHoertext } from '@shared/hoertext'
import { oeffentlicheFelder } from '@shared/hoerFragen'
import { fachAusName } from '@shared/faecher'
import { jahrgangAus } from '@shared/lernstand'
import { alleLerngruppen, gehoertZu } from './onlinetest'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS hoertext_freigaben (
  kennung TEXT PRIMARY KEY,
  nutzer_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  datei TEXT NOT NULL,
  titel TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL,
  abrufe INTEGER NOT NULL DEFAULT 0,
  UNIQUE (nutzer_id, datei)
);
CREATE TABLE IF NOT EXISTS hoertext_antworten (
  kennung TEXT NOT NULL,
  frage_id TEXT NOT NULL,
  konto TEXT NOT NULL DEFAULT '',
  richtig INTEGER NOT NULL,
  zeit TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS hoertext_antworten_kennung ON hoertext_antworten (kennung);`

let bereit = false
const db = () => {
  const d = datenbank()
  if (!bereit) {
    d.exec(SCHEMA)
    // Transkript für Lernende (23.10.2026): Text und Wahl, beide verschlüsselt (SENSIBEL)
    const spalten = new Set((d.prepare('PRAGMA table_info(hoertext_freigaben)').all() as { name: string }[]).map((x) => x.name))
    if (!spalten.has('transkript')) d.exec("ALTER TABLE hoertext_freigaben ADD COLUMN transkript TEXT NOT NULL DEFAULT ''")
    if (!spalten.has('transkript_wahl')) d.exec("ALTER TABLE hoertext_freigaben ADD COLUMN transkript_wahl TEXT NOT NULL DEFAULT ''")
    bereit = true
  }
  return d
}

/** Für Tests nach einer neuen Datenbank */
export const hoertexteZuruecksetzen = (): void => {
  bereit = false
}

const gueltigeDatei = (n: string): boolean => /^[A-Za-z0-9_-]{1,80}\.mp3$/.test(n)

const TRANSKRIPT_MAX = 50_000

/** Freigabe für eine Aufnahme des Nutzers anlegen (oder die vorhandene liefern); `transkript`: das vertonte Skript */
export function freigabeFuer(nutzerId: string, datei: string, titel = '', transkript?: string): string {
  if (!gueltigeDatei(datei)) throw new Error('Ungültiger Dateiname.')
  // Neu vertont (23.10.2026): Das Transkript folgt dem vertonten Skript
  const neuerText = (k: string): void => {
    if (typeof transkript === 'string' && transkript.trim())
      db().prepare('UPDATE hoertext_freigaben SET transkript = ? WHERE kennung = ?').run(transkript.slice(0, TRANSKRIPT_MAX), k)
  }
  const da = db().prepare('SELECT kennung FROM hoertext_freigaben WHERE nutzer_id = ? AND datei = ?').get(nutzerId, datei) as { kennung: string } | undefined
  if (da) {
    neuerText(da.kennung)
    return da.kennung
  }
  const kennung = randomBytes(16).toString('base64url')
  db()
    .prepare('INSERT INTO hoertext_freigaben (kennung, nutzer_id, datei, titel, erstellt) VALUES (?, ?, ?, ?, ?)')
    .run(kennung, nutzerId, datei, titel.slice(0, 120), new Date().toISOString())
  neuerText(kennung)
  return kennung
}

export function freigabeWiderrufen(kennung: string): boolean {
  return db().prepare('DELETE FROM hoertext_freigaben WHERE kennung = ?').run(kennung).changes > 0
}

export function alleFreigaben(): { kennung: string; nutzer_id: string; datei: string; titel: string; erstellt: string; abrufe: number }[] {
  return db().prepare('SELECT kennung, nutzer_id, datei, titel, erstellt, abrufe FROM hoertext_freigaben ORDER BY erstellt DESC').all() as unknown as {
    kennung: string
    nutzer_id: string
    datei: string
    titel: string
    erstellt: string
    abrufe: number
  }[]
}

interface Fund {
  nutzer_id: string
  datei: string
  titel: string
  transkript: string
  transkript_wahl: string
}

function finde(kennung: string): Fund | null {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(kennung)) return null
  return (
    (db().prepare('SELECT nutzer_id, datei, titel, transkript, transkript_wahl FROM hoertext_freigaben WHERE kennung = ?').get(kennung) as Fund | undefined) ??
    null
  )
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ---------------------------------------------------------------- Transkript für Lernende (23.10.2026, Barrierefreiheit)

export type TranskriptWer = 'aus' | 'alle' | 'einzelne'
export interface TranskriptWahl {
  wer: TranskriptWer
  /** Benutzernamen der ausgewählten Lernenden (nur bei „einzelne") */
  schueler: string[]
}
export type TranskriptEinstellung = TranskriptWahl & { hatText: boolean }

/** Gespeicherte oder gesendete Wahl bereinigen; alles Unbekannte ist „aus" */
export function transkriptWahlVon(roh: unknown): TranskriptWahl {
  let w: unknown = roh
  if (typeof roh === 'string') {
    try {
      w = roh ? JSON.parse(roh) : {}
    } catch {
      w = {}
    }
  }
  const o = (w && typeof w === 'object' ? w : {}) as { wer?: unknown; schueler?: unknown }
  const wer: TranskriptWer = o.wer === 'alle' || o.wer === 'einzelne' ? o.wer : 'aus'
  const schueler =
    wer === 'einzelne' && Array.isArray(o.schueler)
      ? [...new Set(o.schueler.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim().toLowerCase().slice(0, 120)))].slice(
          0,
          500
        )
      : []
  // „Nur für ausgewählte" ohne Auswahl gibt niemandem etwas frei
  return { wer: wer === 'einzelne' && !schueler.length ? 'aus' : wer, schueler }
}

/**
 * Darf diese Person das Transkript sehen? Ohne Anmeldung (QR-Code) und für Gastkonten nur bei „für alle";
 * „nur für ausgewählte" gilt nur für angemeldete Schülerkonten, deren Benutzername ausgewählt ist.
 */
export function transkriptErlaubt(wahl: TranskriptWahl, betrachter: Pick<NutzerInfo, 'rolle' | 'benutzer' | 'quelle'> | null | undefined): boolean {
  if (wahl.wer === 'alle') return true
  if (wahl.wer !== 'einzelne' || !betrachter) return false
  if (betrachter.rolle !== 'schueler' || betrachter.quelle === 'gast') return false
  return wahl.schueler.includes(betrachter.benutzer.trim().toLowerCase())
}

/** Einstellung für die Lehrkraft – nur die eigene Freigabe */
export function transkriptEinstellung(kennung: string, nutzerId: string): TranskriptEinstellung | null {
  const f = finde(kennung)
  if (!f || f.nutzer_id !== nutzerId) return null
  return { ...transkriptWahlVon(f.transkript_wahl), hatText: Boolean(f.transkript.trim()) }
}

/** Einstellung speichern; `text` (das Skript des Hörtexts) ersetzt den gespeicherten Text, wenn angegeben */
export function transkriptSetzen(kennung: string, nutzerId: string, roh: { wer?: unknown; schueler?: unknown; text?: unknown }): TranskriptEinstellung | null {
  const f = finde(kennung)
  if (!f || f.nutzer_id !== nutzerId) return null
  const wahl = transkriptWahlVon({ wer: roh.wer, schueler: roh.schueler })
  db().prepare('UPDATE hoertext_freigaben SET transkript_wahl = ? WHERE kennung = ?').run(JSON.stringify(wahl), kennung)
  if (typeof roh.text === 'string' && roh.text.trim())
    db().prepare('UPDATE hoertext_freigaben SET transkript = ? WHERE kennung = ?').run(roh.text.slice(0, TRANSKRIPT_MAX), kennung)
  return transkriptEinstellung(kennung, nutzerId)
}

/** Knopf „Transkript anzeigen": klappt den Bereich auf und zu (per Hash in der CSP freigegeben, wie ANMELDE_CSP in seiten.ts) */
const TRANSKRIPT_JS = `(function(){var k=document.getElementById('transkript-knopf'),b=document.getElementById('transkript');if(!k||!b)return
k.addEventListener('click',function(){var auf=k.getAttribute('aria-expanded')!=='true';k.setAttribute('aria-expanded',auf?'true':'false');b.hidden=!auf;k.textContent=auf?'Transkript ausblenden':'Transkript anzeigen'})})()`
const TRANSKRIPT_HASH = `'sha256-${createHash('sha256').update(TRANSKRIPT_JS).digest('base64')}'`

/** CSP der Abspielseite – (gehashte) Skripte nur, wenn Transkript bzw. Fragen auf der Seite stehen */
export const abspielCsp = (mitTranskript: boolean, mitFragen = false): string => {
  const skripte = [mitTranskript ? TRANSKRIPT_HASH : '', mitFragen ? HOER_HASH : ''].filter(Boolean)
  return `default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; ${mitFragen ? "connect-src 'self'; " : ''}${
    skripte.length ? `script-src ${skripte.join(' ')}; ` : ''
  }base-uri 'none'${mitFragen ? "; form-action 'none'" : ''}`
}

// ---------------------------------------------------------------- Fragen beim Hören (eigene Hörtexte, 12.12.2026)

/*
 * Ablauf im Browser: daten.json laden; der Ton hält an jeder Zeitmarke einer Frage „während des Hörens“ an, die Fragen
 * „nach dem Hören“ kommen am Ende (und über den Knopf). Offene Aufgaben zeigen danach die Erwartung. Kein Fremdcode.
 */
export const HOER_JS = `(function(){
var k=document.body.getAttribute('data-kennung'),$=function(i){return document.getElementById(i)},a=$('ton');
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function knopf(x,c){var b=el('button','knopf'+(c?' '+c:''),x);b.type='button';return b}
fetch('/h/'+k+'/daten.json').then(function(r){if(!r.ok)throw 0;return r.json()}).then(start,function(){});
function start(d){
 if(d.ichKann){var z=$('ziel');z.textContent='Ziel: '+d.ichKann;z.hidden=false}
 var fragen=d.fragen||[],ok={},modusWahl=d.modus||'halte',modus=modusWahl==='pruefung'?'pruefung':'halte';
 var nachFr=fragen.filter(function(f){return f.phase==='nach'||typeof f.zeit!=='number'}),zeitFr=fragen.filter(function(f){return nachFr.indexOf(f)<0});
 var waehr=zeitFr.slice().sort(function(a,b){return ((a.teil||0)-(b.teil||0))||((a.zeit!=null?a.zeit:a.nachSzene)-(b.zeit!=null?b.zeit:b.nachSzene))}),reihe=waehr.concat(nachFr);
 var ms=function(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
 var mk={d:0,l:[]};function zeichneMarken(){var m=$('marken');if(!m)return;m.innerHTML='';if(modus!=='halte'||!mk.d||!mk.l.length){m.hidden=true;return}m.hidden=false;mk.l.forEach(function(x){var s=document.createElement('span');if(ok[x.f.id])s.className='ok';s.style.left=Math.max(0,Math.min(100,x.t/mk.d*100))+'%';s.title=ok[x.f.id]?'beantwortet':'Frage';m.appendChild(s)})}
 function markenSetzen(d,l){mk.d=d;mk.l=l;zeichne()}
 var box=$('frage'),bereich=$('fragen');
 function titelVon(f,nach){var t={rf:'Richtig oder falsch?',zuordnen:'Zuordnen',luecke:'Ergänze',reihe:'Bring in die richtige Reihenfolge'}[f.art];if(t)return t;return f.art==='offen'?(nach?'Aufgabe nach dem Hören':'Aufgabe'):(nach?'Frage zum Hörtext':'Kurze Frage')}
 function schicken(f,wahl,fertig,fehler){fetch('/h/'+k+'/antwort',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({frage:f.id,wahl:wahl})}).then(function(r){return r.json()}).then(fertig,fehler)}
 function rueck(karte,r,extra){var p=el('p','rueck',(r.richtig?'Richtig! ':(r.teile?'Nicht alles richtig – die Lösung steht jetzt daneben. ':'Nicht ganz. '))+(extra||'')+(r.erklaerung||''));karte.appendChild(p)}
 function markiere(zeile,gut,loes){zeile.classList.add(gut?'gut':'schlecht');if(!gut&&loes!=null&&loes!=='')zeile.appendChild(el('span','loes','→ '+loes))}
 /* Karte einer Frage in ziel bauen; weiter() nach dem Beantworten (null = ohne Weiter-Knopf) */
 function karteBauen(f,ziel,weiter){
  var nach=nachFr.indexOf(f)>=0;var karte=el('div','karte');karte.setAttribute('data-frage-karte',f.art||'mc');ziel.appendChild(karte);var nr=reihe.indexOf(f)+1;
  karte.appendChild(el('p','fortschritt',(f.art==='offen'?'Aufgabe ':'Frage ')+nr+' von '+reihe.length+(modus==='pruefung'&&!nach&&typeof f.zeit==='number'?' · ab ca. '+ms(f.zeit):'')));
  karte.appendChild(el('h2',null,titelVon(f,nach)));if(f.frage)karte.appendChild(el('p','frage-text',f.frage));
  var fertigMachen=function(){ok[f.id]=true;zeichne();if(weiter){var w=knopf('Weiter','weiter');w.addEventListener('click',function(){weiter()});karte.appendChild(w);w.focus()}};
  var pruefKnopf=function(los){var b=knopf('Prüfen','weiter');b.setAttribute('data-pruefen','');karte.appendChild(b);b.addEventListener('click',function(){b.disabled=true;los(b)});return b};
  var fehler=function(){if(weiter)weiter()};
  if(f.art==='offen'){var ta=el('textarea','offen');ta.rows=4;ta.setAttribute('aria-label','Deine Antwort');karte.appendChild(ta);var b=knopf('Fertig – Erwartung zeigen','weiter');karte.appendChild(b);if(weiter)ta.focus();
   b.addEventListener('click',function(){b.disabled=true;ta.readOnly=true;schicken(f,-1,function(r){if(r.erklaerung)karte.appendChild(el('p','rueck','Erwartung: '+r.erklaerung));fertigMachen()},fehler)});return}
  if(f.art==='rf'){var wahl=[],zeilen=[];var werte=f.mitNicht?[['r','richtig'],['f','falsch'],['n','nicht gesagt']]:[['r','richtig'],['f','falsch']];
   (f.aussagen||[]).forEach(function(s,i){var z=el('div','rf-zeile');z.appendChild(el('span','rf-text',s.text));var g=el('div','rf-wahl');werte.forEach(function(w){var bb=knopf(w[1],'klein');bb.setAttribute('aria-pressed','false');bb.addEventListener('click',function(){wahl[i]=w[0];var alle=g.querySelectorAll('button');for(var j=0;j<alle.length;j++)alle[j].setAttribute('aria-pressed',alle[j]===bb?'true':'false')});g.appendChild(bb)});z.appendChild(g);karte.appendChild(z);zeilen.push(z)});
   pruefKnopf(function(){schicken(f,wahl,function(r){var name={r:'richtig',f:'falsch',n:'nicht gesagt'};zeilen.forEach(function(z,i){markiere(z,r.teile&&r.teile[i],name[(r.aufloesung||[])[i]])});var kn=karte.querySelectorAll('.rf-wahl button');for(var j=0;j<kn.length;j++)kn[j].disabled=true;rueck(karte,r);fertigMachen()},fehler)});return}
  if(f.art==='zuordnen'){var ziele=f.ziele||[],sel=[],zz=[];var leg=el('ol','ziele');ziele.forEach(function(x){leg.appendChild(el('li',null,x))});karte.appendChild(leg);
   (f.eintraege||[]).forEach(function(t,i){var z=el('label','zu-zeile');z.appendChild(el('span','rf-text',t));var s=el('select');s.appendChild(el('option',null,'–'));s.lastChild.value='';ziele.forEach(function(x,j){var o=el('option',null,(j+1)+') '+x);o.value=String(j);s.appendChild(o)});var o2=el('option',null,'passt zu keinem');o2.value='-1';s.appendChild(o2);z.appendChild(s);karte.appendChild(z);sel.push(s);zz.push(z)});
   pruefKnopf(function(){schicken(f,sel.map(function(s){return s.value===''?-2:Number(s.value)}),function(r){zz.forEach(function(z,i){var l=(r.aufloesung||[])[i];markiere(z,r.teile&&r.teile[i],l===-1?'passt zu keinem':(l+1)+') '+(ziele[l]||''));sel[i].disabled=true});rueck(karte,r);fertigMachen()},fehler)});return}
  if(f.art==='luecke'){var ein=[],lz=[];(f.luecken||[]).forEach(function(l){var z=el('label','lu-zeile');if(l.vor)z.appendChild(el('span',null,l.vor+' '));var e=el('input');e.type='text';e.autocomplete='off';e.setAttribute('autocapitalize','off');e.spellcheck=false;z.appendChild(e);if(l.nach)z.appendChild(el('span',null,' '+l.nach));karte.appendChild(z);ein.push(e);lz.push(z)});
   pruefKnopf(function(){schicken(f,ein.map(function(e){return e.value}),function(r){lz.forEach(function(z,i){markiere(z,r.teile&&r.teile[i],(r.aufloesung||[])[i]);ein[i].readOnly=true});rueck(karte,r);fertigMachen()},fehler)});return}
  if(f.art==='reihe'){var ord=(f.schritte||[]).map(function(_,i){return i}),liste=el('ol','reihe');karte.appendChild(liste);
   var malen=function(){liste.innerHTML='';ord.forEach(function(ix,pos){var li=el('li');li.appendChild(el('span','rf-text',f.schritte[ix]));var g=el('span','rf-wahl');var hoch=knopf('▲','klein');hoch.setAttribute('aria-label','nach oben');hoch.disabled=pos===0;hoch.addEventListener('click',function(){ord.splice(pos-1,0,ord.splice(pos,1)[0]);malen()});var runter=knopf('▼','klein');runter.setAttribute('aria-label','nach unten');runter.disabled=pos===ord.length-1;runter.addEventListener('click',function(){ord.splice(pos+1,0,ord.splice(pos,1)[0]);malen()});g.appendChild(hoch);g.appendChild(runter);li.appendChild(g);liste.appendChild(li)})};malen();
   pruefKnopf(function(){schicken(f,ord,function(r){var li=liste.querySelectorAll('li');for(var i=0;i<li.length;i++){var g=li[i].querySelector('.rf-wahl');if(g)g.remove();markiere(li[i],r.teile&&r.teile[i],(r.aufloesung||[])[i])}rueck(karte,r);fertigMachen()},fehler)});return}
  var opt=el('div','optionen'),fertig=false;
  (f.optionen||[]).forEach(function(o,i){var b=knopf(o);b.addEventListener('click',function(){if(fertig)return;fertig=true;
   schicken(f,i,function(r){var kn=opt.querySelectorAll('button');for(var j=0;j<kn.length;j++){kn[j].disabled=true;if(j===r.loesung)kn[j].classList.add('richtig')}
    if(!r.richtig)b.classList.add('falsch');rueck(karte,r);fertigMachen()},fehler)});opt.appendChild(b)});
  karte.appendChild(opt);if(weiter){var erst=opt.querySelector('button');if(erst)erst.focus()}}
 function zeigen(f,weiter){box.innerHTML='';box.hidden=false;karteBauen(f,box,function(){box.hidden=true;weiter()})}
 function nacheinander(rest){if(!rest.length)return;var f=rest[0];if(ok[f.id])return nacheinander(rest.slice(1));zeigen(f,function(){nacheinander(rest.slice(1))})}
 /* Liste aller Fragen: Haltepunkte = nur ansehen, Prüfung = hier beantworten */
 var alle=el('div','alle');alle.id='alle-fragen';var alleK=null,ansicht=el('div');bereich.appendChild(ansicht);
 function alleZeichnen(){alle.innerHTML='';if(modus==='pruefung'){reihe.forEach(function(f){var h=el('div');h.setAttribute('data-id',f.id);alle.appendChild(h);karteBauen(f,h,null)});return}
  var ol=el('ol');reihe.forEach(function(f){var li=el('li',ok[f.id]?'ok':null);li.appendChild(el('span','wann',nachFr.indexOf(f)>=0?'nach dem Hören':'bei '+ms(f.zeit)));li.appendChild(el('p','frage-text',f.frage||titelVon(f,false)));
   if((!f.art||f.art==='mc')&&(f.optionen||[]).length){var u=el('ul');f.optionen.forEach(function(o){u.appendChild(el('li',null,o))});li.appendChild(u)}
   else if(f.art==='rf'||f.art==='zuordnen'||f.art==='luecke'||f.art==='reihe'){var u2=el('ul');(f.aussagen||[]).forEach(function(s){u2.appendChild(el('li',null,s.text))});(f.eintraege||[]).forEach(function(s){u2.appendChild(el('li',null,s))});(f.luecken||[]).forEach(function(l){u2.appendChild(el('li',null,(l.vor||'')+' ___ '+(l.nach||'')))});(f.schritte||[]).forEach(function(s){u2.appendChild(el('li',null,s))});li.appendChild(u2);li.appendChild(el('span','wann',titelVon(f,false)))}
   else li.appendChild(el('span','wann','offene Aufgabe'));
   if(ok[f.id])li.appendChild(el('span','erledigt','✓ beantwortet'));ol.appendChild(li)});alle.appendChild(ol)}
 function zeichne(){zeichneMarken();if(modus==='halte'&&!alle.hidden)alleZeichnen()}
 function aufbauen(){ansicht.innerHTML='';alle.innerHTML='';
  if(modus==='pruefung'){ansicht.appendChild(el('p','hinweis','Wie in der Prüfung: Lies zuerst alle Aufgaben. Der Ton läuft ohne Halt – hör ihn zweimal und beantworte die Aufgaben währenddessen oder danach.'));alle.hidden=false;ansicht.appendChild(alle);alleZeichnen();zeichneMarken();return}
  if(zeitFr.length)ansicht.appendChild(el('p','hinweis',zeitFr.length===1?'Beim Hören hält der Ton für eine kurze Frage an.':'Beim Hören hält der Ton für '+zeitFr.length+' kurze Fragen an.'));
  if(reihe.length>1){alleK=knopf('Alle Fragen ansehen');alleK.setAttribute('aria-expanded','false');alleK.setAttribute('data-alle-fragen','');alle.hidden=true;
   alleK.addEventListener('click',function(){var auf=alle.hidden;alle.hidden=!auf;alleK.setAttribute('aria-expanded',auf?'true':'false');alleK.textContent=auf?'Fragen ausblenden':'Alle Fragen ansehen';alleZeichnen()});ansicht.appendChild(alleK);ansicht.appendChild(alle)}
  if(nachFr.length){var q=knopf('Aufgaben nach dem Hören ('+nachFr.length+')');q.addEventListener('click',function(){a.pause();nacheinander(nachFr)});ansicht.appendChild(q)}
  zeichneMarken()}
 if(modusWahl==='wahl'){var sw=el('div','modus-wahl');sw.setAttribute('role','group');sw.setAttribute('aria-label','Art zu hören');[['halte','Mit Haltepunkten'],['pruefung','Wie in der Prüfung']].forEach(function(m){var b=knopf(m[1],'klein');b.setAttribute('data-modus',m[0]);b.setAttribute('aria-pressed',m[0]===modus?'true':'false');b.addEventListener('click',function(){modus=m[0];var alleB=sw.querySelectorAll('button');for(var j=0;j<alleB.length;j++)alleB[j].setAttribute('aria-pressed',alleB[j]===b?'true':'false');aufbauen()});sw.appendChild(b)});bereich.insertBefore(sw,ansicht)}
 aufbauen();
 var t0=0;
 a.addEventListener('loadedmetadata',function(){if(isFinite(a.duration))markenSetzen(a.duration,zeitFr.map(function(f){return {f:f,t:f.zeit}}))});if(a.readyState>0&&isFinite(a.duration))markenSetzen(a.duration,zeitFr.map(function(f){return {f:f,t:f.zeit}}));
 a.addEventListener('timeupdate',function(){var t=a.currentTime;if(modus==='halte'&&!a.seeking){for(var i=0;i<zeitFr.length;i++){var f=zeitFr[i];if(ok[f.id])continue;if(t0<f.zeit&&t>=f.zeit&&t-f.zeit<2){a.pause();zeigen(f,function(){a.play().catch(function(){})});break}}}t0=t});
 a.addEventListener('seeked',function(){t0=a.currentTime});
 a.addEventListener('ended',function(){if(modus==='halte')nacheinander(zeitFr.filter(function(f){return !ok[f.id]}).concat(nachFr))})
}})()`
const HOER_HASH = `'sha256-${createHash('sha256').update(HOER_JS).digest('base64')}'`

/** Fragen ohne Lösung für die Seite (wie beim Lernvideo) */
export const fragenOeffentlich = (h: Pick<EigenerHoertext, 'fragen' | 'fragenAn'>): Omit<Kontrollfrage, 'richtig' | 'erklaerung'>[] =>
  h.fragenAn
    ? h.fragen.map((f) => {
        // Nur, was die Seite braucht – die Lösungen der neuen Arten (16.12.2026) bleiben wie Auswahl-Lösungen auf dem Server
        const basis = {
          id: f.id,
          nachSzene: f.nachSzene,
          frage: f.frage,
          ...(f.zeit !== undefined ? { zeit: f.zeit } : {}),
          ...(f.teil ? { teil: f.teil } : {}),
          ...(f.phase ? { phase: f.phase } : {}),
          ...(f.art ? { art: f.art } : {})
        }
        if (!f.art || f.art === 'mc') return { ...basis, optionen: f.optionen }
        return { ...basis, optionen: [], ...oeffentlicheFelder(f) }
      })
    : []

/** Eigene Hörtexte einer Lehrkraft (Ablage hoertext-app; am Server entschlüsselt shims/fs.ts) – ohne abgelaufene */
export function eigeneHoertexteDer(lehrkraftId: string): EigenerHoertext[] {
  const ordner = join(nutzerOrdner(lehrkraftId), 'hoertext-app')
  if (!existsSync(ordner)) return []
  const aus: EigenerHoertext[] = []
  for (const f of readdirSync(ordner)) {
    if (!/^ht[A-Za-z0-9_-]{4,60}\.json$/.test(f)) continue
    try {
      const h = (JSON.parse(readFileSync(join(ordner, f), 'utf8')) as { payload?: EigenerHoertext }).payload
      if (h && h.block && !(h.geloescht && korbAbgelaufen(h.geloescht))) aus.push(h)
    } catch {
      /* beschädigt – überspringen */
    }
  }
  return aus
}

/** Der eigene Hörtext zu einer Freigabe (über Adresse oder Aufnahme) – null bei Hörtexten aus Materialien */
function eigenerZu(f: Pick<Fund, 'nutzer_id' | 'datei'>, kennung: string): EigenerHoertext | null {
  const alle = eigeneHoertexteDer(f.nutzer_id).filter((h) => !h.geloescht)
  return alle.find((h) => String(h.block.url ?? '').endsWith(`/h/${kennung}`)) ?? alle.find((h) => h.block.audio?.fileName === f.datei) ?? null
}

/** Kennung der Hörseite eines eigenen Hörtexts (aus der Adresse beim Vertonen) */
const kennungVon = (h: EigenerHoertext): string | null => /\/h\/([A-Za-z0-9_-]{16,40})$/.exec(String(h.block.url ?? ''))?.[1] ?? null

/**
 * Hörtexte im Fach-Ordner der Lern-App (wie die Lernvideos): freigegebene eigene Hörtexte mit Aufnahme, der Lerngruppe
 * zugewiesen ODER einem Lehrplan-Thema des Fachs (für den Jahrgang der Lerngruppe) zugeordnet.
 */
export function hoertexteImFach(ich: Pick<NutzerInfo, 'benutzer' | 'gruppen'>, fach: string): VideoFuerLernende[] {
  const fachId = fachAusName(fach)?.id
  const aus = new Map<string, VideoFuerLernende>()
  const proLehrkraft = new Map<string, EigenerHoertext[]>()
  for (const g of alleLerngruppen()) {
    if (g.fach !== fach && fachAusName(g.fach)?.id !== fachId) continue
    if (!gehoertZu(g, ich)) continue
    const jg = jahrgangAus(g.name)
    if (!proLehrkraft.has(g.lehrkraft_id))
      proLehrkraft.set(
        g.lehrkraft_id,
        eigeneHoertexteDer(g.lehrkraft_id).filter((h) => !h.geloescht && fuerLernendeFrei(h) && h.block.audio?.fileName && kennungVon(h))
      )
    for (const h of proLehrkraft.get(g.lehrkraft_id)!) {
      const zugewiesen = Boolean(h.gruppen?.some((x) => x.id === g.id))
      const perThema = (h.zuordnungen ?? []).some((z) => z.art === 'thema' && z.fachId === fachId && (!z.jahrgang || !jg || z.jahrgang === jg))
      if (!zugewiesen && !perThema) continue
      const schluessel = `${g.lehrkraft_id}/${h.id}`
      const alt = aus.get(schluessel)
      if (alt && (alt.zugewiesen || !zugewiesen)) continue
      const sek = h.block.audio?.sekunden ?? 0
      aus.set(schluessel, {
        titel: h.titel,
        adresse: `/h/${kennungVon(h)}`,
        art: 'hoertext',
        ...(sek > 0 ? { sekunden: sek } : {}),
        ...(h.ichKann?.trim() ? { ichKann: h.ichKann.trim() } : {}),
        themen: (h.zuordnungen ?? []).filter((z) => z.art === 'thema').map(zuordnungText),
        zugewiesen
      })
    }
  }
  return [...aus.values()]
}

function transkriptTeil(text: string): string {
  const absaetze = text
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter(Boolean)
    .map((z) => `<p>${esc(z)}</p>`)
    .join('\n')
  return `<button type="button" id="transkript-knopf" class="knopf" aria-expanded="false" aria-controls="transkript">Transkript anzeigen</button>
<section id="transkript" aria-labelledby="transkript-titel" hidden>
<h2 id="transkript-titel">Transkript</h2>
${absaetze}
</section>
<script>${TRANSKRIPT_JS}</script>
`
}

/** Abspielseite; `transkript` nur übergeben, wenn er für diese Person freigegeben ist; `fragen`: Fragen-Teil (eigene Hörtexte) */
export function abspielseite(kennung: string, titel: string, transkript = '', fragen = false): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(titel || 'Hörtext')}</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 17px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; background: #11181d; color: #e6edf1; padding: 16px; }
main { width: 100%; max-width: 520px; background: #1b252c; border: 1px solid #2c3a43; border-radius: 16px; padding: 24px; text-align: center; }
h1 { font-size: 1.3rem; margin: 0 0 18px; }
audio { width: 100%; }
p { font-size: .85rem; opacity: .7; margin: 16px 0 0; }
.knopf { margin-top: 18px; font: inherit; font-size: .95rem; padding: 10px 16px; border-radius: 10px; border: 1px solid #5a7484; background: #24323b; color: #e6edf1; cursor: pointer; }
.knopf:focus-visible { outline: 3px solid #8cc8ff; outline-offset: 2px; }
#transkript { text-align: left; margin-top: 16px; border-top: 1px solid #2c3a43; }
#transkript h2 { font-size: 1.05rem; margin: 16px 0 8px; }
#transkript p { font-size: 1rem; opacity: 1; margin: 0 0 10px; line-height: 1.55; }
[hidden] { display: none !important; }
#ziel { margin: -6px 0 14px; font-size: .95rem; opacity: .85; }
#fragen { margin-top: 14px; display: grid; gap: 8px; justify-items: center; }
#fragen .hinweis { margin: 0; }
#frage { position: fixed; inset: 0; background: rgba(8,12,15,.86); display: grid; place-items: center; align-content: center; gap: 4px; overflow-y: auto; padding: 16px; text-align: left; }
#frage > .karte { max-width: 560px; width: 100%; box-sizing: border-box; background: #1b252c; border: 1px solid #3a4b55; border-radius: 16px; padding: 20px; box-shadow: 0 12px 40px rgba(0,0,0,.55); text-align: left; }
.fortschritt { font-size: .78rem !important; opacity: .7 !important; margin: 0 0 6px !important; text-transform: uppercase; letter-spacing: .05em; }
#marken { position: relative; height: 14px; margin: 8px 0 0; border-radius: 7px; background: rgba(255,255,255,.08); }
#marken span { position: absolute; top: 2px; width: 10px; height: 10px; transform: translateX(-50%) rotate(45deg); background: #f08c00; border-radius: 2px; }
#marken span.ok { background: #4caf7a; }
#frage h2 { margin: 0 0 6px; font-size: 1.1rem; }
#frage p { opacity: 1; font-size: 1rem; }
.frage-text { font-size: 1.15rem !important; margin: 0 0 12px !important; }
.optionen { display: grid; gap: 8px; }
.optionen .knopf { margin-top: 0; text-align: left; }
.knopf.richtig { border-color: #4caf7a; background: #1f3d2c; } .knopf.falsch { border-color: #d0605a; background: #43201f; }
.weiter { text-align: center; }
.alle { width: 100%; max-width: 640px; text-align: left; background: #1b252c; border: 1px solid #3a4b55; border-radius: 14px; padding: 10px 14px; box-sizing: border-box; }
.alle > ol { margin: 0; padding-left: 1.4em; display: grid; gap: 10px; }
.alle > ol > li { padding-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,.08); }
.alle > ol > li:last-child { border-bottom: 0; padding-bottom: 0; }
.alle .frage-text { font-size: 1rem !important; margin: 2px 0 4px !important; opacity: 1 !important; }
.alle ul { margin: 0; padding-left: 1.2em; opacity: .85; font-size: .95rem; }
.alle .wann { font-size: .78rem; opacity: .7; text-transform: uppercase; letter-spacing: .04em; }
.alle .erledigt { display: block; font-size: .85rem; color: #6fcf97; margin-top: 4px; }
.alle li.ok > .frage-text { opacity: .7; }
.alle .karte { background: #11181d; border: 1px solid #3a4b55; border-radius: 12px; padding: 14px; margin: 0 0 10px; }
.alle .karte h2 { margin: 0 0 4px; font-size: 1.05rem; }
.rf-zeile, .zu-zeile, .lu-zeile, .reihe li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,.07); }
.rf-text { flex: 1 1 220px; }
.rf-wahl { display: flex; gap: 6px; flex-wrap: wrap; }
.knopf.klein { margin-top: 0; padding: 4px 10px; font-size: .9rem; }
.knopf[aria-pressed="true"] { border-color: #f08c00; background: #3d2c12; }
.zu-zeile select, .lu-zeile input { font: inherit; background: #11181d; color: #e6edf1; border: 1px solid #5a7484; border-radius: 8px; padding: 4px 8px; }
.lu-zeile input { width: 10em; }
.ziele { margin: 0 0 6px; padding-left: 1.4em; opacity: .9; }
.reihe { padding-left: 1.4em; margin: 0; }
.gut { background: rgba(76,175,122,.12); } .schlecht { background: rgba(208,96,90,.14); }
.loes { color: #f2c46d; font-size: .9rem; }
.modus-wahl { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
textarea.offen { width: 100%; box-sizing: border-box; font: inherit; background: #11181d; color: #e6edf1; border: 1px solid #5a7484; border-radius: 10px; padding: 8px; }
</style>
</head>
<body data-kennung="${esc(kennung)}">
<main>
<h1>${esc(titel || 'Hörtext')}</h1>
${fragen ? '<p id="ziel" hidden></p>\n' : ''}<audio id="ton" controls preload="metadata" src="/h/${kennung}/ton.mp3"></audio>
${fragen ? '<div id="marken" aria-hidden="true" hidden></div>\n<div id="fragen"></div>\n' : ''}${
    transkript.trim() ? transkriptTeil(transkript) : ''
  }<p>Schul-Apps · Hörtext${fragen ? '' : ' zum Material'}</p>
</main>
${fragen ? `<div id="frage" role="dialog" aria-modal="true" aria-label="Kurze Frage" hidden></div>\n<script>${HOER_JS}</script>\n` : ''}</body>
</html>`
}

/** Einstellung „Transkript für Lernende" (Lehrkraft, 23.10.2026) */
async function transkriptRoute(k: Anfrage): Promise<boolean> {
  const { req, res, sitzung, url } = k
  if (url.pathname !== '/server/hoertext/transkript') return false
  if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
  const ich = sitzung.nutzer
  if (ich.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
  if (req.method === 'GET') {
    const e = transkriptEinstellung(url.searchParams.get('kennung') ?? '', ich.id)
    return e ? json(res, 200, e) : json(res, 404, { fehler: 'Hörtext-Freigabe nicht gefunden.' }), true
  }
  if (req.method !== 'POST') return false
  if (typeof req.headers['x-schulapps-token'] !== 'string') return json(res, 403, { fehler: 'Nur aus der App.' }), true
  const b = ((await k.koerper()) ?? {}) as { kennung?: unknown; wer?: unknown; schueler?: unknown; text?: unknown }
  const e = transkriptSetzen(String(b.kennung ?? ''), ich.id, b)
  return e ? json(res, 200, e) : json(res, 404, { fehler: 'Hörtext-Freigabe nicht gefunden.' }), true
}

/** Pfad der Aufnahme – auch aus dem Papierkorb (hoertexte/korb, 30 Tage); null, wenn es sie nicht mehr gibt */
function aufnahmeDatei(f: Pick<Fund, 'nutzer_id' | 'datei'>): string | null {
  for (const teil of [[f.datei], ['korb', f.datei]]) {
    const p = join(nutzerOrdner(f.nutzer_id), 'hoertexte', ...teil)
    if (existsSync(p)) return p
  }
  return null
}

/** Abrufe der eigenen Hörtexte (Hörtext-App, 10.12.2026): GET /server/hoertext/abrufe → { kennung: abrufe } */
function abrufeRoute(k: Anfrage): boolean {
  const { req, res, sitzung, url } = k
  if (url.pathname !== '/server/hoertext/abrufe' || req.method !== 'GET') return false
  if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
  if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
  const zeilen = db().prepare('SELECT kennung, abrufe FROM hoertext_freigaben WHERE nutzer_id = ?').all(sitzung.nutzer.id) as unknown as {
    kennung: string
    abrufe: number
  }[]
  json(res, 200, Object.fromEntries(zeilen.map((z) => [z.kennung, z.abrufe])))
  return true
}

/** Auswertung der Fragen eines eigenen Hörtexts: GET /server/hoertext/stand?id= → { fragen: { frageId: {antworten, richtig, konten} } } */
function standRoute(k: Anfrage): boolean {
  const { req, res, sitzung, url } = k
  if (url.pathname !== '/server/hoertext/stand' || req.method !== 'GET') return false
  if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
  if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
  const h = eigeneHoertexteDer(sitzung.nutzer.id).find((x) => x.id === url.searchParams.get('id'))
  const kennung = h ? kennungVon(h) : null
  if (!kennung) return json(res, 200, { fragen: {} }), true
  const zeilen = db()
    .prepare(
      "SELECT frage_id, COUNT(*) AS antworten, SUM(richtig) AS richtig, COUNT(DISTINCT CASE WHEN konto <> '' THEN konto END) AS konten FROM hoertext_antworten WHERE kennung = ? GROUP BY frage_id"
    )
    .all(kennung) as unknown as { frage_id: string; antworten: number; richtig: number; konten: number }[]
  json(res, 200, { fragen: Object.fromEntries(zeilen.map((z) => [z.frage_id, { antworten: z.antworten, richtig: z.richtig ?? 0, konten: z.konten }])) })
  return true
}

/** /h/<kennung> und /h/<kennung>/ton.mp3 – ohne Anmeldung; dazu die Transkript-Einstellung der Lehrkraft */
export async function hoertextRoute(k: Anfrage): Promise<boolean> {
  if (await transkriptRoute(k)) return true
  if (abrufeRoute(k)) return true
  if (standRoute(k)) return true
  const m = /^\/h\/([A-Za-z0-9_-]+)(\/ton\.mp3|\/daten\.json|\/antwort)?$/.exec(k.url.pathname)
  if (!m || k.req.method !== (m[2] === '/antwort' ? 'POST' : 'GET')) return false
  const f = finde(m[1])
  if (!f) return k.res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Dieser Hörtext ist nicht (mehr) freigegeben.'), true
  // Eigene Hörtexte (12.12.2026, abgestimmt): Freigabe je Hörtext – vorher nur die Lehrkraft selbst (angemeldet). Steht eine
  // Kopie in einem Material (imMaterial), spielt der QR-Code des Blatts den Ton weiter, nur ohne Fragen.
  const eigen = eigenerZu(f, m[1])
  const lehrkraft = k.sitzung?.nutzer.id === f.nutzer_id
  const frei = !eigen || fuerLernendeFrei(eigen) || lehrkraft
  if (!frei && !eigen?.imMaterial) {
    k.res.writeHead(403, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'"
    })
    k.res.end(
      `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Noch nicht freigegeben</title><body style="font:17px system-ui,sans-serif;background:#11181d;color:#e6edf1;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;text-align:center"><div><h1 style="font-size:1.3rem">Dieser Hörtext ist noch nicht freigegeben.</h1><p>Deine Lehrkraft schaltet ihn frei, sobald er fertig ist.</p></div></body></html>`
    )
    return true
  }
  const mitFragen = Boolean(eigen && frei && eigen.fragenAn && eigen.fragen.length)
  if (m[2] === '/daten.json') {
    if (!eigen || !frei) return json(k.res, 404, { fehler: 'Keine Fragen.' }), true
    return (
      json(k.res, 200, {
        titel: eigen.titel,
        ...(eigen.ichKann?.trim() ? { ichKann: eigen.ichKann.trim() } : {}),
        modus: eigen.hoermodus ?? 'halte',
        fragen: fragenOeffentlich(eigen)
      }),
      true
    )
  }
  if (m[2] === '/antwort') {
    const b = ((await k.koerper()) ?? {}) as { frage?: unknown; wahl?: unknown }
    // Auswahl: Zahl; neue Arten (16.12.2026): Liste (höchstens 20 kurze Einträge)
    const wahl = Array.isArray(b.wahl) ? b.wahl.slice(0, 20).map((x) => (typeof x === 'string' ? x.slice(0, 120) : Number(x))) : Number(b.wahl)
    const erg = eigen && mitFragen ? antwortPruefen(eigen, String(b.frage ?? ''), wahl) : null
    if (!erg) return json(k.res, 404, { fehler: 'Frage nicht gefunden.' }), true
    // Auswertung je Frage (12.12.2026) – wie beim Lernvideo: Schülerkonto nur als Kennung, sonst anonym
    const konto = k.sitzung?.nutzer.rolle === 'schueler' ? k.sitzung.nutzer.id : ''
    db()
      .prepare('INSERT INTO hoertext_antworten (kennung, frage_id, konto, richtig, zeit) VALUES (?, ?, ?, ?, ?)')
      .run(m[1], String(b.frage).slice(0, 40), konto, erg.richtig ? 1 : 0, new Date().toISOString())
    return json(k.res, 200, erg), true
  }
  // Hörtext-App (10.12.2026): Eine gelöschte Aufnahme liegt 30 Tage im Papierkorb und spielt so lange weiter
  if (!m[2]) {
    // Transkript nur, wenn die Freigabe es dieser Person erlaubt – sonst kommt der Text gar nicht erst zum Gerät
    const text = f.transkript.trim() && transkriptErlaubt(transkriptWahlVon(f.transkript_wahl), k.sitzung?.nutzer) ? f.transkript : ''
    k.res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': abspielCsp(Boolean(text), mitFragen)
    })
    k.res.end(abspielseite(m[1], eigen?.titel || f.titel, text, mitFragen))
    return true
  }
  const datei = aufnahmeDatei(f)
  if (!datei) return k.res.writeHead(410, { 'content-type': 'text/plain; charset=utf-8' }).end('Dieser Hörtext ist nicht mehr verfügbar.'), true
  // Versehentlich verschlüsselt abgelegte Aufnahmen (bis 0.4.391, shims/fs.ts) einmal klar zurückschreiben
  klarZumStreamen(datei)
  const groesse = statSync(datei).size
  // Bereichsanfragen: Safari auf dem iPad spielt Ton nur damit ab
  const bereich = /^bytes=(\d*)-(\d*)$/.exec(String(k.req.headers.range ?? ''))
  if (bereich) {
    const start = bereich[1] ? Number(bereich[1]) : Math.max(0, groesse - Number(bereich[2]))
    const ende = bereich[1] && bereich[2] ? Math.min(groesse - 1, Number(bereich[2])) : groesse - 1
    if (start >= groesse || start > ende) return k.res.writeHead(416, { 'content-range': `bytes */${groesse}` }).end(), true
    k.res.writeHead(206, {
      'content-type': 'audio/mpeg',
      'content-range': `bytes ${start}-${ende}/${groesse}`,
      'accept-ranges': 'bytes',
      'content-length': ende - start + 1,
      'cache-control': 'no-cache'
    })
    createReadStream(datei, { start, end: ende }).pipe(k.res)
    return true
  }
  db().prepare('UPDATE hoertext_freigaben SET abrufe = abrufe + 1 WHERE kennung = ?').run(m[1])
  k.res.writeHead(200, { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': groesse, 'cache-control': 'no-cache' })
  createReadStream(datei).pipe(k.res)
  return true
}

/** Skript aus einer audio:speak-Anfrage (TtsRequest.skript, sonst die Sprecherzeilen) – für das Transkript (23.10.2026) */
export function skriptAusAnfrage(anfrage: unknown): string | undefined {
  if (!anfrage || typeof anfrage !== 'object') return undefined
  const a = anfrage as { skript?: unknown; turns?: unknown }
  if (typeof a.skript === 'string' && a.skript.trim()) return a.skript
  if (!Array.isArray(a.turns)) return undefined
  const t = a.turns
    .map((x) => (x && typeof x === 'object' && typeof (x as { text?: unknown }).text === 'string' ? (x as { text: string }).text.trim() : ''))
    .filter(Boolean)
    .join('\n')
  return t || undefined
}

/** Nach audio:speak / audio:import: Freigabe anlegen und die Adresse ans Ergebnis hängen */
export function mitFreigabe(ergebnis: unknown, nutzerId: string, adresse: string, titel?: string, transkript?: string): unknown {
  if (!ergebnis || typeof ergebnis !== 'object') return ergebnis
  const datei = (ergebnis as { fileName?: unknown }).fileName
  if (typeof datei !== 'string' || !gueltigeDatei(datei)) return ergebnis
  try {
    const kennung = freigabeFuer(nutzerId, datei, titel, transkript)
    return { ...ergebnis, freigabe: `${adresse.replace(/\/$/, '')}/h/${kennung}` }
  } catch (e) {
    protokolliereServer('hoertext', `Freigabe nicht angelegt: ${fehlerKurz(e)}`, nutzerId)
    return ergebnis
  }
}
