/* ─── NUMBER / CURRENCY FORMATTING ─────────────────────────────────────────── */
// Converts all type="number" inputs to formatted text inputs with live commas.
// Use getFormData(form) instead of new FormData(form) to get clean numeric values.

function formatCommas(val) {
  // Keep digits + one decimal point only
  let s = String(val).replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot !== -1) {
    // Only one decimal allowed; keep up to 2 decimal places
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  }
  const parts = s.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

function stripCommas(val) {
  return String(val).replace(/,/g, '');
}

function attachFormatter(input) {
  if (input._numFormatAttached) return;
  input._numFormatAttached = true;

  input.addEventListener('input', function () {
    const pos = this.selectionStart;
    const before = this.value.slice(0, pos).replace(/,/g, '').length;
    this.value = formatCommas(this.value);
    // Restore cursor: count non-comma chars up to old position
    let count = 0, newPos = 0;
    for (let i = 0; i < this.value.length; i++) {
      if (this.value[i] !== ',') count++;
      if (count === before) { newPos = i + 1; break; }
    }
    try { this.setSelectionRange(newPos, newPos); } catch(e) {}
  });

  input.addEventListener('paste', function () {
    setTimeout(() => { this.value = formatCommas(this.value); }, 0);
  });

  // Format existing value on init
  if (input.value) input.value = formatCommas(input.value);
}

function initNumInputs(root) {
  (root || document).querySelectorAll('input[type="number"]').forEach(input => {
    input.type = 'text';
    input.inputMode = 'decimal';
    input.classList.add('num-input');
    attachFormatter(input);
  });
}

// Call after any dynamic modal open that adds new inputs
function initModalNums(modalId) {
  const el = document.getElementById(modalId);
  if (el) initNumInputs(el);
}

// Drop-in replacement for new FormData(form) — strips commas from num fields
function getFormData(form) {
  const raw = Object.fromEntries(new FormData(form));
  form.querySelectorAll('input.num-input').forEach(input => {
    if (input.name) raw[input.name] = stripCommas(input.value) || '';
  });
  return raw;
}

document.addEventListener('DOMContentLoaded', () => initNumInputs());

/* ─── PHONE FORMATTING (US) ────────────────────────────────────────────── */
// Formats any type="tel" input to (XXX) XXX-XXXX as the user types.

function formatPhoneUS(raw) {
  const d = String(raw).replace(/\D/g, '').slice(0, 10);
  if (d.length === 0) return '';
  if (d.length <= 3)  return '(' + d;
  if (d.length <= 6)  return '(' + d.slice(0,3) + ') ' + d.slice(3);
  return '(' + d.slice(0,3) + ') ' + d.slice(3,6) + '-' + d.slice(6);
}

function attachPhoneFormatter(input) {
  if (input._phoneFormatAttached) return;
  input._phoneFormatAttached = true;
  input.placeholder = '(555) 555-5555';

  input.addEventListener('input', function () {
    const pos   = this.selectionStart;
    const raw   = this.value.replace(/\D/g, '');
    const prev  = this.value;
    this.value  = formatPhoneUS(this.value);
    // Keep cursor at end if user is typing forward
    if (pos >= prev.length) {
      this.selectionStart = this.selectionEnd = this.value.length;
    }
  });

  input.addEventListener('paste', function () {
    setTimeout(() => { this.value = formatPhoneUS(this.value); }, 0);
  });

  // Format existing value on init
  if (input.value) input.value = formatPhoneUS(input.value);
}

function initPhoneInputs(root) {
  (root || document).querySelectorAll('input[type="tel"]').forEach(attachPhoneFormatter);
}

document.addEventListener('DOMContentLoaded', () => initPhoneInputs());

/* ─── TOAST ───────────────────────────────────────────────── */
function showToast(msg, durationMs = 3000) {
  let el = document.getElementById('_toast');
  if (!el) {
    el = document.createElement('div');
    el.id = '_toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), durationMs);
}
