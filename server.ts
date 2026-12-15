import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sanitizeSvg(raw: string): string | null {
  const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<image\b[^>]*>/gi, '');

  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 256 256"');
  }
  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/generate-crest', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error:
            'مفتاح GEMINI_API_KEY غير متوفر حالياً. يمكنك رفع شعار ناديك من ذاكرة الجهاز أو ضبط المفتاح من الإعدادات.',
        });
      }

      const body = req.body as {
        clubName?: string;
        primaryColor?: string;
        secondaryColor?: string;
        motif?: string;
      };

      const clubName = String(body.clubName ?? '').trim().slice(0, 60);
      const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(String(body.primaryColor ?? ''))
        ? String(body.primaryColor)
        : '#047857';
      const secondaryColor = /^#[0-9A-Fa-f]{6}$/.test(String(body.secondaryColor ?? ''))
        ? String(body.secondaryColor)
        : '#F59E0B';
      const motif = String(body.motif ?? 'golden star and eagle').trim().slice(0, 60);

      if (!clubName) {
        return res.status(400).json({ error: 'يرجى إدخال اسم النادي أولاً.' });
      }

      const ai = getAiClient();
      const prompt = `Create a bold, iconic professional football club crest logo in clean standalone SVG format (<svg viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">).
Club Name: "${clubName}"
Primary Color: ${primaryColor}
Secondary Metallic Accent: ${secondaryColor}
Central Emblem Motif: ${motif}
Requirements:
- Return ONLY raw <svg>...</svg> markup with NO markdown code fences and NO prose.
- Use layered shield silhouettes, crisp metallic linearGradients, a crown/stars at top, bold central geometric emblem (${motif}), a clean football icon accent, and a ribbon banner at the bottom.
- Keep all geometry strictly inside viewBox 0 0 256 256, high-contrast, modern esports & FIFA broadcast crest style.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const svg = sanitizeSvg(rawText);
      if (!svg) {
        return res.status(502).json({
          error: 'تعذر استخراج تصميم الشعار من الاستجابة، حاول مرة أخرى.',
        });
      }

      const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
      return res.json({ dataUrl, svg });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'حدث خطأ أثناء توليد الشعار بالذكاء الاصطناعي.';
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Star Football server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
