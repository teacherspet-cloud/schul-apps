/**
 * Lernvideos für die Lernenden (Etappe 2, 10.12.2026; shared/lernvideo.ts).
 *
 *  - Jedes Video bekommt eine Freigabe mit 128-Bit-Zufallskennung: <adresse>/v/<kennung> (Kanal lernvideos:adresse,
 *    am Server in start.ts beantwortet). Die Seite braucht KEINE Anmeldung (wie Hörtexte, QR-Code auf dem Blatt).
 *  - Die Seite zeigt beim Erklärfilm die Folien im Takt der Stimme (Zeitmarken je Folie), Untertitel, Tempo und
 *    Kapitel; bei eigenen Dateien/NotebookLM das Video, bei Links den Verweis. Kontrollfragen (optional je Video): Der
 *    Film hält nach der Folie an; die Lösung prüft der Server (die richtige Antwort steht nicht in der Seite).
 *  - Antworten werden gezählt; von angemeldeten Lernenden mit Schülerkonto merkt sich der Server die Kennung des
 *    Kontos (keine Namen), damit die Lehrkraft den Stand sieht – wie bei freigegebenen Blättern.
 *  - Ein Video im Papierkorb spielt 30 Tage weiter; danach (oder endgültig gelöscht) „nicht mehr verfügbar".
 *
 *   GET  /v/<kennung>                 Abspielseite
 *   GET  /v/<kennung>/daten.json      öffentliche Fassung (ohne Lösungen, ohne Zielgruppe)
 *   GET  /v/<kennung>/ton.mp3         Stimme des Erklärfilms (Bereichsanfragen)
 *   GET  /v/<kennung>/video[/<nr>]   eigene Videodatei bzw. ihr Teil nr (Bereichsanfragen; mehrere Teile seit 12.12.2026)
 *   GET  /v/<kennung>/sprecher        Sprecher-Avatar zur Vertonung (Etappe 3, HeyGen) – läuft stumm im Takt des Tons
 *   GET  /v/<kennung>/clip/<n>        Anschauungsclip der Folie n (Etappe 3, Gemini Omni; stumm, in Schleife)
 *   POST /v/<kennung>/antwort         {frage, wahl} → {richtig, loesung, erklaerung}
 *   GET  /server/lernvideo/stand      eigene Videos: {videoId: {kennung, abrufe, fragen: {frageId: {antworten, richtig}}}}
 *   POST /server/lernvideo/upload?id=<video>&mime=<typ>[&teil=<t>]   Videodatei als Rohdaten (bis 500 MB), beim Empfang auf die Platte
 *   GET  /server/lernvideo/medien/<datei>                  eigene Datei für die Vorschau in der App (Bereichsanfragen)
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { datenbank, type NutzerInfo } from './datenbank'
import { nutzerOrdner } from './pfade'
import { json, type Anfrage } from './http'
import { klarZumStreamen } from './shims/fs'
import {
  antwortPruefen,
  fuerLernendeFrei,
  passtZurForm,
  zuordnungText,
  zeitSekunden,
  youtubeKennung,
  gueltigeTeilKennung,
  korbAbgelaufen,
  LERNVIDEO_MAX_BYTES,
  LERNVIDEO_MIME_ENDUNG,
  oeffentlicheFassung,
  sprecherBereit,
  teileVon,
  type Lernvideo,
  type VideoFuerLernende
} from '@shared/lernvideo'
import { fachAusName, fachVon } from '@shared/faecher'
import { jahrgangAus } from '@shared/lernstand'
import { alleLerngruppen, gehoertZu, lerngruppe } from './onlinetest'
import { grammatikKurseDer } from './grammatik'
import { eigeneHoertexteDer, hoertexteImFach } from './hoertexte'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lernvideo_freigaben (
  kennung TEXT PRIMARY KEY,
  nutzer_id TEXT NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  erstellt TEXT NOT NULL,
  abrufe INTEGER NOT NULL DEFAULT 0,
  UNIQUE (nutzer_id, video_id)
);
CREATE TABLE IF NOT EXISTS lernvideo_antworten (
  kennung TEXT NOT NULL REFERENCES lernvideo_freigaben(kennung) ON DELETE CASCADE,
  frage_id TEXT NOT NULL,
  konto TEXT NOT NULL DEFAULT '',
  richtig INTEGER NOT NULL,
  zeit TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lernvideo_antworten_kennung ON lernvideo_antworten (kennung);`

let bereit = false
const db = () => {
  const d = datenbank()
  if (!bereit) {
    d.exec(SCHEMA)
    bereit = true
  }
  return d
}

/** Für Tests nach einer neuen Datenbank */
export const lernvideosZuruecksetzen = (): void => {
  bereit = false
}

const gueltigeId = (id: string): boolean => /^[A-Za-z0-9_-]{4,64}$/.test(id)

/** Freigabe für ein Video des Nutzers anlegen (oder die vorhandene liefern) */
export function videoFreigabe(nutzerId: string, videoId: string): string {
  if (!gueltigeId(videoId)) throw new Error('Ungültige Kennung (Lernvideo).')
  const da = db().prepare('SELECT kennung FROM lernvideo_freigaben WHERE nutzer_id = ? AND video_id = ?').get(nutzerId, videoId) as
    | { kennung: string }
    | undefined
  if (da) return da.kennung
  const kennung = randomBytes(16).toString('base64url')
  db()
    .prepare('INSERT INTO lernvideo_freigaben (kennung, nutzer_id, video_id, erstellt) VALUES (?, ?, ?, ?)')
    .run(kennung, nutzerId, videoId, new Date().toISOString())
  return kennung
}

/** Adresse für die Lernenden (Kanal lernvideos:adresse) */
export const videoAdresse = (nutzerId: string, videoId: string, adresse: string): string =>
  `${adresse.replace(/\/$/, '')}/v/${videoFreigabe(nutzerId, videoId)}`

interface Fund {
  nutzer_id: string
  video_id: string
}

function finde(kennung: string): Fund | null {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(kennung)) return null
  return (db().prepare('SELECT nutzer_id, video_id FROM lernvideo_freigaben WHERE kennung = ?').get(kennung) as Fund | undefined) ?? null
}

