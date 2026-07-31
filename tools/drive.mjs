/**
 * Drives headless Chrome over the DevTools protocol.
 *
 *   node tools/drive.mjs <url> [outfile.png] [--width=1280] [--height=2400]
 *                              [--wait=<js expression>] [--click=<selector>]
 *                              [--theme=dark|light] [--timeout=60000]
 *
 * Why not just `chrome --screenshot`: this page does its work after load, so a
 * plain screenshot catches an empty shell. This waits on a real condition and
 * relays console output and page errors, which is what makes failures debuggable.
 *
 * Needs no packages: Node 22 has a global WebSocket, and CDP is plain JSON.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const url = args[0];
const out = args.find((a) => a.endsWith('.png'));
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const width = Number(opt('width', 1280));
const height = Number(opt('height', 2400));
const waitFor = opt('wait', 'true');
const clickSel = opt('click', null);
const theme = opt('theme', null);
const timeout = Number(opt('timeout', 60000));

if (!url) {
  console.error('usage: node tools/drive.mjs <url> [out.png] [--wait=expr]');
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), 'unwrapped-chrome-'));
const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  `--window-size=${width},${height}`,
  '--force-device-scale-factor=1', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const wsUrl = await new Promise((resolve, reject) => {
  let buffer = '';
  const timer = setTimeout(() => reject(new Error('Chrome did not report a port')), 15000);
  chrome.stderr.on('data', (chunk) => {
    buffer += chunk;
    const match = /ws:\/\/[^\s]+/.exec(buffer);
    if (match) { clearTimeout(timer); resolve(match[0]); }
  });
  chrome.on('exit', (code) => reject(new Error(`Chrome exited early (${code})`)));
});

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = () => reject(new Error('CDP socket failed'));
});

let nextId = 1;
const pending = new Map();
const sessions = new Map();

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  handleEvent(msg);
};

function send(method, params = {}, sessionId) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const logs = [];
function handleEvent(msg) {
  const { method, params } = msg;
  if (method === 'Runtime.consoleAPICalled') {
    const text = (params.args || [])
      .map((a) => (a.value !== undefined ? a.value : a.description)).join(' ');
    logs.push(`[${params.type}] ${text}`);
  } else if (method === 'Runtime.exceptionThrown') {
    const d = params.exceptionDetails || {};
    logs.push(`[error] ${d.text || ''} ${d.exception ? d.exception.description : ''}`);
  } else if (method === 'Log.entryAdded') {
    logs.push(`[${params.entry.level}] ${params.entry.text}`);
  }
}

// One tab, one session; the worker attaches as its own target so its console
// output and exceptions surface too.
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Runtime.enable', {}, sessionId);
await send('Log.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Target.setAutoAttach',
  { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);

if (theme) {
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: theme }],
  }, sessionId);
}

// A narrow --window-size is clamped by the OS window manager, so a real
// viewport test needs device-metrics emulation rather than a small window.
if (Number(opt('mobile', 0))) {
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: true,
  }, sessionId);
  await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
}

await send('Page.navigate', { url }, sessionId);

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  }, sessionId);
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text
      + (res.exceptionDetails.exception ? ` ${res.exceptionDetails.exception.description}` : ''));
  }
  return res.result.value;
}

const deadline = Date.now() + timeout;
async function waitUntil(expression, label) {
  for (;;) {
    let ok = false;
    try {
      ok = await evaluate(`Boolean(${expression})`);
    } catch { /* page still navigating */ }
    if (ok) return;
    if (Date.now() > deadline) {
      console.error(`timeout waiting for ${label}: ${expression}`);
      if (logs.length) console.error(logs.join('\n'));
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

await waitUntil('document.readyState === "complete"', 'load');
if (clickSel) {
  await waitUntil(`document.querySelector(${JSON.stringify(clickSel)})`, 'click target');
  await evaluate(`document.querySelector(${JSON.stringify(clickSel)}).click()`);
}
await waitUntil(waitFor, 'condition');

// Anything the caller wants to run once the page has settled — scrolling to a
// section, opening a modal, toggling a filter — before the frame is captured.
const evalAfter = opt('eval', null);
if (evalAfter) {
  await evaluate(evalAfter);
  await new Promise((r) => setTimeout(r, 400));
}

const metrics = await evaluate(
  'JSON.stringify({h: document.documentElement.scrollHeight, '
  + 'w: document.documentElement.scrollWidth, iw: innerWidth})',
);
console.log(`page ${metrics}`);
if (logs.length) console.log(logs.join('\n'));

if (out) {
  const full = Number(opt('full', 0));
  if (full) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height: JSON.parse(metrics).h, deviceScaleFactor: 1, mobile: false,
    }, sessionId);
  }
  const shot = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`wrote ${out}`);
}

ws.close();
chrome.kill();
process.exit(0);
