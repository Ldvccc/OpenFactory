#!/usr/bin/env node
// mobile-app.mjs — Mini webapp mobile pour technicien d'usine (OpenFactory).
// Node 18+, zéro dépendance npm. Page HTML embarquée.
//
// Elle ne parle qu'à l'API du service ops (agents/ops/server.py, port 8001) : plus de
// badge_state.json, plus d'appel à la commande `openclaw`. Elle peut donc tourner sur n'importe
// quel hôte du LAN (le téléphone doit juste être sur le même réseau).
//
// Variables d'environnement (toutes optionnelles) :
//   OPS_URL       base de l'API ops            (défaut: http://127.0.0.1:8001)
//   BADGE_ID      badge de ce technicien       (défaut: B-MAINT-1 ; voir GET /badges)
//   PORT          port d'écoute                (défaut: 3000)
//   HOST          interface d'écoute           (défaut: 0.0.0.0)
//   JOURNAL_FILE  journal local append-only    (défaut: ./journal.jsonl ; export CSV)
//   PIN           code d'accès 6 chiffres      (défaut: généré aléatoirement)

import http from 'node:http';
import { readFile, appendFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { networkInterfaces } from 'node:os';

// ---------- Configuration ----------
function expandHome(p) {
  if (!p) return p;
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

// Charge mobile-app/.env (à côté de ce fichier) sans dépendance npm : KEY=VALUE,
// lignes vides et # ignorées, guillemets optionnels. N'écrase jamais une variable
// déjà présente dans l'environnement (l'env réel reste prioritaire). Le jeton humain
// du jumeau vit ici, jamais en dur ni affiché. Voir .env.example.
function loadDotEnv() {
  let txt;
  try { txt = readFileSync(new URL('./.env', import.meta.url), 'utf8'); } catch { return; }
  for (const line of txt.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][\w.]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let val = m[2];
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(m[1] in process.env)) process.env[m[1]] = val;
  }
}
loadDotEnv();

const CONFIG = {
  OPS_URL: (process.env.OPS_URL || 'http://127.0.0.1:8001').replace(/\/+$/, ''),
  BADGE_ID: process.env.BADGE_ID || 'B-MAINT-1',
  PORT: parseInt(process.env.PORT || '3000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  JOURNAL_FILE: expandHome(process.env.JOURNAL_FILE || path.join(process.cwd(), 'journal.jsonl')),
  // Jumeau : réparation déclenchée par la validation humaine FAIT (jeton humain, jamais exposé au client).
  TWIN_URL: (process.env.TWIN_URL || 'http://127.0.0.1:8080').replace(/\/+$/, ''),
  TWIN_HUMAN_TOKEN: process.env.TWIN_HUMAN_TOKEN || '',
};

// Statuts côté UI → routes ops (POST /tasks/{id}/<route>).
const STATUT_ROUTE = { en_cours: 'progress', fait: 'done', pas_fait: 'refuse' };
const VALID_STATUTS = new Set(Object.keys(STATUT_ROUTE));
// Statut ops → statut carte affiché par le client.
const OPS_TO_CARD = { sent: 'emise', ack: 'emise', en_cours: 'en_cours', done: 'fait', refused: 'pas_fait' };
const ACTIVE_OPS = new Set(['sent', 'ack', 'en_cours']);
const MAX_BODY = 16 * 1024;        // 16 Ko

// PIN : 6 chiffres. Fourni par env (validé) ou généré au démarrage.
function makePin() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}
let PIN = process.env.PIN && /^\d{6}$/.test(process.env.PIN) ? process.env.PIN : makePin();
const PIN_BUF = Buffer.from(PIN, 'utf8');

// ---------- Authentification ----------
// Comparaison à temps constant + limite de tentatives par IP.
const attempts = new Map(); // ip -> { count, lockUntil }
const MAX_ATTEMPTS = 10;
const LOCK_MS = 5 * 60 * 1000;

function constantTimeEqual(a, b) {
  const ab = Buffer.from(String(a), 'utf8');
  // timingSafeEqual exige la même longueur : on compare toujours sur PIN_BUF.length.
  const fixed = Buffer.alloc(PIN_BUF.length);
  ab.copy(fixed); // tronque/pad, longueur constante
  let ok = crypto.timingSafeEqual(fixed, PIN_BUF);
  // Pénalise une longueur différente sans court-circuit temporel.
  if (ab.length !== PIN_BUF.length) ok = false;
  return ok;
}

function checkAuth(req, ip, providedPin) {
  const rec = attempts.get(ip) || { count: 0, lockUntil: 0 };
  const now = Date.now();
  if (rec.lockUntil > now) return { ok: false, locked: true };
  const pin = providedPin != null ? providedPin : (req.headers['x-pin'] || '');
  const ok = constantTimeEqual(pin, PIN);
  if (ok) {
    attempts.delete(ip);
    return { ok: true };
  }
  rec.count += 1;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.lockUntil = now + LOCK_MS;
    rec.count = 0;
  }
  attempts.set(ip, rec);
  return { ok: false, locked: rec.lockUntil > now };
}

// ---------- Client du service ops (seule source de vérité) ----------
async function opsGet(apiPath) {
  const r = await fetch(CONFIG.OPS_URL + apiPath, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('ops_http_' + r.status);
  return r.json();
}

async function opsPost(apiPath, body) {
  const r = await fetch(CONFIG.OPS_URL + apiPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) throw new Error('ops_http_' + r.status);
  return r.json();
}

// Le badge de ce technicien (id, nom, rôle), lu une fois depuis GET /badges.
let badgeInfo = null;
async function getBadge() {
  if (badgeInfo) return badgeInfo;
  try {
    const badges = await opsGet('/badges');
    badgeInfo = (Array.isArray(badges) ? badges : []).find((b) => b && b.id === CONFIG.BADGE_ID) || { id: CONFIG.BADGE_ID };
  } catch {
    badgeInfo = { id: CONFIG.BADGE_ID };
  }
  return badgeInfo;
}

// Tâche ops -> carte attendue par le client. Les champs riches viennent de `details`.
function taskToCard(t, rang) {
  const d = (t && t.details) || {};
  return {
    id: t.id,
    rang,
    statut: OPS_TO_CARD[t.status] || 'emise',
    poste: d.poste,
    urgence: t.priority,
    texte_vocal: t.instruction,
    criticite: d.criticite,
    machine: d.machine || d.poste,
    probleme: d.probleme,
    pourquoi: d.pourquoi,
    cause_probable: d.cause_probable,
    cout_par_seconde_eur: d.cout_par_seconde_eur,
    cout_debut_dans_min: d.cout_debut_dans_min,
    action: d.action,
    echeance: d.echeance,
    // Signature de « nouvelle consigne » (son + voix) : stable tant que la tâche ne change pas.
    emise_a_minute_sim: t.updated_at || t.created_at,
  };
}

// Construit l'état affiché à partir des tâches ops du badge courant.
async function deriveState() {
  const all = await opsGet('/tasks');
  const mine = (Array.isArray(all) ? all : []).filter((t) => t && t.badge === CONFIG.BADGE_ID);
  // Actives (à traiter / en cours) triées : priorité, puis score décroissant, puis ancienneté.
  const score = (t) => (t.details && Number(t.details.score)) || 0;
  const active = mine
    .filter((t) => ACTIVE_OPS.has(t.status))
    .sort((a, b) => (a.priority - b.priority) || (score(b) - score(a)) || (numId(a.id) - numId(b.id)));
  const cards = active.map((t, i) => taskToCard(t, i + 1));
  const badge = await getBadge();
  return {
    consigne: cards[0] || null,
    technicien: { id: badge.id, role: badge.role || '', name: badge.name || '' },
    file_attente: cards.slice(1),
  };
}

function numId(id) {
  const n = parseInt(String(id).replace('task-', ''), 10);
  return Number.isNaN(n) ? 0 : n;
}

// Répare une panne sur le jumeau. FAIT est une validation humaine : c'est la webapp
// (qui détient le PIN) qui porte le jeton humain, jamais le téléphone. Best-effort :
// l'échec (jeton absent, panne déjà réparée, jumeau injoignable) ne doit pas annuler
// le FAIT déjà enregistré dans ops. Retourne un petit statut pour le journal/les logs.
async function twinRepair(faultId) {
  if (!faultId) return { attempted: false, reason: 'no_fault_id' };
  if (!CONFIG.TWIN_HUMAN_TOKEN) return { attempted: false, reason: 'no_token' };
  try {
    const r = await fetch(`${CONFIG.TWIN_URL}/api/v1/faults/${encodeURIComponent(faultId)}/repair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CONFIG.TWIN_HUMAN_TOKEN}` },
      body: '{}',
    });
    return { attempted: true, ok: r.ok, status: r.status, fault_id: faultId };
  } catch (e) {
    return { attempted: true, ok: false, error: String((e && e.message) || e), fault_id: faultId };
  }
}

