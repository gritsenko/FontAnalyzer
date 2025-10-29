// popup.js
// Render font table with family, sample, source, URL, and weight/style columns

'use strict';

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else e.setAttribute(k, attrs[k]);
  }
  for (const c of children) {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else if (c) e.appendChild(c);
  }
  return e;
}

async function getFontsFromTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs || !tabs[0]) return [];
  try {
    const resp = await chrome.tabs.sendMessage(tabs[0].id, { type: 'getFonts' });
    return resp && resp.fonts ? resp.fonts : [];
  } catch (err) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        files: ['content_script.js']
      });
      const resp2 = await chrome.tabs.sendMessage(tabs[0].id, { type: 'getFonts' });
      return resp2 && resp2.fonts ? resp2.fonts : [];
    } catch (err2) {
      console.error('Failed to get fonts from tab', err2);
      return [];
    }
  }
}

function renderFonts(fontObjects) {
  const container = document.getElementById('fonts');
  container.innerHTML = '';

  if (!Array.isArray(fontObjects) || fontObjects.length === 0) {
    container.textContent = 'No fonts found on this page.';
    return;
  }

  const local = fontObjects.filter(f => f && f.source === 'local');
  const remote = fontObjects.filter(f => f && f.source !== 'local');

  function renderGroup(title, arr) {
    const frag = document.createDocumentFragment();
    const header = el('div', { class: 'group-header' }, title + ` (${arr.length})`);
    frag.appendChild(header);

    arr.forEach((f) => {
      const row = el('div', { class: 'font-row' });
      
      const family = el('div', { class: 'family family-col' }, f.family || '(unknown)');
      row.appendChild(family);

      const sample = el('div', { class: 'sample sample-col', style: `font-family: "${f.family}";` }, 'The quick brown fox');
      row.appendChild(sample);

      const source = el('div', { class: `source source-col source-${f.source || 'system'}` }, (f.source || 'system').toUpperCase());
      row.appendChild(source);

      const url = el('div', { class: 'url url-col', title: f.url || '(no URL)' }, f.url || '(system font)');
      row.appendChild(url);

      const weight = el('div', { class: 'weight-style weight-col' }, (f.weight || 'normal') + (f.style && f.style !== 'normal' ? ' / ' + f.style : ''));
      row.appendChild(weight);

      frag.appendChild(row);
    });
    return frag;
  }

  if (local.length) {
    container.appendChild(renderGroup('Loaded from this site', local));
  }
  if (remote.length) {
    container.appendChild(renderGroup('Other fonts', remote));
  }

  const filter = document.getElementById('filter');
  filter.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    Array.from(container.querySelectorAll('.font-row')).forEach(row => {
      const familyEl = row.querySelector('.family');
      const family = familyEl ? familyEl.textContent.toLowerCase() : '';
      row.style.display = family.includes(q) ? '' : 'none';
    });
    Array.from(container.querySelectorAll('.group-header')).forEach(h => {
      let foundVisible = false;
      let node = h.nextSibling;
      while (node) {
        if (node.classList && node.classList.contains('group-header')) break;
        if (node.classList && node.classList.contains('font-row') && node.style.display !== 'none') { foundVisible = true; break; }
        node = node.nextSibling;
      }
      h.style.display = foundVisible ? '' : 'none';
    });
  });

  window._fontData = fontObjects;
}

async function generateMarkdownTable(fonts, pageUrl) {
  const lines = [];
  lines.push(`**Site:** ${pageUrl}`);
  lines.push('');
  lines.push('| Font Name | Source | URL |');
  lines.push('|-----------|--------|-----|');
  
  fonts.forEach(f => {
    const fontName = f.family || '(unknown)';
    const source = (f.source || 'system').toUpperCase();
    const url = f.url || '(system font)';
    lines.push(`| ${fontName} | ${source} | ${url} |`);
  });
  
  return lines.join('\n');
}

async function copyFontsAsMarkdown(fonts, btn) {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const pageUrl = tabs && tabs[0] ? tabs[0].url : 'unknown';
  const markdown = await generateMarkdownTable(fonts, pageUrl);
  try {
    await navigator.clipboard.writeText(markdown);
    const orig = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = orig, 1200);
  } catch (err) {
    console.error('Clipboard write failed', err);
    alert('Copy failed: ' + err.message);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const raw = await getFontsFromTab();
    console.log('Got raw fonts from tab:', raw);

    if (!Array.isArray(raw) || raw.length === 0) {
      console.log('No fonts returned');
      renderFonts([]);
      return;
    }

    const fontObjects = Array.isArray(raw) ? raw.filter(Boolean) : [];
    console.log('Final fontObjects:', fontObjects);
    renderFonts(fontObjects);

    const copyAllBtn = document.getElementById('copyAll');
    const copyLocalsBtn = document.getElementById('copyLocals');
    
    copyAllBtn.onclick = () => copyFontsAsMarkdown(fontObjects, copyAllBtn);
    copyLocalsBtn.onclick = () => {
      const locals = fontObjects.filter(f => f && f.source === 'local');
      copyFontsAsMarkdown(locals, copyLocalsBtn);
    };
  } catch (err) {
    console.error('Error in DOMContentLoaded:', err);
    renderFonts([]);
  }
});