/** Das Video lesen (Ablage der Lehrkraft; am Server entschlüsselt shims/fs.ts) – null, wenn es weg oder abgelaufen ist */
export function videoLesen(f: Fund): Lernvideo | null {
  const datei = join(nutzerOrdner(f.nutzer_id), 'lernvideos', `${f.video_id}.json`)
  if (!existsSync(datei)) return null
  try {
    const v = (JSON.parse(readFileSync(datei, 'utf8')) as { payload?: Lernvideo }).payload
    if (!v || (v.geloescht && korbAbgelaufen(v.geloescht))) return null
    return v
  } catch {
    return null
  }
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ---------------------------------------------------------------- Abspielseite

/*
 * Ablauf im Browser: daten.json laden; beim Erklärfilm steuert der Ton die Folie (Zeitmarken), am Ende einer Folie mit
 * Frage hält er an. Bei Datei/Link kommen die Fragen nach dem Video. Kein Fremdcode, keine Cookies nötig.
 */
export const SEITEN_JS = `(function(){
var k=document.body.getAttribute('data-kennung'),$=function(i){return document.getElementById(i)};
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
fetch('/v/'+k+'/daten.json').then(function(r){if(!r.ok)throw 0;return r.json()}).then(start,function(){$('folie').textContent='Dieses Video ist nicht mehr verfügbar.'});
function start(d){
 if(d.ichKann){var z=$('ziel');z.textContent='Ziel: '+d.ichKann;z.hidden=false}
 document.documentElement.lang=d.sprache||'de';
 if(d.kiHinweis){$('ki').textContent=d.kiHinweis}
 var fragen=d.fragen||[],beantwortet={};
 var nachFr=fragen.filter(function(f){return f.phase==='nach'||(d.art!=='erklaerfilm'&&typeof f.zeit!=='number')}),zeitFr=fragen.filter(function(f){return nachFr.indexOf(f)<0&&typeof f.zeit==='number'});
 var waehr=fragen.filter(function(f){return nachFr.indexOf(f)<0}).sort(function(a,b){return ((a.teil||0)-(b.teil||0))||((a.zeit!=null?a.zeit:a.nachSzene)-(b.zeit!=null?b.zeit:b.nachSzene))}),reihe=waehr.concat(nachFr);
 var mk={d:0,l:[]};function zeichne(){var m=$('marken');if(!m)return;m.innerHTML='';if(!mk.d||!mk.l.length){m.hidden=true;return}m.hidden=false;mk.l.forEach(function(x){var s=document.createElement('span');if(beantwortet[x.f.id])s.className='ok';s.style.left=Math.max(0,Math.min(100,x.t/mk.d*100))+'%';s.title=beantwortet[x.f.id]?'beantwortet':'Frage';m.appendChild(s)})}
 function markenSetzen(d,l){mk.d=d;mk.l=l;zeichne()}
 function zeitPruefen(t0,t1,teilNr,anhalten){for(var i=0;i<zeitFr.length;i++){var f=zeitFr[i];if(beantwortet[f.id]||(f.teil||0)!==teilNr)continue;if(t0<f.zeit&&t1>=f.zeit&&t1-f.zeit<2){anhalten(f);return true}}return false}
 function nachButton(ziel){if(!nachFr.length)return;var q=el('button','knopf','Aufgaben nach dem Video');q.type='button';q.addEventListener('click',function(){fragenNacheinander(nachFr)});ziel.appendChild(q)}
 function frageZeigen(f,weiter){
  var box=$('frage');box.innerHTML='';box.hidden=false;var karte=el('div','karte');box.appendChild(karte);var nr=reihe.indexOf(f)+1;if(nr>0)karte.appendChild(el('p','fortschritt',(f.art==='offen'?'Aufgabe ':'Frage ')+nr+' von '+reihe.length));
  karte.appendChild(el('h2',null,f.art==='offen'?(f.phase==='nach'||nachFr.indexOf(f)>=0?'Aufgabe nach dem Video':'Aufgabe'):(nachFr.indexOf(f)>=0?'Frage zum Video':'Kurze Frage')));karte.appendChild(el('p','frage-text',f.frage));
  if(f.art==='offen'){var ta=el('textarea','offen');ta.rows=4;ta.setAttribute('aria-label','Deine Antwort');karte.appendChild(ta);var ok=el('button','knopf weiter','Fertig – Erwartung zeigen');ok.type='button';karte.appendChild(ok);ta.focus();
   ok.addEventListener('click',function(){ok.disabled=true;ta.readOnly=true;fetch('/v/'+k+'/antwort',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({frage:f.id,wahl:-1})}).then(function(r){return r.json()}).then(function(a){beantwortet[f.id]=true;zeichne();if(a.erklaerung){karte.appendChild(el('p','rueck','Erwartung: '+a.erklaerung))}var w=el('button','knopf weiter','Weiter');w.type='button';w.addEventListener('click',function(){box.hidden=true;weiter()});karte.appendChild(w);w.focus()},function(){box.hidden=true;weiter()})});return}
  var liste=el('div','optionen'),fertig=false;
  f.optionen.forEach(function(o,i){var b=el('button','knopf',o);b.type='button';b.addEventListener('click',function(){if(fertig)return;fertig=true;
   fetch('/v/'+k+'/antwort',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({frage:f.id,wahl:i})}).then(function(r){return r.json()}).then(function(a){
    beantwortet[f.id]=true;zeichne();var kn=liste.querySelectorAll('button');for(var j=0;j<kn.length;j++){kn[j].disabled=true;if(j===a.loesung)kn[j].classList.add('richtig')}
    if(!a.richtig)b.classList.add('falsch');
    karte.appendChild(el('p','rueck',(a.richtig?'Richtig! ':'Nicht ganz. ')+(a.erklaerung||'')));
    var w=el('button','knopf weiter','Weiter');w.type='button';w.addEventListener('click',function(){box.hidden=true;weiter()});karte.appendChild(w);w.focus()
   },function(){box.hidden=true;weiter()})});liste.appendChild(b)});
  karte.appendChild(liste);liste.querySelector('button').focus()}
 function fragenNacheinander(rest){if(!rest.length)return;var f=rest[0];if(beantwortet[f.id])return fragenNacheinander(rest.slice(1));frageZeigen(f,function(){fragenNacheinander(rest.slice(1))})}
 if(d.drehbuch&&d.hatTon){film(d)}
 else if(d.hatDatei){var v=$('video'),tl=d.teile||[],tn=0;v.hidden=false;v.src='/v/'+k+'/video';$('folie').hidden=true;$('steuer').hidden=true;if(tl.length>1){var nav=$('teile');nav.hidden=false;var zeig=function(i,los){tn=i;v.src='/v/'+k+'/video/'+i;[].forEach.call(nav.children,function(b,j){b.setAttribute('aria-current',j===i?'true':'false')});if(los)v.play().catch(function(){})};tl.forEach(function(t,i){var b=document.createElement('button');b.type='button';b.textContent=(i+1)+'. '+t.titel;b.addEventListener('click',function(){zeig(i,true)});nav.appendChild(b)});zeig(0,false)}var vt=0;v.addEventListener('timeupdate',function(){var t=v.currentTime;if(!v.seeking&&zeitPruefen(vt,t,tn,function(f){v.pause();frageZeigen(f,function(){v.play().catch(function(){})})})){vt=t;return}vt=t});v.addEventListener('seeked',function(){vt=v.currentTime});v.addEventListener('loadedmetadata',function(){if(isFinite(v.duration))markenSetzen(v.duration,zeitFr.filter(function(f){return (f.teil||0)===tn}).map(function(f){return {f:f,t:f.zeit}}))});
 v.addEventListener('ended',function(){if(tn<tl.length-1)zeig(tn+1,true);else fragenNacheinander(nachFr)})}
 else if(d.link&&d.link.youtube){youtube(d)}
 else if(d.link){$('folie').innerHTML='';var a=el('a','knopf','Video öffnen');a.href=d.link.url;a.target='_blank';a.rel='noopener noreferrer';$('folie').appendChild(a);$('steuer').hidden=true;
  if(fragen.length){var q=el('button','knopf','Fragen zum Video');q.type='button';q.addEventListener('click',function(){fragenNacheinander(fragen)});$('folie').appendChild(q)}}
 else if(d.drehbuch){folieZeigen(d.drehbuch[0],0);$('steuer').hidden=true}
 function youtube(d){
  var L=d.link,f=$('folie'),MERK='schulapps-yt-ok';$('steuer').hidden=true;f.innerHTML='';f.className='yt-zustimmung';
  if(L.quelle){var q=$('quelle');q.textContent='Quelle: '+L.quelle;q.hidden=false}
  var laden=function(){f.innerHTML='';f.className='yt';var u='https://www.youtube-nocookie.com/embed/'+L.youtube+'?enablejsapi=1&rel=0&playsinline=1&modestbranding=1&origin='+encodeURIComponent(location.origin)+(L.start?'&start='+L.start:'')+(L.ende?'&end='+L.ende:'');
   var fr=document.createElement('iframe');fr.src=u;fr.title='Video';fr.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');fr.setAttribute('allowfullscreen','');fr.setAttribute('referrerpolicy','strict-origin-when-cross-origin');f.appendChild(fr);
   var sende=function(o){try{fr.contentWindow.postMessage(JSON.stringify(o),'https://www.youtube-nocookie.com')}catch(e){}};
   var t0=L.start||0,lief=false,ende=false;
   fr.addEventListener('load',function(){sende({event:'listening',id:1,channel:'widget'});setTimeout(function(){sende({event:'listening',id:1,channel:'widget'})},800)});
   window.addEventListener('message',function(e){if(e.origin!=='https://www.youtube-nocookie.com')return;var m;try{m=JSON.parse(e.data)}catch(x){return}if(!m||!m.info)return;
    if(typeof m.info.currentTime==='number'){var t=m.info.currentTime;if(lief&&zeitPruefen(t0,t,0,function(fr2){sende({event:'command',func:'pauseVideo',args:[]});frageZeigen(fr2,function(){sende({event:'command',func:'playVideo',args:[]})})})){t0=t;return}t0=t}
    if(m.info.playerState===1)lief=true;
    if(m.info.playerState===0&&!ende){ende=true;fragenNacheinander(nachFr)}});
   nachButton($('nachher'))};
  try{if(localStorage.getItem(MERK)==='1')return laden()}catch(e){}
  var box=el('div','zustimmung');box.appendChild(el('h2',null,'Video von YouTube'));
  box.appendChild(el('p',null,'Beim Abspielen wird das Video von YouTube (Google) geladen. Dabei werden Daten wie deine IP-Adresse an YouTube übertragen. Erst nach deinem Klick wird eine Verbindung aufgebaut.'));
  var lab=el('label');var cb=document.createElement('input');cb.type='checkbox';lab.appendChild(cb);lab.appendChild(document.createTextNode(' Auf diesem Gerät merken'));box.appendChild(lab);
  var b=el('button','knopf','Video laden');b.type='button';b.id='yt-laden';b.addEventListener('click',function(){try{if(cb.checked)localStorage.setItem(MERK,'1')}catch(e){}laden()});box.appendChild(b);
  var a2=el('a',null,'Stattdessen auf YouTube öffnen');a2.href=L.url;a2.target='_blank';a2.rel='noopener noreferrer';box.appendChild(a2);f.appendChild(box)}
 function folieZeigen(s,nr){var f=$('folie');f.innerHTML='';if(!s)return;f.setAttribute('data-art',s.art);f.className=s.clip?'mit-clip':'';
  var tx=el('div','text');f.appendChild(tx);tx.appendChild(el('h2',null,s.ueberschrift));var ul=el('ul');
  (s.punkte||[]).forEach(function(p){var li=el('li');var teile=[p];(s.hervorheben||[]).forEach(function(h){if(!h)return;var neu=[];teile.forEach(function(t){if(typeof t!=='string'){neu.push(t);return}var i,r=t;while((i=r.toLowerCase().indexOf(h.toLowerCase()))>=0){neu.push(r.slice(0,i));neu.push({h:r.slice(i,i+h.length)});r=r.slice(i+h.length)}neu.push(r)});teile=neu});
   teile.forEach(function(t){if(typeof t==='string')li.appendChild(document.createTextNode(t));else li.appendChild(el('mark',null,t.h))});ul.appendChild(li)});
  tx.appendChild(ul);
  if(s.clip){var c=el('video','clip');c.muted=true;c.loop=true;c.autoplay=true;c.playsInline=true;c.setAttribute('playsinline','');c.setAttribute('aria-hidden','true');c.src='/v/'+k+'/clip/'+nr;f.appendChild(c);var p=c.play();if(p&&p.catch)p.catch(function(){})}}
 function film(d){
  var a=$('ton'),z=d.zeitmarken||[],n=d.drehbuch.length,jetzt=-1,halt={};
  a.src='/v/'+k+'/ton.mp3';
  if(d.sprecher){var sp=$('sprecher');sp.muted=true;sp.src='/v/'+k+'/sprecher';sp.hidden=false;$('folie').classList.add('mit-sprecher');$('sprecherwahl').hidden=false;
   var gleich=function(){if(Math.abs(sp.currentTime-a.currentTime)>0.4)sp.currentTime=a.currentTime};
   a.addEventListener('play',function(){gleich();var p=sp.play();if(p&&p.catch)p.catch(function(){})});
   a.addEventListener('pause',function(){sp.pause()});a.addEventListener('seeked',gleich);a.addEventListener('timeupdate',function(){if(!a.paused)gleich()});
   a.addEventListener('ratechange',function(){sp.playbackRate=a.playbackRate});
   $('sp').addEventListener('change',function(){sp.hidden=!$('sp').checked;$('buehne').classList.toggle('ohne-sprecher',!$('sp').checked)})}
  fragen.forEach(function(f){if(nachFr.indexOf(f)<0)halt[f.nachSzene]=f});
  var kap=$('kapitel'),hatKap=false;d.drehbuch.forEach(function(s,i){if(s.kapitel&&(i===0||s.kapitel!==d.drehbuch[i-1].kapitel)){hatKap=true;var b=el('button','chip','Kapitel '+s.kapitel+': '+s.ueberschrift);b.type='button';b.addEventListener('click',function(){a.currentTime=z[i]||0;a.play()});kap.appendChild(b)}});kap.hidden=!hatKap;
  function szene(t){var i=0;for(var j=0;j<z.length;j++)if(t>=z[j])i=j;return Math.min(i,n-1)}
  a.addEventListener('timeupdate',function(){var i=szene(a.currentTime);
   if(jetzt>=0&&i>jetzt&&halt[jetzt]&&!beantwortet[halt[jetzt].id]){var f=halt[jetzt];a.pause();a.currentTime=Math.max(0,(z[i]||0)-0.05);frageZeigen(f,function(){a.play()});return}
   if(i!==jetzt){jetzt=i;folieZeigen(d.drehbuch[i],i);if(d.sprecher&&$('sp').checked)$('folie').classList.add('mit-sprecher');$('untertitel').textContent=$('ut').checked?(d.transkript||[])[i]||'':'';$('stand').textContent='Folie '+(i+1)+' von '+n}});
  a.addEventListener('ended',function(){var f=halt[n-1];if(f&&!beantwortet[f.id])frageZeigen(f,function(){fragenNacheinander(nachFr)});else fragenNacheinander(nachFr)});
  $('ut').addEventListener('change',function(){$('untertitel').textContent=$('ut').checked&&jetzt>=0?(d.transkript||[])[jetzt]||'':''});
  $('tempo').addEventListener('change',function(){a.playbackRate=Number($('tempo').value)||1});
  if(d.sekunden)markenSetzen(d.sekunden,waehr.map(function(f){return {f:f,t:z[f.nachSzene+1]!=null?z[f.nachSzene+1]:d.sekunden}}));
  folieZeigen(d.drehbuch[0],0);if(d.sprecher)$('folie').classList.add('mit-sprecher');$('stand').textContent='Folie 1 von '+n}
}})()`
const SEITEN_HASH = `'sha256-${createHash('sha256').update(SEITEN_JS).digest('base64')}'`

// YouTube (12.12.2026): nur der Rahmen von youtube-nocookie.com – kein fremdes Skript in der Seite (Steuerung per postMessage)
export const videoCsp = `default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; script-src ${SEITEN_HASH}; base-uri 'none'; form-action 'none'`

export function videoSeite(kennung: string, titel: string): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(titel || 'Lernvideo')}</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; min-height: 100vh; font: 17px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; background: #11181d; color: #e6edf1; padding: 16px; box-sizing: border-box; }
main { max-width: 880px; margin: 0 auto; }
h1 { font-size: 1.25rem; margin: 4px 0 14px; }
[hidden] { display: none !important; }
#folie { background: #fdfcf7; color: #1d2329; border-radius: 14px; aspect-ratio: 16/9; padding: 5% 6%; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; justify-content: center; }
#folie h2 { font-size: clamp(1.2rem, 3.6vw, 2.2rem); margin: 0 0 .6em; color: #1b4f72; }
#folie[data-art="titel"] { text-align: center; } #folie[data-art="titel"] ul { list-style: none; padding: 0; } #folie[data-art="titel"] h2 { font-size: clamp(1.5rem, 5vw, 3rem); }
#folie[data-art="merksatz"] { background: #fff6d6; } #folie[data-art="merksatz"] h2 { color: #8a5a00; }
#folie ul { margin: 0; padding-left: 1.2em; font-size: clamp(1rem, 2.6vw, 1.6rem); } #folie li { margin: .35em 0; }
#folie mark { background: #ffe08a; color: inherit; padding: 0 .15em; border-radius: 3px; }
#folie .knopf { align-self: center; margin: 8px; }
#buehne { position: relative; }
#folie.mit-clip { flex-direction: row; align-items: flex-start; gap: 4%; }
#folie.mit-clip .text { flex: 1; align-self: center; }
#folie .clip { width: 46%; aspect-ratio: 16/9; border-radius: 10px; object-fit: cover; background: #e9e6dc; flex: none; }
#folie.mit-sprecher:not(.mit-clip) { padding-right: 28%; }
#buehne.ohne-sprecher #folie.mit-sprecher:not(.mit-clip) { padding-right: 6%; }
#sprecher { position: absolute; right: 2%; bottom: 3%; width: 22%; aspect-ratio: 1; object-fit: cover; border-radius: 14px; background: #fdfcf7; box-shadow: 0 4px 16px rgba(0,0,0,.35); }
#sprecher[hidden] { display: none; }
video { width: 100%; border-radius: 14px; background: #000; }
#ziel { margin: -4px 0 12px; opacity: .8; }
#folie.yt { padding: 0; background: #000; } #folie.yt iframe { width: 100%; height: 100%; border: 0; display: block; }
#folie.yt-zustimmung { background: #1b252c; color: #e6edf1; text-align: center; align-items: center; }
.zustimmung { max-width: 520px; display: grid; gap: 10px; justify-items: center; } .zustimmung h2 { margin: 0; color: #e6edf1 !important; font-size: 1.2rem !important; }
.zustimmung p { margin: 0; font-size: .95rem; } .zustimmung a { color: #8cc8ff; font-size: .85rem; }
#quelle { font-size: .8rem; opacity: .7; margin: 6px 0 0; } #nachher { margin-top: 10px; }
textarea.offen { width: 100%; box-sizing: border-box; font: inherit; background: #1b252c; color: #e6edf1; border: 1px solid #5a7484; border-radius: 10px; padding: 8px; }
#teile { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
#teile button { font: inherit; padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(127,127,127,.5); background: transparent; color: inherit; cursor: pointer; }
#teile button[aria-current="true"] { background: #4c6ef5; border-color: #4c6ef5; color: #fff; }
#untertitel { min-height: 1.5em; margin: 10px 0 0; text-align: center; font-size: 1.05rem; }
#steuer { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 12px; }
#steuer audio { flex: 1 1 320px; }
label { font-size: .9rem; }
select { font: inherit; font-size: .9rem; background: #24323b; color: #e6edf1; border: 1px solid #5a7484; border-radius: 8px; padding: 4px 6px; }
#stand { font-size: .85rem; opacity: .7; }
#kapitel { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.chip { font: inherit; font-size: .8rem; padding: 4px 10px; border-radius: 999px; border: 1px solid #5a7484; background: #1b252c; color: #e6edf1; cursor: pointer; }
#frage { position: fixed; inset: 0; background: rgba(8,12,15,.82); display: grid; place-items: center; align-content: center; gap: 4px; overflow-y: auto; padding: 16px; }
#frage[hidden] { display: none; }
#frage > .karte { max-width: 560px; width: 100%; box-sizing: border-box; background: #1b252c; border: 1px solid #3a4b55; border-radius: 16px; padding: 20px; box-shadow: 0 12px 40px rgba(0,0,0,.55); text-align: left; }
.fortschritt { font-size: .78rem !important; opacity: .7 !important; margin: 0 0 6px !important; text-transform: uppercase; letter-spacing: .05em; }
#marken { position: relative; height: 14px; margin: 8px 0 0; border-radius: 7px; background: rgba(255,255,255,.08); }
#marken span { position: absolute; top: 2px; width: 10px; height: 10px; transform: translateX(-50%) rotate(45deg); background: #f08c00; border-radius: 2px; }
#marken span.ok { background: #4caf7a; }
#frage h2 { margin: 0 0 6px; font-size: 1.1rem; }
.frage-text { font-size: 1.15rem; margin: 0 0 12px; }
.optionen { display: grid; gap: 8px; }
.knopf { font: inherit; padding: 10px 16px; border-radius: 10px; border: 1px solid #5a7484; background: #24323b; color: #e6edf1; cursor: pointer; text-align: left; text-decoration: none; }
.knopf:focus-visible, .chip:focus-visible { outline: 3px solid #8cc8ff; outline-offset: 2px; }
.knopf.richtig { border-color: #4caf7a; background: #1f3d2c; } .knopf.falsch { border-color: #d0605a; background: #43201f; }
.weiter { margin-top: 12px; text-align: center; }
.rueck { margin: 12px 0 0; }
footer { font-size: .8rem; opacity: .65; margin-top: 16px; }
</style>
</head>
<body data-kennung="${esc(kennung)}">
<main>
<h1>${esc(titel || 'Lernvideo')}</h1>
<p id="ziel" hidden></p>
<div id="buehne"><div id="folie" aria-live="polite">Lädt …</div><video id="sprecher" playsinline muted preload="auto" aria-hidden="true" hidden></video></div>
<p id="quelle" hidden></p>
<div id="nachher"></div>
<nav id="teile" aria-label="Teile des Videos" hidden></nav>
<video id="video" controls playsinline preload="metadata" hidden></video>
<div id="marken" aria-hidden="true" hidden></div>
<p id="untertitel" aria-live="polite"></p>
<div id="steuer">
<audio id="ton" controls preload="metadata"></audio>
<label>Tempo <select id="tempo"><option value="0.75">0,75×</option><option value="1" selected>1×</option><option value="1.25">1,25×</option></select></label>
<label><input type="checkbox" id="ut" checked> Untertitel</label>
<label id="sprecherwahl" hidden><input type="checkbox" id="sp" checked> Sprecher</label>
<span id="stand"></span>
</div>
<div id="kapitel" hidden></div>
<footer><span id="ki"></span> Schul-Apps · Lernvideo</footer>
</main>
<div id="frage" role="dialog" aria-modal="true" aria-label="Kurze Frage" hidden></div>
<script>${SEITEN_JS}</script>
</body>
</html>`
}

// ---------------------------------------------------------------- Dateien streamen

function streamen(k: Anfrage, datei: string, mime: string, zaehlen: () => void): void {
  // Aufnahmen, die bis 0.4.391 versehentlich verschlüsselt abgelegt wurden (shims/fs.ts), klar zurückschreiben
  klarZumStreamen(datei)
  const groesse = statSync(datei).size
  const bereich = /^bytes=(\d*)-(\d*)$/.exec(String(k.req.headers.range ?? ''))
  if (bereich) {
    const start = bereich[1] ? Number(bereich[1]) : Math.max(0, groesse - Number(bereich[2]))
    const ende = bereich[1] && bereich[2] ? Math.min(groesse - 1, Number(bereich[2])) : groesse - 1
    if (start >= groesse || start > ende) {
      k.res.writeHead(416, { 'content-range': `bytes */${groesse}` }).end()
      return
    }
    if (start === 0) zaehlen()
    k.res.writeHead(206, {
      'content-type': mime,
      'content-range': `bytes ${start}-${ende}/${groesse}`,
      'accept-ranges': 'bytes',
      'content-length': ende - start + 1,
      'cache-control': 'no-cache'
    })
    createReadStream(datei, { start, end: ende }).pipe(k.res)
    return
  }
  zaehlen()
  k.res.writeHead(200, { 'content-type': mime, 'accept-ranges': 'bytes', 'content-length': groesse, 'cache-control': 'no-cache' })
  createReadStream(datei).pipe(k.res)
}

/** Ton liegt bei den Hörtexten (audio:speak mit Kennung lv-<id>) – auch im Hörtext-Papierkorb */
function tonDatei(nutzerId: string, fileName: string): string | null {
  if (!/^[A-Za-z0-9_-]{1,80}\.mp3$/.test(fileName)) return null
  for (const teil of [[fileName], ['korb', fileName]]) {
    const p = join(nutzerOrdner(nutzerId), 'hoertexte', ...teil)
    if (existsSync(p)) return p
  }
  return null
}

function videoDatei(nutzerId: string, fileName: string): string | null {
  if (!/^[A-Za-z0-9_-]{4,64}\.(mp4|webm|mov)$/.test(fileName)) return null
  const p = join(nutzerOrdner(nutzerId), 'lernvideo-medien', fileName)
  return existsSync(p) ? p : null
}

// ---------------------------------------------------------------- Stand für die Lehrkraft

export interface VideoStand {
  kennung: string
  abrufe: number
  fragen: Record<string, { antworten: number; richtig: number; konten: number }>
}

export function standFuer(nutzerId: string): Record<string, VideoStand> {
  const freigaben = db().prepare('SELECT kennung, video_id, abrufe FROM lernvideo_freigaben WHERE nutzer_id = ?').all(nutzerId) as unknown as {
    kennung: string
    video_id: string
    abrufe: number
  }[]
  const out: Record<string, VideoStand> = {}
  for (const f of freigaben) {
    const zeilen = db()
      .prepare(
        "SELECT frage_id, COUNT(*) AS antworten, SUM(richtig) AS richtig, COUNT(DISTINCT CASE WHEN konto <> '' THEN konto END) AS konten FROM lernvideo_antworten WHERE kennung = ? GROUP BY frage_id"
      )
      .all(f.kennung) as unknown as { frage_id: string; antworten: number; richtig: number; konten: number }[]
    out[f.video_id] = {
      kennung: f.kennung,
      abrufe: f.abrufe,
      fragen: Object.fromEntries(zeilen.map((z) => [z.frage_id, { antworten: z.antworten, richtig: z.richtig ?? 0, konten: z.konten }]))
    }
  }
  return out
}

const istSchuelerKonto = (n: NutzerInfo | undefined): boolean => n?.rolle === 'schueler'

// ---------------------------------------------------------------- Upload und Vorschau der Lehrkraft

const MIME_VON_ENDUNG: Record<string, string> = Object.fromEntries(Object.entries(LERNVIDEO_MIME_ENDUNG).map(([m, e]) => [e, m]))

/**
 * Videodatei hochladen (10.12.2026): Rohdaten im Körper, gestreamt in eine Zwischendatei, erst vollständig unter dem
 * endgültigen Namen. Grenze schon beim Empfang (Content-Length und mitgezählt). Videos enthalten keine Namen und werden
 * – wie alle Medien – unverschlüsselt abgelegt, damit sie gestreamt werden können (shims/fs.ts).
 */
async function hochladen(k: Anfrage, nutzerId: string): Promise<void> {
  const { req, res, url } = k
  const id = String(url.searchParams.get('id') ?? '')
  const mime = String(url.searchParams.get('mime') ?? '')
  const endung = LERNVIDEO_MIME_ENDUNG[mime]
  // Weitere Teile (12.12.2026): <id>-t<teil>.<endung>
  const teil = String(url.searchParams.get('teil') ?? '')
  if (!gueltigeId(id) || (teil && !gueltigeTeilKennung(teil))) return json(res, 400, { fehler: 'Ungültige Kennung (Lernvideo).' })
  const basis = teil ? `${id}-t${teil}` : id
  if (!endung) return json(res, 415, { fehler: 'Nur Videos im Format MP4, WebM oder MOV.' })
  const zuGross = { fehler: `Das Video ist zu groß (höchstens ${Math.round(LERNVIDEO_MAX_BYTES / 1024 / 1024)} MB). Bitte kürzer oder kleiner exportieren.` }
  const angesagt = Number(req.headers['content-length'])
  if (Number.isFinite(angesagt) && angesagt > LERNVIDEO_MAX_BYTES) {
    json(res, 413, zuGross)
    req.resume()
    return
  }
  const ordner = join(nutzerOrdner(nutzerId), 'lernvideo-medien')
  mkdirSync(ordner, { recursive: true })
  const fileName = `${basis}.${endung}`
  const ziel = join(ordner, fileName)
  const zwischen = `${ziel}.${randomBytes(6).toString('hex')}.hochladen`
  const ergebnis = await new Promise<{ bytes: number } | { fehler: string; code: number }>((fertig) => {
    let bytes = 0
    let aus = false
    const ende = (e: { bytes: number } | { fehler: string; code: number }): void => {
      if (aus) return
      aus = true
      fertig(e)
    }
    const datei = createWriteStream(zwischen)
    req.on('data', (teil: Buffer) => {
      bytes += teil.length
      if (bytes > LERNVIDEO_MAX_BYTES) {
        req.unpipe(datei)
        datei.destroy()
        ende({ fehler: zuGross.fehler, code: 413 })
      }
    })
    req.on('aborted', () => (datei.destroy(), ende({ fehler: 'Das Hochladen wurde abgebrochen.', code: 400 })))
    req.on('error', () => (datei.destroy(), ende({ fehler: 'Das Hochladen ist fehlgeschlagen.', code: 400 })))
    datei.on('error', () => ende({ fehler: 'Die Datei ließ sich nicht speichern.', code: 500 }))
    datei.on('finish', () => ende({ bytes }))
    req.pipe(datei)
  })
  if ('fehler' in ergebnis) {
    rmSync(zwischen, { force: true })
    return json(res, ergebnis.code, { fehler: ergebnis.fehler })
  }
  if (!ergebnis.bytes) {
    rmSync(zwischen, { force: true })
    return json(res, 400, { fehler: 'Die Videodatei ist leer.' })
  }
  // Andere Endung derselben Kennung entfernen, dann übernehmen
  for (const e of Object.values(LERNVIDEO_MIME_ENDUNG)) if (e !== endung) rmSync(join(ordner, `${basis}.${e}`), { force: true })
  renameSync(zwischen, ziel)
  json(res, 200, { fileName, bytes: ergebnis.bytes, mime })
}

/**
 * Angaben zu einem YouTube-Video über oEmbed (12.12.2026, wie in GyWem Aviation): Titel und Kanal für die Quellenangabe.
 * Es geht nur die Video-Kennung an YouTube, keine Daten der Lehrkraft. Testbetrieb (KI-Attrappe): feste Angaben.
 */
async function youtubeAngaben(id: string): Promise<{ titel: string; kanal: string; quelle: string; einbettbar: true } | null> {
  const quelle = (kanal: string): string => `${kanal ? `Kanal „${kanal}“ · ` : ''}youtube.com/watch?v=${id}`
  if (process.env.SCHULAPPS_KI_ATTRAPPE) return { titel: 'Testvideo', kanal: 'Testkanal', quelle: quelle('Testkanal'), einbettbar: true }
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, {
      signal: AbortSignal.timeout(8000),
      headers: { 'user-agent': 'Schul-Apps' }
    })
    if (!r.ok) return null
    const d = (await r.json()) as { title?: unknown; author_name?: unknown }
    const titel = typeof d.title === 'string' ? d.title.slice(0, 200) : ''
    const kanal = typeof d.author_name === 'string' ? d.author_name.slice(0, 120) : ''
    return { titel, kanal, quelle: quelle(kanal), einbettbar: true }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- Für Lernende (12.12.2026)

/** Alle für Lernende freigegebenen Videos einer Lehrkraft (nicht im Papierkorb, mit Inhalt) */
export function freieVideosDer(lehrkraftId: string): Lernvideo[] {
  const ordner = join(nutzerOrdner(lehrkraftId), 'lernvideos')
  if (!existsSync(ordner)) return []
  const aus: Lernvideo[] = []
  for (const f of readdirSync(ordner)) {
    if (!f.endsWith('.json')) continue
    const v = videoLesen({ nutzer_id: lehrkraftId, video_id: f.slice(0, -5) })
    if (!v || v.geloescht || !fuerLernendeFrei(v)) continue
    const hatInhalt = v.art === 'erklaerfilm' ? Boolean(v.ton || v.drehbuch?.length) : v.art === 'datei' ? Boolean(v.datei) : Boolean(v.link?.url)
    if (hatInhalt) aus.push(v)
  }
  return aus
}

function fuerLernende(lehrkraftId: string, v: Lernvideo, zugewiesen: boolean): VideoFuerLernende {
  const sek = v.ton?.sekunden ?? v.datei?.sekunden ?? (v.link ? (zeitSekunden(v.link.ende) ?? 0) - (zeitSekunden(v.link.start) ?? 0) : 0)
  return {
    titel: v.titel,
    adresse: `/v/${videoFreigabe(lehrkraftId, v.id)}`,
    art: v.art,
    ...(sek > 0 ? { sekunden: sek } : {}),
    ...(v.ichKann?.trim() ? { ichKann: v.ichKann.trim() } : {}),
    themen: (v.zuordnungen ?? []).filter((z) => z.art === 'thema').map(zuordnungText),
    zugewiesen
  }
}

/**
 * Videos zu einer Grammatik-Freigabe (Grammatik-Kurs der Lernenden): die freigegebenen Videos der Lehrkraft, die einer
 * der Formen (Katalogkennungen der Freigabe) zugeordnet sind.
 */
export function videosZurGrammatik(lehrkraftId: string, kennungen: readonly string[]): VideoFuerLernende[] {
  if (!kennungen.length) return []
  return freieVideosDer(lehrkraftId)
    .filter((v) => passtZurForm(v, kennungen))
    .map((v) => fuerLernende(lehrkraftId, v, false))
}

/**
 * Videos im Fach-Ordner der Lern-App: je Lerngruppe des Kindes in diesem Fach die freigegebenen Videos ihrer Lehrkraft,
 * die der Lerngruppe zugewiesen sind ODER einem Lehrplan-Thema des Fachs (für den Jahrgang der Lerngruppe) zugeordnet.
 */
export function videosImFach(ich: Pick<NutzerInfo, 'benutzer' | 'gruppen'>, fach: string): VideoFuerLernende[] {
  const fachId = fachAusName(fach)?.id
  const aus = new Map<string, VideoFuerLernende>()
  const proLehrkraft = new Map<string, Lernvideo[]>()
  for (const g of alleLerngruppen()) {
    if (g.fach !== fach && fachAusName(g.fach)?.id !== fachId) continue
    if (!gehoertZu(g, ich)) continue
    const jg = jahrgangAus(g.name)
    if (!proLehrkraft.has(g.lehrkraft_id)) proLehrkraft.set(g.lehrkraft_id, freieVideosDer(g.lehrkraft_id))
    for (const v of proLehrkraft.get(g.lehrkraft_id)!) {
      const zugewiesen = Boolean(v.gruppen?.some((x) => x.id === g.id))
      const perThema = (v.zuordnungen ?? []).some((z) => z.art === 'thema' && z.fachId === fachId && (!z.jahrgang || !jg || z.jahrgang === jg))
      if (!zugewiesen && !perThema) continue
      const schluessel = `${g.lehrkraft_id}/${v.id}`
      const alt = aus.get(schluessel)
      if (!alt || (zugewiesen && !alt.zugewiesen)) aus.set(schluessel, fuerLernende(g.lehrkraft_id, v, zugewiesen))
    }
  }
  return [...aus.values()].sort((a, b) => Number(b.zugewiesen) - Number(a.zugewiesen) || a.titel.localeCompare(b.titel, 'de', { numeric: true }))
}

/** Orte in Klartext: Grammatik-Kurse (Form-Zuordnung), Fach-Ordner der zugewiesenen bzw. über das Thema passenden Lerngruppen */
export function orteVon(lehrkraftId: string, v: Lernvideo): string[] {
  const orte: string[] = []
  const kennungen = (v.zuordnungen ?? []).filter((z) => z.art === 'form')
  if (kennungen.length)
    for (const k of grammatikKurseDer(lehrkraftId))
      if (passtZurForm(v, k.kennungen)) orte.push(`Grammatik-Kurs „${k.titel}“${k.gruppe ? ` (${k.gruppe})` : ''}`)
  const gesehen = new Set<string>()
  for (const g of v.gruppen ?? []) {
    const lg = lerngruppe(g.id)
    if (!lg) continue
    gesehen.add(lg.id)
    orte.push(`Lern-App, Ordner ${lg.fach} (${lg.name})`)
  }
  const fachId = v.ziel.fachId
  for (const z of v.zuordnungen ?? []) {
    if (z.art !== 'thema' || z.fachId !== fachId) continue
    for (const g of alleLerngruppen()) {
      if (g.lehrkraft_id !== lehrkraftId || gesehen.has(g.id) || fachAusName(g.fach)?.id !== fachId) continue
      const jg = jahrgangAus(g.name)
      if (z.jahrgang && jg && z.jahrgang !== jg) continue
      gesehen.add(g.id)
      orte.push(`Lern-App, Ordner ${g.fach} (${g.name}) – über das Thema „${z.name}“`)
    }
  }
  return orte
}

// ---------------------------------------------------------------- Route

export async function lernvideoRoute(k: Anfrage): Promise<boolean> {
  const { req, res, url, sitzung } = k
  if (url.pathname === '/server/lernvideo/stand' && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    return json(res, 200, standFuer(sitzung.nutzer.id)), true
  }
  // Wo Lernende das Video finden (12.12.2026, Schritt „Teilen“ im Editor)
  if (url.pathname === '/server/lernvideo/orte' && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    const v = videoLesen({ nutzer_id: sitzung.nutzer.id, video_id: String(url.searchParams.get('id') ?? '').slice(0, 80) })
    if (!v) return json(res, 404, { fehler: 'Lernvideo nicht gefunden.' }), true
    return json(res, 200, { orte: orteVon(sitzung.nutzer.id, v), frei: fuerLernendeFrei(v) }), true
  }
  if (url.pathname === '/s/api/lernvideos' && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    const fach = String(url.searchParams.get('fach') ?? '').slice(0, 80)
    // Eigene Hörtexte (12.12.2026) mit derselben Regel im selben Ordner
    return json(res, 200, { videos: fach ? [...videosImFach(sitzung.nutzer, fach), ...hoertexteImFach(sitzung.nutzer, fach)] : [] }), true
  }
  if (url.pathname === '/server/hoertext/orte' && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    const id = String(url.searchParams.get('id') ?? '')
    const h = eigeneHoertexteDer(sitzung.nutzer.id).find((x) => x.id === id)
    if (!h) return json(res, 404, { fehler: 'Hörtext nicht gefunden.' }), true
    return json(res, 200, { orte: orteVon(sitzung.nutzer.id, h as unknown as Lernvideo), frei: fuerLernendeFrei(h) }), true
  }
  if (url.pathname === '/server/lernvideo/youtube' && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    const id = youtubeKennung(String(url.searchParams.get('url') ?? ''))
    if (!id) return json(res, 400, { fehler: 'Das ist keine YouTube-Adresse.' }), true
    const a = await youtubeAngaben(id)
    return a ? json(res, 200, a) : json(res, 502, { fehler: 'YouTube hat keine Angaben geliefert (Video privat, gelöscht oder nicht einbettbar?).' }), true
  }
  if (url.pathname === '/server/lernvideo/upload' && req.method === 'POST') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    // Nur aus der App (die Kopfzeile erzwingt bei fremden Seiten eine CORS-Vorabfrage)
    if (typeof req.headers['x-schulapps-token'] !== 'string') return json(res, 403, { fehler: 'Nur aus der App.' }), true
    await hochladen(k, sitzung.nutzer.id)
    return true
  }
  const medien = /^\/server\/lernvideo\/medien\/([A-Za-z0-9_-]{4,64}\.(mp4|webm|mov))$/.exec(url.pathname)
  if (medien && req.method === 'GET') {
    if (!sitzung) return json(res, 401, { fehler: 'Nicht angemeldet.' }), true
    if (sitzung.nutzer.rolle === 'schueler') return json(res, 403, { fehler: 'Nur für Lehrkräfte.' }), true
    const p = videoDatei(sitzung.nutzer.id, medien[1])
    if (!p) return json(res, 404, { fehler: 'Datei nicht gefunden.' }), true
    streamen(k, p, MIME_VON_ENDUNG[medien[2]] ?? 'video/mp4', () => undefined)
    return true
  }
  const m = /^\/v\/([A-Za-z0-9_-]+)(?:\/(daten\.json|ton\.mp3|video(?:\/\d{1,2})?|sprecher|antwort|clip\/\d{1,3}))?$/.exec(url.pathname)
  if (!m) return false
  const teil = m[2] ?? ''
  if (teil === 'antwort' ? req.method !== 'POST' : req.method !== 'GET') return false
  const nicht = (code = 404): boolean => (
    res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end('Dieses Lernvideo ist nicht (mehr) verfügbar.'), true
  )
  const f = finde(m[1])
  if (!f) return nicht()
  const v = videoLesen(f)
  if (!v) return nicht(410)
  // Freigabe je Video (12.12.2026, abgestimmt): vor „Für Lernende freigeben“ nur die Lehrkraft selbst (angemeldet)
  if (!fuerLernendeFrei(v) && sitzung?.nutzer.id !== f.nutzer_id) {
    res.writeHead(403, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'"
    })
    res.end(
      `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Noch nicht freigegeben</title><body style="font:17px system-ui,sans-serif;background:#11181d;color:#e6edf1;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;text-align:center"><div><h1 style="font-size:1.3rem">Dieses Lernvideo ist noch nicht freigegeben.</h1><p>Deine Lehrkraft schaltet es frei, sobald es fertig ist.</p></div></body></html>`
    )
    return true
  }
  if (!teil) {
    // Referrer für den YouTube-Rahmen (ohne ihn meldet YouTube „Fehler 153“ – Befund aus GyWem Aviation): nur die Herkunft
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': videoCsp,
      'referrer-policy': 'strict-origin-when-cross-origin'
    })
    res.end(videoSeite(m[1], v.titel))
    return true
  }
  const zaehlen = (): void => void db().prepare('UPDATE lernvideo_freigaben SET abrufe = abrufe + 1 WHERE kennung = ?').run(m[1])
  if (teil === 'daten.json') {
    const sprache = fachVon(v.ziel.fachId)?.sprache ?? 'de'
    // Links ohne Datei/Ton zählen beim Laden der Daten
    if (v.art === 'link') zaehlen()
    return json(res, 200, oeffentlicheFassung(v, sprache)), true
  }
  if (teil === 'ton.mp3') {
    const p = v.ton ? tonDatei(f.nutzer_id, v.ton.fileName) : null
    if (!p) return nicht(410)
    streamen(k, p, 'audio/mpeg', zaehlen)
    return true
  }
  // Videodatei: /video = erster Teil, /video/<nr> = Teil nr (ab 0; mehrere Dateien seit 12.12.2026). Gezählt wird nur der erste.
  const vt = /^video(?:\/(\d{1,2}))?$/.exec(teil)
  if (vt) {
    const nr = Number(vt[1] ?? 0)
    const t = teileVon(v)[nr]
    const p = t ? videoDatei(f.nutzer_id, t.fileName) : null
    if (!p) return nicht(410)
    streamen(k, p, t!.mime || 'video/mp4', nr === 0 ? zaehlen : () => undefined)
    return true
  }
  if (teil === 'sprecher') {
    // Kein Zählen: der Ton zählt den Abruf schon
    const p = sprecherBereit(v) ? videoDatei(f.nutzer_id, v.sprecher!.fileName!) : null
    if (!p) return nicht(410)
    streamen(k, p, 'video/mp4', () => undefined)
    return true
  }
  if (teil.startsWith('clip/')) {
    const s = v.art === 'erklaerfilm' ? v.drehbuch?.[Number(teil.slice(5))] : undefined
    const p = s?.clip ? videoDatei(f.nutzer_id, s.clip.fileName) : null
    if (!p) return nicht(410)
    streamen(k, p, 'video/mp4', () => undefined)
    return true
  }
  // Antwort auf eine Kontrollfrage
  const b = ((await k.koerper()) ?? {}) as { frage?: unknown; wahl?: unknown }
  const erg = v.fragenAn ? antwortPruefen(v, String(b.frage ?? ''), Number(b.wahl)) : null
  if (!erg) return json(res, 404, { fehler: 'Frage nicht gefunden.' }), true
  const konto = istSchuelerKonto(sitzung?.nutzer) ? sitzung!.nutzer.id : ''
  db()
    .prepare('INSERT INTO lernvideo_antworten (kennung, frage_id, konto, richtig, zeit) VALUES (?, ?, ?, ?, ?)')
    .run(m[1], String(b.frage), konto, erg.richtig ? 1 : 0, new Date().toISOString())
  return json(res, 200, erg), true
}