// Change le statut d'une tâche via ops, puis trace l'action dans le journal local.
async function postStatus({ taskId, statut, by, note, details }) {
  const route = STATUT_ROUTE[statut];
  if (!route) throw new Error('invalid_statut');
  const task = await opsPost(`/tasks/${taskId}/${route}`, { by, note, details });
  // FAIT = la panne est réparée : déclenche la réparation sur le jumeau avec le fault_id
  // porté par la tâche (rempli par of-chief). Hors FAIT ou sans fault_id : on ne fait rien.
  let repair = null;
  if (statut === 'fait') {
    const faultId = task && task.details && task.details.fault_id;
    repair = await twinRepair(faultId);
    if (repair.attempted) {
      console.log(`[twin] repair ${faultId}: ${repair.ok ? 'ok' : 'échec'}${repair.status ? ' (HTTP ' + repair.status + ')' : ''}${repair.error ? ' ' + repair.error : ''}`);
    }
  }
  const entry = {
    consigne_id: taskId,
    statut,
    commentaire: note || '',
    source: 'telephone',
    horodatage: new Date().toISOString(),
    technicien: by || CONFIG.BADGE_ID,
  };
  await appendFile(CONFIG.JOURNAL_FILE, JSON.stringify(entry) + '\n', 'utf8');
  return { entry, task, repair };
}

// Choix du technicien : prendre une tâche en priorité = ack avec une raison (réveille of-chief).
// Aucune route de réordonnancement : of-chief réévalue l'ordre à la réception.
async function postChoix({ taskId, reason, by }) {
  const task = await opsPost(`/tasks/${taskId}/ack`, { by, details: { reason: reason || '' } });
  const entry = {
    type: 'choix_technicien',
    consigne_choisie: taskId,
    raison: reason || '',
    source: 'telephone',
    horodatage: new Date().toISOString(),
    technicien: by || CONFIG.BADGE_ID,
  };
  await appendFile(CONFIG.JOURNAL_FILE, JSON.stringify(entry) + '\n', 'utf8');
  return { entry, task };
}

async function readJournalTail(n = 8) {
  let raw;
  try {
    raw = await readFile(CONFIG.JOURNAL_FILE, 'utf8');
  } catch {
    return [];
  }
  const lines = raw.split('\n').filter((l) => l.trim());
  const out = [];
  for (const l of lines) {
    try { out.push(JSON.parse(l)); } catch { /* ignore ligne corrompue */ }
  }
  return out.slice(-n).reverse();
}

// ---------- Serveur HTTP ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let done = false;
    const chunks = [];
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > MAX_BODY) {
        done = true;
        req.pause(); // on cesse de lire ; la réponse 413 pourra partir
        reject(new Error('too_large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString('utf8')); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function clientIp(req) {
  return req.socket.remoteAddress || 'unknown';
}

async function handleApi(req, res, url) {
  const ip = clientIp(req);

  // CSV : auth par query ?pin= (lien de téléchargement), sinon header x-pin.
  if (req.method === 'GET' && url.pathname === '/api/journal.csv') {
    const auth = checkAuth(req, ip, url.searchParams.get('pin'));
    if (!auth.ok) return json(res, auth.locked ? 429 : 401, { error: auth.locked ? 'locked' : 'unauthorized' });
    const rows = await readJournalTail(100000);
    rows.reverse(); // ordre chronologique dans l'export
    const header = 'horodatage,consigne_id,statut,technicien,source,commentaire';
    // Texte libre saisi sur le téléphone : une valeur commençant par = + - @ (ou tab/CR) serait exécutée
    // comme formule par Excel. On la préfixe d'une apostrophe (injection CSV).
    const esc = (v) => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const lines = rows.map((r) => {
      // Les entrées « choix_technicien » n'ont pas de consigne_id/statut :
      // on les projette proprement sur les colonnes existantes.
      if (r.type === 'choix_technicien') {
        return [r.horodatage, r.consigne_choisie, 'choix', r.technicien, r.source,
          'avant ' + (r.consigne_proposee || '?') + (r.raison ? ' — ' + r.raison : '')].map(esc).join(',');
      }
      return [r.horodatage, r.consigne_id, r.statut, r.technicien, r.source, r.commentaire].map(esc).join(',');
    });
    const csv = '﻿' + [header, ...lines].join('\r\n') + '\r\n';
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="journal.csv"',
      'Cache-Control': 'no-store',
    });
    res.end(csv);
    return;
  }

  // Toutes les autres routes /api/* exigent le PIN (header x-pin).
  const auth = checkAuth(req, ip);
  if (!auth.ok) return json(res, auth.locked ? 429 : 401, { error: auth.locked ? 'locked' : 'unauthorized' });

  if (req.method === 'POST' && url.pathname === '/api/login') {
    // Si on arrive ici, l'auth a réussi.
    return json(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/state') {
    let derived;
    try {
      derived = await deriveState();
    } catch (e) {
      return json(res, 502, { error: 'ops_unreachable' });
    }
    const journal = await readJournalTail(8);
    return json(res, 200, {
      consigne: derived.consigne,
      technicien: derived.technicien,
      file_attente: derived.file_attente,
      journal,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/status') {
    let body;
    try { body = JSON.parse(await readBody(req) || '{}'); }
    catch (e) {
      if (e.message === 'too_large') return json(res, 413, { error: 'too_large' });
      return json(res, 400, { error: 'bad_json' });
    }
    const statut = typeof body.statut === 'string' ? body.statut : '';
    if (!VALID_STATUTS.has(statut)) return json(res, 400, { error: 'invalid_statut' });
    const taskId = typeof body.consigne_id === 'string' ? body.consigne_id.slice(0, 64).trim() : '';
    if (!taskId) return json(res, 400, { error: 'consigne_id_requis' });
    const commentaire = typeof body.commentaire === 'string' ? body.commentaire.slice(0, 2000).trim() : '';
    // La note est facultative pour FAIT, obligatoire pour PAS FAIT.
    if (statut === 'pas_fait' && !commentaire) return json(res, 400, { error: 'commentaire_requis' });
    // FAIT : la cause confirmée (panneau cause) part dans details, fusionnée dans la tâche par ops.
    let details = null;
    if (statut === 'fait') {
      const confirmee = typeof body.cause_confirmee === 'string' ? body.cause_confirmee.slice(0, 2000).trim() : '';
      if (confirmee) details = { cause_confirmee: confirmee, cause_validee: body.cause_validee === true };
    }

    let result;
    try { result = await postStatus({ taskId, statut, by: CONFIG.BADGE_ID, note: commentaire, details }); }
    catch (e) {
      // 4xx côté ops = tâche inconnue ou transition refusée ; 5xx / réseau = ops injoignable.
      if (String(e.message || '').startsWith('ops_http_4')) return json(res, 409, { error: 'task_conflict' });
      return json(res, 502, { error: 'ops_unreachable' });
    }
    return json(res, 200, { ok: true, entry: result.entry });
  }

  // Choix du technicien : prendre une tâche de la file en priorité (ack + raison → réveille of-chief).
  if (req.method === 'POST' && url.pathname === '/api/choix') {
    let body;
    try { body = JSON.parse(await readBody(req) || '{}'); }
    catch (e) {
      if (e.message === 'too_large') return json(res, 413, { error: 'too_large' });
      return json(res, 400, { error: 'bad_json' });
    }
    const taskId = typeof body.consigne_id === 'string' ? body.consigne_id.slice(0, 64).trim() : '';
    if (!taskId) return json(res, 400, { error: 'consigne_id_requis' });
    const reason = typeof body.raison === 'string' ? body.raison.slice(0, 2000).trim() : '';

    let result;
    try { result = await postChoix({ taskId, reason, by: CONFIG.BADGE_ID }); }
    catch (e) {
      if (String(e.message || '').startsWith('ops_http_4')) return json(res, 409, { error: 'task_conflict' });
      return json(res, 502, { error: 'ops_unreachable' });
    }
    return json(res, 200, { ok: true, entry: result.entry });
  }

  return json(res, 404, { error: 'not_found' });
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch { return json(res, 400, { error: 'bad_url' }); }

  try {
    if (url.pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(PAGE_HTML);
      return;
    }
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204); res.end(); return;
    }
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    // Rien d'autre n'est servi (pas de lecture de fichiers arbitraires).
    json(res, 404, { error: 'not_found' });
  } catch (e) {
    json(res, 500, { error: 'server_error' });
  }
});

