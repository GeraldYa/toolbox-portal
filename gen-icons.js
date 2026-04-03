const fs = require('fs');
const path = require('path');

// Load API key directly
const envContent = fs.readFileSync('/home/gerald/.claude/workspace/esp32-ai-display/server/.env', 'utf8');
const API_KEY = envContent.match(/GEMINI_API_KEY=(.+)/)?.[1]?.trim();

const API_URL = 'https://api.tokentrove.co/v1beta/models/gemini-3.1-flash-image-preview:generateContent';
const ICONS_DIR = path.join(__dirname, 'public/icons');

const STYLE = `App icon design requirements:
- Square format, 256x256 pixels
- Clean flat design, suitable as an app icon
- Bold, simple, instantly recognizable at small sizes
- Dark background preferred (dark navy, dark gray, or brand color)
- No text, no labels, just the icon/logo mark
- Smooth edges, minimal detail, high contrast`;

const ICONS = [
  ['chatgpt', `${STYLE}\n\nIcon: ChatGPT by OpenAI. Clean white OpenAI bloom/flower logo mark centered on a rich green (#10A37F) rounded square background. Iconic, minimal.`],
  ['claude', `${STYLE}\n\nIcon: Claude by Anthropic. A stylized open arc or crescent shape in warm white/cream on a warm terracotta/coral background (#CC785C). Elegant and minimal, suggesting intelligence.`],
  ['gemini', `${STYLE}\n\nIcon: Google Gemini AI. A beautiful four-pointed star shape with a gradient from blue to purple to pink, on a very dark navy background. Clean and cosmic-looking.`],
  ['grok', `${STYLE}\n\nIcon: Grok by xAI (Elon Musk). Bold white X shape on a pure black background. Very minimal, sharp, geometric. The X is thick and centered.`],
  ['deepseek', `${STYLE}\n\nIcon: DeepSeek AI. A sleek whale or orca silhouette in white/light blue on a deep navy blue background (#1E3A8A). Clean, friendly, tech-forward.`],
  ['ugos', `${STYLE}\n\nIcon: UGOS NAS storage management. Clean white server rack or hard drive stack icon on a deep blue background. Minimal, technical, modern. Three horizontal bars suggesting storage layers.`],
  ['mteam', `${STYLE}\n\nIcon: M-Team private tracker. A bold horseshoe magnet icon in white with red and blue poles on a dark charcoal background. Clean, simple, iconic.`],
];

async function generateIcon(id, prompt) {
  const pngPath = path.join(ICONS_DIR, `${id}.png`);
  if (fs.existsSync(pngPath)) {
    console.log(`[${id}] Already exists, skipping`);
    return true;
  }

  console.log(`[${id}] Generating...`);
  try {
    const resp = await fetch(`${API_URL}?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['image', 'text'] }
      })
    });

    if (!resp.ok) {
      const err = await resp.text();
      console.error(`[${id}] API error ${resp.status}: ${err.slice(0, 200)}`);
      return false;
    }

    const json = await resp.json();
    const parts = json.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find(p => p.inlineData);
    if (!imgPart) {
      console.error(`[${id}] No image in response`);
      return false;
    }

    const buf = Buffer.from(imgPart.inlineData.data, 'base64');
    fs.writeFileSync(pngPath, buf);
    console.log(`[${id}] OK (${(buf.length / 1024).toFixed(1)}KB) -> ${pngPath}`);
    return true;
  } catch (e) {
    console.error(`[${id}] Error: ${e.message}`);
    return false;
  }
}

async function main() {
  if (!API_KEY) {
    console.error('No GEMINI_API_KEY found');
    process.exit(1);
  }

  let success = 0, fail = 0;
  for (const [id, prompt] of ICONS) {
    const ok = await generateIcon(id, prompt);
    if (ok) success++; else fail++;
    if (success + fail < ICONS.length) await new Promise(r => setTimeout(r, 2000));
  }
  console.log(`\nDone: ${success} OK, ${fail} failed`);
}

main();
