# Font Analyzer — Chrome Extension

A Chrome extension that detects and lists all fonts used on the current page, distinguishing between fonts loaded from the site's origin versus external/system fonts. The extension displays font families, source information, URLs, and font weights/styles in an easy-to-read table.

## Features

- **Comprehensive Font Detection**: Finds fonts from multiple sources:
  - Computed styles (applied to DOM elements)
  - @font-face declarations from accessible stylesheets
  - Loaded font resources (from Network tab)
  
- **Source Classification**:
  - **Local** (green): Fonts loaded from the current domain
  - **Remote** (orange): Fonts from external CDNs or third-party sources
  - **System** (gray): Fallback system fonts without external URLs

- **Rich UI**:
  - Wide table view (1500px) showing Family, Sample, Source, URL, Weight/Style
  - Filter by font family name
  - Select all fonts, or select only local fonts
  - Copy selected font names to clipboard

- **OAuth2-Protected Pages**: Works on pages requiring authentication; just log in first, then open the extension popup

## Installation

### For Development (Unpacked Extension)

1. Open Chrome and go to `chrome://extensions`
2. Enable "Developer mode" (top-right toggle)
3. Click "Load unpacked"
4. Select the `FontAnalyzer` folder: `c:\Projects\FontAnalyzer`
5. The extension icon will appear in your Chrome toolbar

### Using the Extension

1. Navigate to any webpage (log in if the page requires authentication)
2. Click the **Font Analyzer** icon in the Chrome toolbar
3. The popup will display all detected fonts in a table with columns:
   - **Family**: Font name
   - **Sample**: Preview text rendered with the font
   - **Source**: Badge showing Local, Remote, or System
   - **URL**: Link to the font file (if available)
   - **Weight / Style**: Font weight and style (e.g., "700 / italic")

4. Use the controls:
   - **Filter**: Type to search by font family name
   - **Select all**: Check all fonts
   - **Select local only**: Check only fonts loaded from this site
   - **Copy selected**: Copy selected font names to clipboard (one per line)

## Technical Details

### How It Works

1. **Content Script** (`content_script.js`):
   - Scans the DOM tree for computed font-family styles
   - Reads accessible @font-face rules from stylesheets
   - Detects loaded font resources from the performance API
   - Combines all sources and classifies fonts by origin

2. **Popup** (`popup.html` + `popup.js`):
   - Requests font data from the content script via messaging
   - Renders a responsive table with filtering and selection
   - Supports clipboard copy of selected fonts

3. **Manifest** (`manifest.json`):
   - Defines the extension (MV3 - Manifest V3)
   - Registers the content script to run on all pages
   - Requests permissions: activeTab, scripting, clipboardWrite, and <all_urls>

### Limitations

- **Cross-origin Stylesheets**: Cannot read @font-face rules from cross-origin stylesheets due to CORS restrictions. Only accessible stylesheets are inspected.
- **Font File Parsing**: Cannot automatically determine font family names from unmatched font files. Files that don't match @font-face declarations are displayed by their filename/URL.
- **Performance**: Large pages (5000+ elements) are limited to scanning the first 5000 elements to avoid slowdown.

## Files

- `manifest.json` — Extension configuration (MV3)
- `popup.html` — Popup UI layout
- `popup.js` — Popup logic and event handlers
- `content_script.js` — Font detection logic
- `README.md` — This file

## Troubleshooting

### No fonts appear in the popup
- Ensure the page has fully loaded before opening the popup
- Check the popup console (right-click in popup → Inspect → Console tab) for debug logs
- Pages with dynamically-injected fonts may require waiting a moment after page load

### Some fonts are missing
- Fonts loaded via JavaScript frameworks or dynamic CSS injection may not be detected
- @font-face rules in cross-origin stylesheets (CDNs) won't be read due to CORS
- Fonts in iframes or shadow DOM may not be visible

### Extension not working on a specific page
- Some pages block extensions; try a different page to test
- If the page uses strict CSP (Content Security Policy), the content script may be blocked
- Verify the extension is enabled on the page (check chrome://extensions)

## Future Enhancements

- Parse font file metadata to extract family names when @font-face is unavailable
- Support for iframes and shadow DOM fonts
- Export font data in JSON or CSS format
- Caching of detected fonts per page
- Integration with font analysis server (backend)