// ---------- Page HTML embarquée ----------
const PAGE_HTML = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="color-scheme" content="light dark">
<title>OpenFactory · Technicien</title>
<!-- Thème appliqué avant le 1er paint (pas de flash), comme la web app front-viz. -->
<script>try{if(localStorage.getItem("ofTheme")==="dark")document.documentElement.classList.add("dark");}catch(e){}</script>
<style>
  /* ====================================================================
     Style repris 1:1 de la web app front-viz (src/app/globals.css) :
     thème CLAIR par défaut, bascule sombre via la classe .dark sur <html>
     (comme front-viz). Esthétique industrielle : angles vifs (aucun arrondi),
     bordures fines 1px, libellés « eyebrow » mono/majuscules, bleu de marque.
     Les valeurs de couleur sont copiées telles quelles depuis globals.css.
     ==================================================================== */
  :root {
    /* --- thème clair (défaut, @theme de globals.css) --- */
    --canvas:#f6f7fb; --paper:#ffffff; --ink:#0c0c10; --ink-soft:#3a3d46; --muted:#6b7080;
    --line:#e6e6ea; --acid:#1c1de6; --acid-deep:#1414b8; --on-acid:#ffffff; --ember:#e8590c;
    /* palette de statut / criticité (lib/status.ts + andon) */
    --ok:#16a34a; --warn:#ea8c00; --fault:#dc2626; --stopped:#94a3b8;
    /* badges pastel + anneau (ui.tsx Chip : *-50 / *-700/800 / *-200) */
    --ok-bg:#ecfdf5; --ok-fg:#065f46; --ok-ring:#a7f3d0;
    --warn-bg:#fffbeb; --warn-fg:#92400e; --warn-ring:#fde68a;
    --fault-bg:#fef2f2; --fault-fg:#b91c1c; --fault-ring:#fecaca;
    --acid-bg:rgba(28,29,230,.10); --acid-ring:rgba(28,29,230,.30);
    --field:#ffffff; --grid-line:rgb(28 29 230 / 0.06);
    --mono:ui-monospace,SFMono-Regular,Menlo,monospace;
    --sans:"Geist",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  }
  html.dark {
    /* --- thème sombre (bloc :root.dark de globals.css, valeurs copiées) --- */
    --canvas:#0b0c0e; --paper:#111215; --ink:#eceae4; --ink-soft:#b7bac1; --muted:#7c8089;
    --line:#23252b; --acid:#6d78ff; --acid-deep:#8d96ff; --on-acid:#ffffff; --ember:#ff6b3d;
    --ok:#3fcf7a; --warn:#f0b44a; --fault:#ff6b5f; --stopped:#5d616a;
    --ok-bg:#0f1f16; --ok-fg:#84e5a8; --ok-ring:#1c3d29;
    --warn-bg:#231b0c; --warn-fg:#f5c46b; --warn-ring:#463312;
    --fault-bg:#261111; --fault-fg:#ff9a92; --fault-ring:#4a1c1c;
    --acid-bg:rgba(109,120,255,.14); --acid-ring:rgba(109,120,255,.35);
    --field:#0b0c0e; --grid-line:rgb(255 255 255 / 0.045);
  }

  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  html,body { margin:0; background:var(--canvas); color:var(--ink);
    font-family:var(--sans); font-size:17px; -webkit-font-smoothing:antialiased; }
  body { padding:0 10px 14px; max-width:620px; margin:0 auto; }
  .muted { color:var(--muted); font-size:.85rem; }
  .hidden { display:none !important; }

  /* Libellé « eyebrow » du site : mono, 11px, MAJUSCULES espacées, muted. */
  .eyebrow { font-family:var(--mono); font-size:11px; letter-spacing:.12em;
    text-transform:uppercase; color:var(--muted); }

  /* En-tête : marque OpenFactory (logo pixel + nom + badge beta), comme la
     barre latérale de front-viz, et la ligne « Technicien · … ». */
  .topbar { display:flex; align-items:center; justify-content:space-between; gap:10px;
    height:56px; margin:0 -10px; padding:0 10px; border-bottom:1px solid var(--line);
    background:var(--canvas); position:sticky; top:0; z-index:20; }
  .brand { display:flex; align-items:center; gap:9px; min-width:0; }
  .brand .logo { display:block; flex:none; }
  .brand .name { font-size:16px; font-weight:600; letter-spacing:-.01em; color:var(--ink); }
  .brand .beta { border:1px solid var(--line); color:var(--muted); font-family:var(--mono);
    font-size:9px; text-transform:uppercase; letter-spacing:.14em; padding:2px 5px; }
  .tb-right { display:flex; align-items:center; gap:10px; flex:none; }
  #pageInd { font-family:var(--mono); font-size:12px; color:var(--muted); }
  .theme-btn { display:grid; place-items:center; width:34px; height:34px; border:1px solid var(--line);
    background:var(--paper); color:var(--muted); font-size:15px; cursor:pointer; }
  .theme-btn:active { color:var(--ink); }
  .theme-btn::before { content:"\\2600"; }          /* soleil (thème clair affiché) */
  html.dark .theme-btn::before { content:"\\263E"; } /* lune (thème sombre affiché) */
  .subbar { display:flex; align-items:center; gap:7px; padding:9px 2px 10px; }
  .subbar .bid { font-family:var(--mono); font-size:12px; color:var(--ink); }
  .subbar .sep { color:var(--line); }

  /* Cartes : fond paper, bordure 1px, angles vifs, aucune ombre (ui.tsx Card). */
  .card { background:var(--paper); border:1px solid var(--line); padding:14px; margin-bottom:12px; }

  /* Bandeaux */
  .banner { padding:11px; font-weight:600; font-size:1.02rem; text-align:center;
    margin-bottom:10px; cursor:pointer; border:1px solid var(--line); }
  #soundBanner { background:var(--acid-bg); border-color:var(--acid-ring); color:var(--acid); }
  #newBanner { background:var(--fault-bg); border-color:var(--fault); color:var(--fault-fg);
    animation:pulse 1s ease-in-out infinite; }
  @keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:.55;} }

  /* Carrousel (part 2) : une carte par écran, snap, petit débord de la suivante */
  .carousel { display:flex; gap:10px; overflow-x:auto; scroll-snap-type:x mandatory;
    scroll-padding:0 7%; padding:0 7% 2px; margin:0 -10px 8px;
    -webkit-overflow-scrolling:touch; scrollbar-width:none; }
  .carousel::-webkit-scrollbar { display:none; }
  .slide { flex:0 0 86%; scroll-snap-align:center; }
  /* Puces de pagination = petits carrés (esthétique pixel de front-viz). */
  .dots { display:flex; justify-content:center; gap:6px; margin:0 0 12px; min-height:8px; }
  .dot-nav { width:7px; height:7px; background:var(--line); border:none; padding:0; cursor:pointer; }
  .dot-nav.on { background:var(--acid); width:18px; }

  /* Carte consigne : fond paper + liseré vertical coloré selon criticité */
  .crit { position:relative; background:var(--paper); border:1px solid var(--line);
    padding:12px 14px 10px 18px; overflow:hidden; }
  .crit::before { content:""; position:absolute; left:0; top:0; bottom:0; width:4px; background:var(--stopped); }
  .crit.bloquante_immediate::before { background:var(--fault); }
  .crit.court_terme::before { background:var(--warn); }
  .crit.non_bloquante::before { background:var(--ok); }
  /* ligne 1 : puce (carré) + machine (gros) + id (petit mono) */
  .crit .r1 { display:flex; align-items:center; gap:9px; }
  .cdot { width:11px; height:11px; background:var(--stopped); flex:none; }
  .cdot.bloquante_immediate { background:var(--fault); }
  .cdot.court_terme { background:var(--warn); }
  .cdot.non_bloquante { background:var(--ok); }
  .crit .machine { font-size:19px; font-weight:600; letter-spacing:-.01em; line-height:1.15;
    overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1 1 auto; }
  .crit .ref { font-family:var(--mono); font-size:11px; color:var(--muted); flex:none; }
  /* ligne 2 : problème, 2 lignes max */
  .crit .prob { font-size:15px; line-height:1.35; color:var(--ink); margin:8px 0 9px; }
  /* ligne 3 : deux pastilles côte à côte, pas de retour à la ligne interne */
  .crit .pastilles { display:flex; gap:8px; }
  .past { display:inline-flex; align-items:center; white-space:nowrap; font-family:var(--mono);
    font-size:12.5px; font-weight:500; padding:4px 10px; background:var(--paper);
    color:var(--ink-soft); border:1px solid var(--line); }
  .crit .cause { font-size:13.5px; line-height:1.35; color:var(--ink-soft); margin:10px 0 2px; }
  .crit .cause b { color:var(--muted); font-weight:600; }
  .crit .act { font-size:13.5px; line-height:1.35; color:var(--ink-soft); margin:5px 0 0; }
  .crit .act b { color:var(--muted); font-weight:600; }
  /* « Pourquoi ce rang ? » repliable, fermé par défaut */
  .crit .why { margin:9px 0 0; }
  .crit .why summary { font-family:var(--mono); font-size:11px; letter-spacing:.04em;
    color:var(--muted); cursor:pointer; list-style:none; padding:2px 0; }
  .crit .why summary::-webkit-details-marker { display:none; }
  .crit .why summary::before { content:"▸ "; }
  .crit .why[open] summary::before { content:"▾ "; }
  .crit .why .wtxt { font-size:12.5px; line-height:1.4; color:var(--ink-soft); margin-top:4px; }
  .crit .why .wtxt .lab { display:block; font-family:var(--mono); color:var(--muted); font-size:10px;
    text-transform:uppercase; letter-spacing:.12em; margin-top:7px; }
  /* bas de carte : statut + réécouter, discret, sur une ligne */
  .crit .foot { display:flex; align-items:center; gap:8px; margin-top:10px; }
  .crit .foot .replay { margin-left:auto; border:1px solid var(--line); background:var(--paper);
    color:var(--ink); padding:5px 11px; font-weight:500; font-size:12px; cursor:pointer; white-space:nowrap; }
  .crit .foot .replay:active { border-color:var(--ink); }
  /* troncature : … par défaut, texte entier au toucher */
  .clamp { display:-webkit-box; -webkit-box-orient:vertical; overflow:hidden; cursor:pointer; }
  .clamp.l1 { -webkit-line-clamp:1; }
  .clamp.l2 { -webkit-line-clamp:2; }
  .clamp.open { -webkit-line-clamp:unset; display:block; overflow:visible; }

  /* Badges : ton pastel + anneau 1px, mono, MAJUSCULES (ui.tsx Chip). */
  .pill { display:inline-flex; align-items:center; font-family:var(--mono); font-size:11px;
    font-weight:500; letter-spacing:.04em; padding:2px 8px; text-transform:uppercase;
    background:var(--paper); color:var(--ink-soft); box-shadow:inset 0 0 0 1px var(--line); }
  .pill.bloquante_immediate,
  .pill.j-pas_fait { background:var(--fault-bg); color:var(--fault-fg); box-shadow:inset 0 0 0 1px var(--fault-ring); }
  .pill.court_terme,
  .pill.j-en_cours { background:var(--warn-bg); color:var(--warn-fg); box-shadow:inset 0 0 0 1px var(--warn-ring); }
  .pill.non_bloquante,
  .pill.j-fait { background:var(--ok-bg); color:var(--ok-fg); box-shadow:inset 0 0 0 1px var(--ok-ring); }
  .pill.atraiter { background:var(--acid-bg); color:var(--acid); box-shadow:inset 0 0 0 1px var(--acid-ring); }

  /* 3 gros boutons (FAIT / EN COURS / PAS FAIT) : pleins, angles vifs, assez
     grands pour le pouce. Mêmes codes couleur que la palette de statut. */
  .btns { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
  button.big { border:1px solid transparent; color:var(--on-acid); font-size:.98rem; font-weight:600;
    letter-spacing:.01em; padding:16px 4px; width:100%; cursor:pointer; line-height:1.1;
    transition:filter .12s, transform .06s; }
  button.big .ic { display:block; font-size:1.35rem; margin-bottom:4px; }
  button.big:active { filter:brightness(1.08); transform:scale(.98); }
  button.big[disabled] { opacity:.34; filter:grayscale(.6); cursor:not-allowed; }
  button.big[disabled]:active { transform:none; }
  .b-fait { background:var(--ok); } .b-encours { background:var(--warn); } .b-pasfait { background:var(--fault); }
  .faitnote { font-family:var(--mono); font-size:11px; color:var(--muted); margin-top:7px;
    text-align:center; min-height:14px; }

  /* Panneaux cause / choix */
  .panel { margin-top:10px; padding:12px; border:1px solid var(--line); background:var(--canvas); }
  .panel .q { font-family:var(--mono); font-size:11px; text-transform:uppercase; letter-spacing:.1em;
    color:var(--muted); }
  .cause-main { font-size:17px; font-weight:600; line-height:1.25; color:var(--ink); margin:4px 0; }
  .cause-sub { font-size:12.5px; color:var(--muted); line-height:1.35; margin-bottom:4px; }
  .cause-btns { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; }
  .cbtn { border:1px solid var(--line); background:var(--paper); color:var(--ink);
    padding:13px 4px; font-size:1rem; font-weight:600; cursor:pointer; }
  .cbtn.ok { background:var(--acid); border-color:var(--acid); color:var(--on-acid); }
  .cbtn:active { transform:scale(.98); }
  .chips { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
  .chip { border:1px solid var(--line); background:var(--paper); color:var(--ink);
    padding:9px 14px; font-size:.95rem; font-weight:500; cursor:pointer; }
  .chip.on { background:var(--acid); border-color:var(--acid); color:var(--on-acid); }
  #choixInput, #causeInput { margin-top:10px; }

  textarea, input[type=text], input[type=tel] { width:100%; background:var(--field); color:var(--ink);
    border:1px solid var(--line); padding:11px; font-size:1.02rem; font-family:inherit; }
  textarea:focus, input[type=text]:focus, input[type=tel]:focus { outline:none; border-color:var(--ink); }
  textarea { min-height:46px; resize:vertical; margin-top:10px; }
  .toast { position:fixed; left:50%; bottom:24px; transform:translateX(-50%); background:var(--paper);
    border:1px solid var(--line); color:var(--ink); padding:14px 20px; font-weight:600;
    opacity:0; transition:opacity .25s; pointer-events:none; z-index:50; max-width:90%; text-align:center;
    box-shadow:0 8px 24px rgb(0 0 0 / .18); }
  .toast.show { opacity:1; } .toast.ok { border-color:var(--ok); } .toast.err { border-color:var(--fault); }

  /* Replis bas de page */
  details.foldout { border:1px solid var(--line); background:var(--paper); margin-bottom:10px; }
  details.foldout > summary { list-style:none; cursor:pointer; padding:12px 14px; font-weight:500; font-size:.95rem; color:var(--ink); }
  details.foldout > summary::-webkit-details-marker { display:none; }
  details.foldout > summary::before { content:"▸ "; color:var(--muted); }
  details.foldout[open] > summary::before { content:"▾ "; }
  .foldbody { padding:0 14px 12px; }
  .journal { padding:0; margin:0; }
  .journal li { list-style:none; padding:7px 0; border-bottom:1px solid var(--line); font-size:.88rem; color:var(--ink-soft); }
  .journal li:last-child { border-bottom:none; }
  .j-fait { color:var(--ok); font-weight:600; } .j-en_cours { color:var(--warn); font-weight:600; }
  .j-pas_fait { color:var(--fault); font-weight:600; }
  .j-emise { color:var(--acid); font-weight:600; } .j-choix { color:var(--acid-deep); font-weight:600; }
  a.csv { display:inline-block; margin-top:10px; color:var(--acid); font-weight:600; text-decoration:none; }
  .soundtest { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:10px; font-size:12px; color:var(--muted); }
  .soundtest button { border:1px solid var(--line); background:var(--paper); color:var(--ink);
    padding:7px 11px; font-size:12px; font-weight:500; cursor:pointer; }
  #soundToggle { border:1px solid var(--line); background:var(--paper); color:var(--ink);
    padding:9px 16px; font-weight:600; font-size:.95rem; cursor:pointer; }
  #soundToggle.off { opacity:.55; }
  .setrow { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }

  .pin-wrap { display:flex; gap:8px; margin-top:10px; }
  .pin-wrap button { background:var(--acid); color:var(--on-acid); border:none; padding:0 18px; font-weight:600; font-size:1.05rem; cursor:pointer; }
</style>
</head>
<body>
<header class="topbar">
  <div class="brand">
    <!-- Logo pixel OpenFactory (MARK de src/components/shell/Pixel.tsx), en bleu de marque. -->
    <svg class="logo" width="27" height="18" viewBox="0 0 12 8" shape-rendering="crispEdges" aria-hidden="true">
      <g fill="var(--acid)">
        <rect x="6" y="0" width="6" height="1"></rect>
        <rect x="5" y="1" width="7" height="1"></rect>
        <rect x="0" y="2" width="1" height="1"></rect><rect x="3" y="2" width="3" height="1"></rect>
        <rect x="3" y="3" width="3" height="1"></rect>
        <rect x="1" y="4" width="1" height="1"></rect><rect x="3" y="4" width="3" height="1"></rect>
        <rect x="3" y="5" width="3" height="1"></rect>
        <rect x="5" y="6" width="7" height="1"></rect>
        <rect x="6" y="7" width="6" height="1"></rect>
      </g>
    </svg>
    <span class="name">OpenFactory</span>
    <span class="beta">beta</span>
  </div>
  <div class="tb-right">
    <span id="pageInd"></span>
    <button class="theme-btn" type="button" aria-label="Basculer le thème clair/sombre"
      onclick="var d=document.documentElement.classList.toggle('dark');try{localStorage.setItem('ofTheme',d?'dark':'light')}catch(e){}"></button>
  </div>
</header>
<div class="subbar">
  <span class="eyebrow">Technicien</span>
  <span class="sep">·</span>
  <span class="bid">${CONFIG.BADGE_ID}</span>
</div>

<div id="pinCard" class="card hidden">
  <div>Entrez le code d'accès (6 chiffres) affiché sur l'écran du Mac :</div>
  <div class="pin-wrap">
    <input id="pinInput" type="tel" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="off">
    <button id="pinBtn">OK</button>
  </div>
  <div id="pinErr" class="muted" style="color:var(--fault);margin-top:8px;"></div>
</div>

<div id="app" class="hidden">
  <div id="soundBanner" class="banner hidden">🔊 Activer le son — appuyez ici</div>
  <div id="newBanner" class="banner hidden">🔔 Nouvelle consigne</div>

  <div id="carousel" class="carousel"></div>
  <div id="dots" class="dots"></div>

  <div class="card">
    <div class="btns">
      <button class="big b-fait" data-st="fait"><span class="ic">✅</span>FAIT</button>
      <button class="big b-encours" data-st="en_cours"><span class="ic">🔧</span>EN COURS</button>
      <button class="big b-pasfait" data-st="pas_fait"><span class="ic">⛔</span>PAS FAIT</button>
    </div>
    <div id="faitNote" class="faitnote"></div>

    <div id="causePanel" class="panel hidden">
      <div class="q">Cause :</div>
      <div id="causeMain" class="cause-main"></div>
      <div id="causeSub" class="cause-sub"></div>
      <div id="causeOuiRow" class="cause-btns">
        <button id="causeOui" class="cbtn ok">Oui</button>
        <button id="causeAutre" class="cbtn">Autre</button>
      </div>
      <input id="causeInput" type="text" class="hidden" placeholder="Préciser la cause…" autocomplete="off">
      <div id="causeAutreBtns" class="cause-btns hidden">
        <button id="causeValider" class="cbtn ok">Valider FAIT</button>
        <button id="causeAnnuler" class="cbtn">Annuler</button>
      </div>
    </div>

    <div id="choixPanel" class="panel hidden">
      <div id="choixQ" class="cause-main"></div>
      <div id="choixPause" class="cause-sub hidden"></div>
      <div class="q">Raison (facultatif) :</div>
      <div class="chips">
        <button class="chip" data-r="Déjà sur place">Déjà sur place</button>
        <button class="chip" data-r="Plus rapide">Plus rapide</button>
        <button class="chip" data-r="Pièce en main">Pièce en main</button>
        <button class="chip" data-r="__autre__">Autre</button>
      </div>
      <input id="choixInput" type="text" class="hidden" placeholder="Préciser la raison…" autocomplete="off">
      <div class="cause-btns">
        <button id="choixValider" class="cbtn ok">Confirmer le choix</button>
        <button id="choixAnnuler" class="cbtn">Annuler</button>
      </div>
    </div>

    <textarea id="comment" placeholder="Commentaire (facultatif pour FAIT, obligatoire si PAS FAIT)"></textarea>
  </div>

  <details class="foldout" id="histBox">
    <summary>🧾 Historique <span id="tech" class="muted"></span></summary>
    <div class="foldbody">
      <ul id="journal" class="journal"></ul>
      <a id="csvLink" class="csv" href="#">⬇️ Exporter CSV</a>
    </div>
  </details>

  <details class="foldout" id="settingsBox">
    <summary>⚙ Réglages</summary>
    <div class="foldbody">
      <div class="setrow">
        <button id="soundToggle" title="Son">🔊 Son</button>
      </div>
      <div class="soundtest">
        <span>Tester les sons :</span>
        <button data-snd="non_bloquante">Faible</button>
        <button data-snd="court_terme">Court terme</button>
        <button data-snd="bloquante_immediate">Bloquante</button>
      </div>
    </div>
  </details>
</div>

<div id="toast" class="toast"></div>

<script>
(function(){
  "use strict";
  var PIN = localStorage.getItem("badgePin") || "";
  var soundOn = localStorage.getItem("soundOn") !== "0"; // ON par défaut
  var audioUnlocked = false;
  var voices = [];
  var lastSig, prevStatut, lastSpokenSig, currentConsigne = null, currentSig = "";
  var cards = [], activeIndex = 0, cardsSig = "", choixTarget = null, choixRaison = "";

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(m){
    return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[m]; }); }
  function toast(msg, kind){
    var t = $("toast"); t.textContent = msg; t.className = "toast show " + (kind||"");
    clearTimeout(t._t); t._t = setTimeout(function(){ t.className = "toast"; }, 2600);
  }
  function api(method, pathName, body){
    var opts = { method: method, headers: { "x-pin": PIN } };
    if (body){ opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(pathName, opts).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){ return { status:r.status, body:j }; });
    });
  }

  // ---- Voix : sélection + synthèse ----
  function loadVoices(){ try { voices = window.speechSynthesis.getVoices() || []; } catch(e){ voices = []; } }
  if (window.speechSynthesis){ loadVoices(); window.speechSynthesis.onvoiceschanged = loadVoices; }
  function pickVoice(){
    var fr = voices.filter(function(v){ return /fr/i.test(v.lang); });
    if (!fr.length) return null;
    var pref = ["Thomas","Amélie","Amelie","Google français","Google francais","Audrey","Marie","Daniel"];
    for (var i=0;i<pref.length;i++){ for (var j=0;j<fr.length;j++){ if (fr[j].name.indexOf(pref[i])>=0) return fr[j]; } }
    for (var k=0;k<fr.length;k++){ if (/fr[-_]fr/i.test(fr[k].lang)) return fr[k]; }
    return fr[0];
  }
  function speak(text){
    if (!soundOn || !audioUnlocked || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text); u.lang = "fr-FR"; u.rate = 1.05;
      var v = pickVoice(); if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch(e){}
  }
  function speakConsigneAuto(){
    if (!currentConsigne || !currentConsigne.texte_vocal) return;
    if (!soundOn || !audioUnlocked) return;       // sera relu après activation
    if (currentSig === lastSpokenSig) return;      // jamais deux fois de suite
    lastSpokenSig = currentSig;
    speak(currentConsigne.texte_vocal);
  }

  // ---- Sons d'alerte (Web Audio, aucun fichier) ----
  var audioCtx = null;
  function getCtx(){
    if (!audioCtx){ try { audioCtx = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){ audioCtx = null; } }
    if (audioCtx && audioCtx.state === "suspended"){ try { audioCtx.resume(); } catch(e){} }
    return audioCtx;
  }
  function beep(ctx, freq, start, dur, vol){
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = freq;
    o.connect(g); g.connect(ctx.destination);
    var t0 = ctx.currentTime + start, t1 = t0 + dur;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.setValueAtTime(vol, t1 - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    o.start(t0); o.stop(t1 + 0.02);
  }
  function alertDuration(crit){
    if (crit === "bloquante_immediate") return 1.5;
    if (crit === "court_terme") return 0.35;
    return 0.27;
  }
  function playAlert(crit, force){
    if ((!soundOn || !audioUnlocked) && !force) return;
    var ctx = getCtx(); if (!ctx) return;
    if (crit === "bloquante_immediate"){
      var v = 0.5, d = 0.2, step = 0.25, t = 0;
      for (var i=0;i<3;i++){ beep(ctx, 880, t, d, v); beep(ctx, 660, t+step, d, v); t += step*2; }
    } else if (crit === "court_terme"){
      beep(ctx, 660, 0, 0.15, 0.3); beep(ctx, 880, 0.17, 0.15, 0.3);
    } else {
      beep(ctx, 880, 0, 0.25, 0.22);
    }
  }
  function vibrateFor(crit){
    if (!navigator.vibrate) return;
    try {
      if (crit === "bloquante_immediate") navigator.vibrate([300,120,300,120,300]);
      else if (crit === "court_terme") navigator.vibrate([200,120,200]);
      else navigator.vibrate(220);
    } catch(e){}
  }

  // ---- Déblocage audio (geste utilisateur obligatoire) ----
  function unlockAudio(){
    if (audioUnlocked) return;
    audioUnlocked = true;
    try { var u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis.speak(u); } catch(e){}
    getCtx();
    $("soundBanner").classList.add("hidden");
    requestWake();
    speakConsigneAuto();
  }
  function refreshSoundUi(){
    $("soundToggle").textContent = soundOn ? "🔊 Son activé" : "🔇 Son coupé";
    $("soundToggle").className = soundOn ? "" : "off";
    if (soundOn && !audioUnlocked && !$("app").classList.contains("hidden")) $("soundBanner").classList.remove("hidden");
    else $("soundBanner").classList.add("hidden");
  }
  $("soundBanner").addEventListener("click", unlockAudio);
  $("soundToggle").addEventListener("click", function(){
    soundOn = !soundOn; localStorage.setItem("soundOn", soundOn ? "1" : "0");
    if (!soundOn && window.speechSynthesis) window.speechSynthesis.cancel();
    if (soundOn) unlockAudio();
    refreshSoundUi();
  });
  document.querySelectorAll(".soundtest button").forEach(function(b){
    b.addEventListener("click", function(){
      audioUnlocked = true; getCtx();
      var crit = b.getAttribute("data-snd");
      playAlert(crit, true); vibrateFor(crit);
    });
  });

  // ---- Wake Lock ----
  var wakeLock = null;
  function requestWake(){
    if (!("wakeLock" in navigator)) return;
    navigator.wakeLock.request("screen").then(function(w){ wakeLock = w; }).catch(function(){});
  }
  document.addEventListener("visibilitychange", function(){
    if (document.visibilityState === "visible" && audioUnlocked) requestWake();
  });

  // ---- PIN ----
  function showApp(){ $("pinCard").classList.add("hidden"); $("app").classList.remove("hidden"); refreshSoundUi(); refresh(); }
  function showPin(err){
    $("app").classList.add("hidden"); $("pinCard").classList.remove("hidden");
    if (err) $("pinErr").textContent = err;
  }
  $("pinBtn").addEventListener("click", function(){
    var v = $("pinInput").value.trim();
    if (!/^[0-9]{6}$/.test(v)){ $("pinErr").textContent = "6 chiffres attendus."; return; }
    PIN = v;
    unlockAudio();
    api("POST","/api/login").then(function(res){
      if (res.status === 200){ localStorage.setItem("badgePin", PIN); $("pinErr").textContent=""; showApp(); }
      else if (res.status === 429){ $("pinErr").textContent = "Trop de tentatives. Réessayez dans 5 min."; }
      else { PIN=""; $("pinErr").textContent = "Code refusé."; }
    });
  });

  // ---- Libellés ----
  var STLABEL = { fait:"FAIT", en_cours:"EN COURS", pas_fait:"PAS FAIT", emise:"À TRAITER" };
  var CRITLABEL = { bloquante_immediate:"BLOQUANTE", court_terme:"COURT TERME", non_bloquante:"NON BLOQUANTE" };
  function isATraiter(s){ return s === "emise" || s == null || s === ""; }
  function statusLabel(s){ return isATraiter(s) ? "À TRAITER" : (STLABEL[s] || s); }
  function statusPill(s){
    var cls = isATraiter(s) ? "atraiter" : ("j-" + esc(s));
    return '<span class="pill ' + cls + '">' + esc(statusLabel(s)) + '</span>';
  }
  function machineOf(c){ return c.machine || c.poste || "—"; }
  function fmtPrice(v){
    if (v == null) return "—";
    var n = Number(v);
    if (isNaN(n)) return esc(String(v));
    return Number.isInteger(n) ? String(n) : String(n).replace(".", ",");
  }
  function causeMainText(cause){
    if (!cause) return "";
    var i = cause.indexOf("(");
    return (i < 0 ? cause : cause.slice(0, i)).trim();
  }

  // ---- Rendu d'une carte (part 4) ----
  function renderCard(c){
    var crit = c.criticite || "";
    var min = (c.cout_debut_dans_min == null) ? "?" : c.cout_debut_dans_min;
    var html = '<div class="crit ' + esc(crit) + '">'
      + '<div class="r1">'
      +   '<span class="cdot ' + esc(crit) + '"></span>'
      +   '<span class="machine">' + esc(machineOf(c)) + '</span>'
      +   '<span class="ref">' + esc(c.id || "") + '</span>'
      + '</div>'
      + '<div class="prob clamp l2">' + esc(c.probleme || "—") + '</div>'
      + '<div class="pastilles">'
      +   '<span class="past">⏱ ' + esc(min) + ' min</span>'
      +   '<span class="past">💶 ' + esc(fmtPrice(c.cout_par_seconde_eur)) + ' €/s</span>'
      + '</div>';
    var cm = causeMainText(c.cause_probable);
    if (cm) html += '<div class="cause clamp l1"><b>Cause probable :</b> ' + esc(cm) + '</div>';
    if (c.action) html += '<div class="act clamp l2"><b>Action :</b> ' + esc(c.action) + '</div>';
    if (c.pourquoi || c.echeance){
      html += '<details class="why"><summary>Pourquoi ce rang ?</summary><div class="wtxt">'
        + (c.pourquoi ? esc(c.pourquoi) : '')
        + (c.echeance ? '<span class="lab">Échéance</span>' + esc(c.echeance) : '')
        + '</div></details>';
    }
    html += '<div class="foot">' + statusPill(c.statut)
      + '<button class="replay" data-id="' + esc(c.id||"") + '">🔊 Réécouter</button>'
      + '</div></div>';
    return '<div class="slide">' + html + '</div>';
  }

  function sigOf(list){ return list.map(function(c){ return (c.id||"") + ":" + (c.statut||""); }).join("|"); }

  function renderCarousel(){
    var car = $("carousel");
    if (!cards.length){
      car.innerHTML = '<div class="slide"><div class="crit"><div class="prob">Aucune consigne pour le moment.</div></div></div>';
      $("dots").innerHTML = ""; $("pageInd").textContent = "";
      return;
    }
    car.innerHTML = cards.map(renderCard).join("");
    // Points de pagination
    var dots = "";
    for (var i=0;i<cards.length;i++){ dots += '<button class="dot-nav" data-i="' + i + '"></button>'; }
    $("dots").innerHTML = dots;
    $("dots").querySelectorAll(".dot-nav").forEach(function(d){
      d.addEventListener("click", function(){
        var i = +d.getAttribute("data-i");
        var s = car.children[i];
        if (s) s.scrollIntoView({ behavior:"smooth", inline:"center", block:"nearest" });
      });
    });
    // Réécouter par carte
    car.querySelectorAll(".replay").forEach(function(b){
      b.addEventListener("click", function(e){
        e.stopPropagation();
        unlockAudio();
        var id = b.getAttribute("data-id");
        var card = cards.filter(function(x){ return x.id === id; })[0];
        if (card) speak(card.texte_vocal);
      });
    });
    activeIndex = 0;
    car.scrollLeft = 0;
    updatePage();
  }

  // Troncature : au toucher, on déplie / replie le texte.
  $("carousel").addEventListener("click", function(e){
    var el = e.target.closest ? e.target.closest(".clamp") : null;
    if (el) el.classList.toggle("open");
  });

  function activeCard(){ return cards[activeIndex] || null; }

  function computeActive(){
    var car = $("carousel");
    var center = car.scrollLeft + car.clientWidth/2;
    var best = 0, bd = Infinity;
    for (var i=0;i<car.children.length;i++){
      var s = car.children[i];
      var c = s.offsetLeft + s.offsetWidth/2;
      var d = Math.abs(c - center);
      if (d < bd){ bd = d; best = i; }
    }
    if (best !== activeIndex){ activeIndex = best; updatePage(); }
  }
  var scrollT;
  $("carousel").addEventListener("scroll", function(){
    clearTimeout(scrollT); scrollT = setTimeout(computeActive, 80);
  });

  function updatePage(){
    var n = cards.length;
    $("pageInd").textContent = n ? ((activeIndex+1) + "/" + n) : "";
    $("dots").querySelectorAll(".dot-nav").forEach(function(d, i){
      d.classList.toggle("on", i === activeIndex);
    });
    // Changer de carte referme les panneaux d'action.
    resetCausePanel(); resetChoixPanel();
    updateButtons();
  }

  function updateButtons(){
    var fait = document.querySelector(".b-fait");
    var pasfait = document.querySelector(".b-pasfait");
    var encours = document.querySelector(".b-encours");
    var c = activeCard();
    if (!c){
      fait.disabled = pasfait.disabled = encours.disabled = true;
      $("faitNote").textContent = ""; return;
    }
    if (activeIndex === 0){
      // Carte n°1 (en cours de traitement) : FAIT grisé tant que pas EN COURS.
      fait.disabled = isATraiter(c.statut);
      pasfait.disabled = false;
      encours.disabled = false;
      $("faitNote").textContent = isATraiter(c.statut) ? "Passe d'abord EN COURS" : "";
    } else {
      // Autre panne : seul EN COURS (pour la prendre avant la n°1) est actif.
      fait.disabled = true;
      pasfait.disabled = true;
      encours.disabled = false;
      $("faitNote").textContent = "EN COURS pour prendre cette panne avant la n°1";
    }
  }

  function renderState(d){
    $("tech").textContent = d.technicien ? ("· " + d.technicien.id + " · " + (d.technicien.role||"")) : "";
    var fa = Array.isArray(d.file_attente) ? d.file_attente : [];
    var list = [];
    if (d.consigne) list.push(d.consigne);
    for (var i=0;i<fa.length;i++) list.push(fa[i]);
    cards = list;

    var c = d.consigne;
    // Détection d'une nouvelle consigne n°1 (son + voix à l'arrivée)
    if (!c){
      currentConsigne = null; lastSig = undefined; prevStatut = undefined;
    } else {
      var sig = (c.id||"") + "#" + (c.emise_a_minute_sim==null ? "" : c.emise_a_minute_sim);
      var firstLoad = (lastSig === undefined);
      var newArrival = firstLoad || (sig !== lastSig) || (c.statut === "emise" && prevStatut && prevStatut !== "emise");
      lastSig = sig; prevStatut = c.statut;
      currentConsigne = c; currentSig = sig;
      if (newArrival){
        showNewBanner();
        var crit = c.criticite || "";
        playAlert(crit);
        vibrateFor(crit);
        var mySig = sig;
        setTimeout(function(){ if (currentSig === mySig) speakConsigneAuto(); },
          Math.round(alertDuration(crit) * 1000) + 150);
      }
    }

    // Ne reconstruire le carrousel que si l'ensemble des cartes a changé
    // (sinon on perdrait la position de défilement à chaque rafraîchissement).
    var sig2 = sigOf(cards);
    if (sig2 !== cardsSig){
      cardsSig = sig2;
      $("comment").value = "";
      renderCarousel();
    } else {
      updateButtons();
    }
  }

  function showNewBanner(){
    var b = $("newBanner"); b.classList.remove("hidden");
    clearTimeout(b._t); b._t = setTimeout(function(){ b.classList.add("hidden"); }, 8000);
  }

  function renderJournal(list){
    var ul = $("journal"); ul.innerHTML = "";
    if (!list || !list.length){ ul.innerHTML = '<li class="muted">Aucun statut enregistré.</li>'; return; }
    list.forEach(function(e){
      var li = document.createElement("li");
      var when = e.horodatage ? new Date(e.horodatage).toLocaleString("fr-FR") : "";
      if (e.type === "choix_technicien"){
        li.innerHTML = '<span class="j-choix">CHOIX</span> · ' + esc(when)
          + ' — ' + esc(e.consigne_choisie||"?") + ' avant ' + esc(e.consigne_proposee||"?")
          + (e.raison ? ' (' + esc(e.raison) + ')' : '');
      } else {
        li.innerHTML = '<span class="j-'+esc(e.statut)+'">'+esc(STLABEL[e.statut]||e.statut)+'</span> · '
          + esc(when) + (e.commentaire ? ' — '+esc(e.commentaire) : '')
          + ' <span class="muted">('+esc(e.source||"")+')</span>';
      }
      ul.appendChild(li);
    });
  }

  function refresh(){
    api("GET","/api/state").then(function(res){
      if (res.status === 401){ showPin("Code expiré, ressaisissez-le."); return; }
      if (res.status !== 200) return;
      renderState(res.body); renderJournal(res.body.journal);
    }).catch(function(){});
  }

  // ---- Envoi du statut ----
  var sending = false;
  function doStatus(st, comment, cause){
    if (sending) return;
    var c = activeCard();
    if (!c){ toast("Aucune consigne à mettre à jour", "err"); return; }
    sending = true;
    var payload = { statut:st, commentaire:comment, consigne_id:c.id };
    if (cause){
      payload.cause_proposee = cause.proposee;
      payload.cause_confirmee = cause.confirmee;
      payload.cause_validee = cause.validee;
    }
    api("POST","/api/status", payload).then(function(res){
      sending = false;
      if (res.status !== 200){
        var m = res.body && res.body.error === "commentaire_requis" ? "Commentaire obligatoire"
          : res.body && res.body.error === "task_conflict" ? "Consigne déjà traitée, actualisation…"
          : res.body && res.body.error === "ops_unreachable" ? "Service ops injoignable"
          : "Échec de l'envoi";
        toast(m, "err"); refresh(); return;
      }
      toast("Statut enregistré : " + (STLABEL[st]||st), "ok");
      $("comment").value = "";
      resetCausePanel();
      refresh();
    }).catch(function(){ sending = false; toast("Réseau indisponible", "err"); });
  }

  // ---- Panneau cause (clôture FAIT) ----
  function splitCause(cause){
    var i = cause.indexOf("(");
    if (i < 0) return { main: cause.trim(), sub: "" };
    return { main: cause.slice(0, i).trim(), sub: cause.slice(i).trim() };
  }
  function resetCausePanel(){
    $("causePanel").classList.add("hidden");
    $("causeOuiRow").classList.remove("hidden");
    $("causeInput").classList.add("hidden"); $("causeInput").value = "";
    $("causeAutreBtns").classList.add("hidden");
  }
  function openCausePanel(cause){
    var parts = splitCause(cause);
    $("causeMain").textContent = parts.main + " ?";
    $("causeSub").textContent = parts.sub;
    $("causeSub").style.display = parts.sub ? "" : "none";
    $("causeOuiRow").classList.remove("hidden");
    $("causeInput").classList.add("hidden"); $("causeInput").value = "";
    $("causeAutreBtns").classList.add("hidden");
    $("choixPanel").classList.add("hidden");
    $("causePanel").classList.remove("hidden");
    $("causePanel").scrollIntoView({ behavior:"smooth", block:"nearest" });
  }
  function currentCause(){ var c = activeCard(); return (c && c.cause_probable) || ""; }
  $("causeOui").addEventListener("click", function(){
    var cause = currentCause();
    doStatus("fait", $("comment").value.trim(), { proposee:cause, confirmee:cause, validee:true });
  });
  $("causeAutre").addEventListener("click", function(){
    $("causeOuiRow").classList.add("hidden");
    $("causeInput").classList.remove("hidden");
    $("causeAutreBtns").classList.remove("hidden");
    $("causeInput").focus();
  });
  $("causeValider").addEventListener("click", function(){
    var txt = $("causeInput").value.trim();
    if (!txt){ toast("Précisez la cause ou appuyez sur Annuler", "err"); $("causeInput").focus(); return; }
    doStatus("fait", $("comment").value.trim(), { proposee:currentCause(), confirmee:txt, validee:false });
  });
  $("causeAnnuler").addEventListener("click", resetCausePanel);

  // ---- Panneau choix (prendre une autre panne, part 3) ----
  function resetChoixPanel(){
    choixTarget = null; choixRaison = "";
    $("choixPanel").classList.add("hidden");
    $("choixInput").classList.add("hidden"); $("choixInput").value = "";
    $("choixPanel").querySelectorAll(".chip").forEach(function(c){ c.classList.remove("on"); });
  }
  function openChoixPanel(card){
    choixTarget = card; choixRaison = "";
    var n1 = cards[0];
    $("choixQ").textContent = "Tu prends " + machineOf(card) + " avant " + (n1 ? machineOf(n1) : "la n°1") + " ?";
    // Une seule consigne en_cours à la fois : si la n°1 est en cours, on prévient.
    if (n1 && n1.statut === "en_cours"){
      $("choixPause").textContent = "Mettre « " + machineOf(n1) + " » en pause ?";
      $("choixPause").classList.remove("hidden");
    } else {
      $("choixPause").classList.add("hidden");
    }
    $("choixInput").classList.add("hidden"); $("choixInput").value = "";
    $("choixPanel").querySelectorAll(".chip").forEach(function(c){ c.classList.remove("on"); });
    $("causePanel").classList.add("hidden");
    $("choixPanel").classList.remove("hidden");
    $("choixPanel").scrollIntoView({ behavior:"smooth", block:"nearest" });
  }
  $("choixPanel").querySelectorAll(".chip").forEach(function(chip){
    chip.addEventListener("click", function(){
      $("choixPanel").querySelectorAll(".chip").forEach(function(c){ c.classList.remove("on"); });
      chip.classList.add("on");
      var r = chip.getAttribute("data-r");
      if (r === "__autre__"){
        choixRaison = "";
        $("choixInput").classList.remove("hidden"); $("choixInput").focus();
      } else {
        choixRaison = r;
        $("choixInput").classList.add("hidden"); $("choixInput").value = "";
      }
    });
  });
  $("choixValider").addEventListener("click", function(){
    if (!choixTarget){ resetChoixPanel(); return; }
    var autreOn = $("choixPanel").querySelector('.chip[data-r="__autre__"]').classList.contains("on");
    var raison = autreOn ? $("choixInput").value.trim() : choixRaison;
    doChoix(choixTarget.id, raison);
  });
  $("choixAnnuler").addEventListener("click", resetChoixPanel);

  function doChoix(id, raison){
    if (sending) return;
    sending = true;
    api("POST","/api/choix", { consigne_id:id, raison:raison }).then(function(res){
      sending = false;
      if (res.status !== 200){ toast("Échec du choix", "err"); return; }
      toast("Panne prise en compte", "ok");
      resetChoixPanel();
      refresh();
    }).catch(function(){ sending = false; toast("Réseau indisponible", "err"); });
  }

  // ---- Boutons statut ----
  document.querySelectorAll("button.big").forEach(function(btn){
    btn.addEventListener("click", function(){
      unlockAudio();
      if (btn.disabled) return;
      var st = btn.getAttribute("data-st");
      var c = activeCard();
      if (!c) return;
      // EN COURS sur une carte qui n'est pas la n°1 → on prend cette panne en priorité (choix).
      if (st === "en_cours" && activeIndex > 0){ openChoixPanel(c); return; }
      var comment = $("comment").value.trim();
      if (st === "pas_fait" && !comment){ toast("Commentaire obligatoire pour PAS FAIT", "err"); $("comment").focus(); return; }
      // FAIT avec cause probable → panneau de confirmation (2 clics).
      if (st === "fait" && c.cause_probable){ openCausePanel(c.cause_probable); return; }
      doStatus(st, comment, null);
    });
  });

  // ---- CSV ----
  $("csvLink").addEventListener("click", function(e){
    e.preventDefault();
    window.location.href = "/api/journal.csv?pin=" + encodeURIComponent(PIN);
  });

  // ---- Démarrage ----
  refreshSoundUi();
  if (/^[0-9]{6}$/.test(PIN)){
    api("POST","/api/login").then(function(res){ if (res.status===200) showApp(); else { PIN=""; showPin(); } });
  } else { showPin(); }
  setInterval(function(){ if (!$("app").classList.contains("hidden")) refresh(); }, 5000);
})();
</script>
</body>
</html>`;

// ---------- Démarrage ----------
function lanIps() {
  const nets = networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) ips.push(ni.address);
    }
  }
  return ips;
}

server.listen(CONFIG.PORT, CONFIG.HOST, () => {
  const ips = lanIps();
  const url = ips.length ? `http://${ips[0]}:${CONFIG.PORT}` : `http://localhost:${CONFIG.PORT}`;
  console.log('');
  console.log('  🏭  Badge technicien — serveur démarré');
  console.log('  ────────────────────────────────────────');
  console.log(`  Ouvrez sur le téléphone : ${url}`);
  if (ips.length > 1) console.log(`  Autres adresses        : ${ips.slice(1).map((i) => `http://${i}:${CONFIG.PORT}`).join('  ')}`);
  console.log(`  Code d'accès (PIN)      : ${PIN}`);
  console.log('  ────────────────────────────────────────');
  console.log(`  Commande de lancement   : node mobile-app.mjs`);
  console.log(`  Service ops (OPS_URL)   : ${CONFIG.OPS_URL}`);
  console.log(`  Badge (BADGE_ID)        : ${CONFIG.BADGE_ID}`);
  console.log(`  Journal (JOURNAL_FILE)  : ${CONFIG.JOURNAL_FILE}`);
  console.log('');
  console.log('  (Le PIN change à chaque démarrage sauf si vous fixez la variable PIN.)');
  console.log('');
});
