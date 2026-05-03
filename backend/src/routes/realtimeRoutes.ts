import { Router, Request, Response } from 'express';

const router = Router();

/**
 * POST /api/realtime/session
 * 创建 OpenAI Realtime API 的临时会话，返回 ephemeral client_secret
 */
router.post('/session', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      model = 'gpt-4o-realtime-preview-2024-12-17',
      voice = 'alloy',
      instructions = 'You are a helpful assistant. Respond concisely.',
      modalities = ['audio', 'text'],
      turn_detection = { type: 'server_vad' },
      tools = [],
    } = req.body;

    const apiKey = process.env['OPENAI_API_KEY'];
    if (!apiKey) {
      res.status(500).json({ error: 'OPENAI_API_KEY not configured' });
      return;
    }

    const response = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model, voice, instructions, modalities, turn_detection, tools,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      res.status(response.status).json({ error: errorData });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (error: any) {
    console.error('Realtime session creation failed:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/realtime/gemini-config
 * 返回 Gemini Live API 的 WebSocket URL（含 API Key）
 */
router.get('/gemini-config', (_req: Request, res: Response): void => {
  const apiKey = process.env['GOOGLE_API_KEY'];
  if (!apiKey) {
    res.status(500).json({ error: 'GOOGLE_API_KEY not configured. Add GOOGLE_API_KEY to backend/.env' });
    return;
  }
  res.json({
    url: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${apiKey}`,
  });
});

export default router;
