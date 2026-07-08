/*
 * edit-mode.js — 共享的“站长编辑模式”基础设施。
 *
 * 提供:解锁门禁(快捷键 / 隐藏按钮 + 口令) · 悬浮工具条 · 本地文件绑定与保存
 * (File System Access API,写回磁盘上的真实源文件;不支持的浏览器降级为下载)。
 *
 * 不了解任何页面的具体数据结构 —— 每个页面通过 EditMode.init({ files: [...] })
 * 注册自己能保存的文件,并提供一个 serialize() 回调返回要写入的文本。
 *
 * 首次使用前,在浏览器控制台运行一次:
 *   await EditMode.hashPassphrase('你的口令')
 * 把打印出的十六进制字符串粘贴进下面的 PASSPHRASE_HASH 常量。
 * 注意:这只是防止访客误触编辑入口的门禁,不是真正的安全机制 ——
 * 保存动作只能写到"当前打开这个网页的人"自己电脑上被授权的文件,
 * 访客即使解锁了编辑模式,也不可能把改动写回站长的真实源文件。
 */
(function () {
  'use strict';

  const PASSPHRASE_HASH = 'd432ed21e8e0e303c6bcdb5a4571dd2ca89dab8c3cc331dbfa79dc3ae424309d';

  const UNLOCK_KEY = 'editModeUnlocked';
  const DB_NAME = 'edit-mode-fs';
  const DB_STORE = 'handles';
  const DB_VERSION = 1;

  let unlocked = localStorage.getItem(UNLOCK_KEY) === '1';
  const listeners = [];
  const files = new Map(); // id -> { id, label, suggestedName, mimeType, serialize, handle, status }

  function notify() {
    document.body.classList.toggle('edit-mode', unlocked);
    listeners.forEach((cb) => {
      try { cb(unlocked); } catch (e) { console.error('[EditMode] onChange listener error', e); }
    });
  }

  // ---------------- passphrase ----------------

  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function promptUnlock() {
    if (unlocked) return;
    const pass = window.prompt('编辑模式口令:');
    if (pass == null) return;
    if (!PASSPHRASE_HASH) {
      window.alert('尚未设置口令。请在控制台运行 await EditMode.hashPassphrase("你的口令") 并把结果填入 edit-mode.js 的 PASSPHRASE_HASH。');
      return;
    }
    const hash = await sha256Hex(pass);
    if (hash === PASSPHRASE_HASH) {
      unlocked = true;
      localStorage.setItem(UNLOCK_KEY, '1');
      notify();
      renderToolbar();
    }
  }

  function lock() {
    unlocked = false;
    localStorage.removeItem(UNLOCK_KEY);
    notify();
    renderToolbar();
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'E' || e.key === 'e')) {
      e.preventDefault();
      promptUnlock();
    }
  });

  function injectUnlockDot() {
    const dot = document.createElement('div');
    dot.id = 'edit-mode-unlock-dot';
    dot.setAttribute('data-edit-ui', '');
    dot.addEventListener('click', promptUnlock);
    document.body.appendChild(dot);
  }

  // ---------------- IndexedDB handle storage ----------------

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => { req.result.createObjectStore(DB_STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------------- file registry ----------------

  function isFSAAvailable() {
    return typeof window.showOpenFilePicker === 'function';
  }

  async function refreshStatus(fileId) {
    const f = files.get(fileId);
    if (!f) return;
    if (!isFSAAvailable()) { f.status = 'unsupported'; return; }
    if (!f.handle) {
      try { f.handle = await idbGet(fileId); } catch (e) { /* ignore */ }
    }
    if (!f.handle) { f.status = 'unbound'; return; }
    try {
      const perm = await f.handle.queryPermission({ mode: 'readwrite' });
      f.status = perm === 'granted' ? 'bound' : 'needs-reauth';
    } catch (e) {
      f.status = 'unbound';
    }
  }

  async function bind(fileId) {
    const f = files.get(fileId);
    if (!f || !isFSAAvailable()) return;
    const ext = '.' + f.suggestedName.split('.').pop();
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({
        types: [{ description: f.label, accept: { [f.mimeType]: [ext] } }],
      });
    } catch (e) {
      return; // user cancelled the picker
    }
    const perm = await handle.requestPermission({ mode: 'readwrite' });
    f.handle = handle;
    f.status = perm === 'granted' ? 'bound' : 'needs-reauth';
    await idbSet(fileId, handle);
    renderToolbar();
  }

  async function reauth(fileId) {
    const f = files.get(fileId);
    if (!f || !f.handle) return;
    const perm = await f.handle.requestPermission({ mode: 'readwrite' });
    f.status = perm === 'granted' ? 'bound' : 'needs-reauth';
    renderToolbar();
  }

  function triggerDownload(text, filename, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveFile(fileId) {
    const f = files.get(fileId);
    if (!f) return { ok: false, method: null };
    const text = f.serialize();
    if (isFSAAvailable() && f.status === 'bound' && f.handle) {
      try {
        const writable = await f.handle.createWritable();
        await writable.write(text);
        await writable.close();
        return { ok: true, method: 'fsa', label: f.label };
      } catch (e) {
        console.error('[EditMode] direct save failed, falling back to download', e);
      }
    }
    triggerDownload(text, f.suggestedName, f.mimeType);
    return { ok: true, method: 'download', label: f.label };
  }

  async function saveAll() {
    const results = [];
    for (const id of files.keys()) results.push(await saveFile(id));
    const fsaCount = results.filter((r) => r.method === 'fsa').length;
    const dlCount = results.filter((r) => r.method === 'download').length;
    let msg = '';
    if (fsaCount) msg += `已保存 ${fsaCount} 个文件到磁盘。`;
    if (dlCount) msg += `${dlCount} 个文件已下载,请手动替换源文件。`;
    showToast(msg || '没有已注册的文件。');
    return results;
  }

  // ---------------- toolbar UI ----------------

  let toolbarEl = null;
  let toolbarSlotEl = null;
  let toastTimer = null;

  function showToast(message) {
    let toast = document.getElementById('edit-mode-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'edit-mode-toast';
      toast.setAttribute('data-edit-ui', '');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function statusLabel(status) {
    switch (status) {
      case 'bound': return '已绑定';
      case 'needs-reauth': return '需重新授权';
      case 'unsupported': return '浏览器不支持直接保存';
      default: return '未绑定';
    }
  }

  function injectStyles() {
    if (document.getElementById('edit-mode-styles')) return;
    const style = document.createElement('style');
    style.id = 'edit-mode-styles';
    style.setAttribute('data-edit-ui', '');
    style.textContent = `
      #edit-mode-unlock-dot {
        position: fixed; left: 8px; bottom: 8px; width: 10px; height: 10px;
        border-radius: 50%; background: #888; opacity: 0.12; cursor: pointer;
        z-index: 99998; transition: opacity .15s ease;
      }
      #edit-mode-unlock-dot:hover { opacity: 0.6; }
      body.edit-mode #edit-mode-unlock-dot { display: none; }

      #edit-toolbar {
        position: fixed; right: 14px; bottom: 14px; z-index: 99999;
        display: none; flex-direction: column; gap: 8px;
        background: rgba(20,20,24,0.94); color: #f0f0f2;
        border: 1px solid rgba(255,255,255,0.14); border-radius: 12px;
        padding: 12px 14px; font: 12.5px/1.4 -apple-system, "Segoe UI", "PingFang SC", sans-serif;
        box-shadow: 0 8px 28px rgba(0,0,0,0.35); max-width: 300px;
      }
      #edit-toolbar.open { display: flex; }
      #edit-toolbar .et-title { font-weight: 700; letter-spacing: 0.4px; opacity: 0.85; }
      #edit-toolbar .et-file-row { display: flex; align-items: center; gap: 6px; justify-content: space-between; }
      #edit-toolbar .et-file-label { opacity: 0.85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #edit-toolbar .et-file-status { font-size: 11px; opacity: 0.6; white-space: nowrap; }
      #edit-toolbar button {
        background: rgba(255,255,255,0.1); color: #fff; border: 1px solid rgba(255,255,255,0.18);
        border-radius: 7px; padding: 5px 9px; font-size: 11.5px; cursor: pointer; white-space: nowrap;
      }
      #edit-toolbar button:hover { background: rgba(255,255,255,0.18); }
      #edit-toolbar .et-actions { display: flex; gap: 6px; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.12); }
      #edit-toolbar .et-actions button { flex: 1; }
      #edit-toolbar .et-save { background: rgba(70,140,255,0.28) !important; border-color: rgba(120,170,255,0.5) !important; }
      #edit-toolbar-slot { display: flex; flex-direction: column; gap: 6px; }
      #edit-toolbar-slot:empty { display: none; }

      #edit-mode-toast {
        position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%) translateY(12px);
        background: rgba(20,20,24,0.95); color: #fff; padding: 9px 16px; border-radius: 20px;
        font: 12.5px/1.4 -apple-system, "Segoe UI", "PingFang SC", sans-serif;
        border: 1px solid rgba(255,255,255,0.14); z-index: 100000;
        opacity: 0; pointer-events: none; transition: opacity .2s ease, transform .2s ease;
      }
      #edit-mode-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
    `;
    document.head.appendChild(style);
  }

  function buildToolbar() {
    toolbarEl = document.createElement('div');
    toolbarEl.id = 'edit-toolbar';
    toolbarEl.setAttribute('data-edit-ui', '');

    const title = document.createElement('div');
    title.className = 'et-title';
    title.textContent = '✎ 编辑模式';
    toolbarEl.appendChild(title);

    toolbarSlotEl = document.createElement('div');
    toolbarSlotEl.id = 'edit-toolbar-slot';
    toolbarSlotEl.setAttribute('data-edit-ui', '');
    toolbarEl.appendChild(toolbarSlotEl);

    const filesBox = document.createElement('div');
    filesBox.id = 'edit-toolbar-files';
    toolbarEl.appendChild(filesBox);

    const actions = document.createElement('div');
    actions.className = 'et-actions';
    const saveBtn = document.createElement('button');
    saveBtn.className = 'et-save';
    saveBtn.textContent = '保存';
    saveBtn.addEventListener('click', saveAll);
    const lockBtn = document.createElement('button');
    lockBtn.textContent = '锁定';
    lockBtn.addEventListener('click', lock);
    actions.appendChild(saveBtn);
    actions.appendChild(lockBtn);
    toolbarEl.appendChild(actions);

    document.body.appendChild(toolbarEl);
  }

  function renderToolbar() {
    if (!toolbarEl) return;
    toolbarEl.classList.toggle('open', unlocked);
    if (!unlocked) return;

    const filesBox = document.getElementById('edit-toolbar-files');
    filesBox.innerHTML = '';
    files.forEach((f) => {
      const row = document.createElement('div');
      row.className = 'et-file-row';
      const label = document.createElement('span');
      label.className = 'et-file-label';
      label.textContent = f.label;
      row.appendChild(label);

      const status = document.createElement('span');
      status.className = 'et-file-status';
      status.textContent = statusLabel(f.status);
      row.appendChild(status);

      if (f.status === 'unbound') {
        const btn = document.createElement('button');
        btn.textContent = '绑定';
        btn.addEventListener('click', () => bind(f.id));
        row.appendChild(btn);
      } else if (f.status === 'needs-reauth') {
        const btn = document.createElement('button');
        btn.textContent = '重新授权';
        btn.addEventListener('click', () => reauth(f.id));
        row.appendChild(btn);
      }
      filesBox.appendChild(row);
    });
  }

  // ---------------- public API ----------------

  async function init(config) {
    injectStyles();
    (config.files || []).forEach((f) => {
      files.set(f.id, Object.assign({ status: 'unbound', handle: null }, f));
    });
    injectUnlockDot();
    buildToolbar();
    for (const id of files.keys()) await refreshStatus(id);
    renderToolbar();
    notify();
  }

  window.EditMode = {
    init,
    // replays the current state immediately on subscription — callers register
    // this after `await EditMode.init(...)` resolves, by which point the initial
    // notify() has already fired, so without a replay they'd miss the starting state.
    onChange(cb) {
      listeners.push(cb);
      cb(unlocked);
    },
    isUnlocked: () => unlocked,
    isFSAAvailable,
    bind,
    reauth,
    saveFile,
    saveAll,
    lock,
    status: (id) => (files.get(id) || {}).status || 'unbound',
    hashPassphrase: sha256Hex,
    showToast,
    get toolbarSlot() { return toolbarSlotEl; },
  };
})();
