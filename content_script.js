// content_script.js
// Comprehensive font detection from multiple sources: computed styles, @font-face, loaded resources

function unquote(s) {
  s = (s || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function extractFontsFromComputedStyles() {
  const set = new Set();

  // Traverse all elements and check computed styles
  try {
    const walker = document.createTreeWalker(
      document.body || document.documentElement,
      NodeFilter.SHOW_ELEMENT,
      null,
      false
    );

    let el;
    let count = 0;
    while ((el = walker.nextNode()) && count < 5000) {
      count++;
      try {
        const cs = window.getComputedStyle(el);
        if (!cs) continue;
        const fam = cs.getPropertyValue('font-family');
        if (!fam) continue;

        fam.split(',').forEach(part => {
          const s = unquote(part);
          if (s && s.length > 0) set.add(s);
        });
      } catch (err) {
        // ignore problematic elements
      }
    }
  } catch (err) {
    console.warn('Error traversing computed styles:', err);
  }

  // Check common text elements directly
  try {
    const selectors = ['body', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div', 'a', 'button', 'input', 'label'];
    for (const selector of selectors) {
      try {
        const els = document.querySelectorAll(selector);
        for (let i = 0; i < Math.min(els.length, 100); i++) {
          try {
            const cs = window.getComputedStyle(els[i]);
            const fam = cs.getPropertyValue('font-family');
            if (fam) {
              fam.split(',').forEach(part => {
                const s = unquote(part);
                if (s && s.length > 0) set.add(s);
              });
            }
          } catch (err) {
            // skip
          }
        }
      } catch (err) {
        // skip selector
      }
    }
  } catch (err) {
    console.warn('Error checking common elements:', err);
  }

  return Array.from(set).sort();
}

function collectFontFaceMap() {
  // Map font family name -> { urls, weights, styles }
  const map = new Map();
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (err) {
        // cross-origin stylesheet or CORS issue
        continue;
      }
      if (!rules) continue;

      for (const rule of Array.from(rules)) {
        // CSSRule.FONT_FACE_RULE = 5
        if (rule.type === 5 || (rule.cssText && rule.cssText.toLowerCase().includes('@font-face'))) {
          try {
            const style = rule.style;
            if (!style) continue;

            const ff = style.getPropertyValue('font-family');
            if (!ff) continue;

            const family = unquote(ff);
            const src = style.getPropertyValue('src');
            const weight = style.getPropertyValue('font-weight') || '400';
            const fontStyle = style.getPropertyValue('font-style') || 'normal';

            const urls = [];
            if (src) {
              const re = /url\((?:"|')?([^"')]+)(?:"|')?\)/g;
              let m;
              while ((m = re.exec(src)) !== null) {
                if (m[1]) {
                  try {
                    const abs = new URL(m[1], location.href).href;
                    urls.push(abs);
                  } catch (err) {
                    urls.push(m[1]);
                  }
                }
              }
            }

            if (!map.has(family)) {
              map.set(family, { urls: [], weights: new Set(), styles: new Set() });
            }
            const entry = map.get(family);
            entry.urls.push(...urls);
            entry.weights.add(weight);
            entry.styles.add(fontStyle);
          } catch (err) {
            console.warn('Error parsing @font-face rule:', err);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error collecting @font-face rules:', err);
  }

  // Normalize to simple structure
  const result = new Map();
  for (const [fam, data] of map.entries()) {
    result.set(fam, {
      urls: Array.from(new Set(data.urls)),
      weights: Array.from(data.weights).join(', '),
      styles: Array.from(data.styles).join(', ')
    });
  }
  return result;
}

function getLoadedFontResources() {
  try {
    const entries = performance.getEntriesByType('resource') || [];
    const fonts = entries.filter(e => {
      if (e.initiatorType === 'font') return true;
      return /\.woff2?$|\.ttf$|\.otf$|\.eot(\?|$)/i.test(e.name || '');
    }).map(e => e.name || e.uri || '');
    return Array.from(new Set(fonts));
  } catch (err) {
    return [];
  }
}

function buildFontEntries() {
  const families = extractFontsFromComputedStyles();
  const ffMap = collectFontFaceMap();
  const loadedResources = getLoadedFontResources();

  console.log('Families:', families.length);
  console.log('FontFace map:', ffMap.size);
  console.log('Loaded resources:', loadedResources.length);

  const results = new Map();

  // Add all families from computed styles
  families.forEach(family => {
    if (!results.has(family)) {
      results.set(family, {
        family,
        source: 'system',
        url: '',
        weight: '',
        style: ''
      });
    }
  });

  // Enrich with @font-face info
  for (const [fam, ffData] of ffMap.entries()) {
    const entry = results.get(fam) || {
      family: fam,
      source: 'system',
      url: '',
      weight: '',
      style: ''
    };

    if (ffData.urls && ffData.urls.length > 0) {
      entry.url = ffData.urls[0];
      try {
        entry.source = (new URL(ffData.urls[0], location.href)).origin === location.origin ? 'local' : 'remote';
      } catch (err) {
        entry.source = 'remote';
      }
    }
    entry.weight = ffData.weights || '';
    entry.style = ffData.styles || '';
    results.set(fam, entry);
  }

  // Add unmatched loaded resources
  const usedUrls = new Set();
  for (const data of results.values()) {
    if (data.url) usedUrls.add(data.url);
  }

  for (const url of loadedResources) {
    if (!usedUrls.has(url)) {
      const basename = url.split('/').pop() || url;
      try {
        const isLocal = (new URL(url, location.href)).origin === location.origin;
        results.set(`[${basename}]`, {
          family: basename,
          source: isLocal ? 'local' : 'remote',
          url,
          weight: '',
          style: ''
        });
      } catch (err) {
        results.set(`[${basename}]`, {
          family: basename,
          source: 'remote',
          url,
          weight: '',
          style: ''
        });
      }
    }
  }

  return Array.from(results.values());
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'getFonts') {
    try {
      const fonts = buildFontEntries();
      console.log('Sending fonts:', fonts.length);
      sendResponse({ fonts });
    } catch (err) {
      console.error('Error in getFonts handler:', err);
      sendResponse({ fonts: [] });
    }
    return true;
  }
});

window._fontAnalyzer_getFonts = buildFontEntries;
