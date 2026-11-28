import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import {
  FunctionResponseScheduling,
  InteractionStatus,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
} from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { formatGeminiError, getGeminiClient, hasGeminiApiKey } from './server/gemini.ts';
import { buildPawanSystemInstruction } from './server/persona.ts';
import {
  addAlarm,
  addCalendarEvent,
  addContact,
  addReminder,
  addTimer,
  appendConversation,
  clearConversations,
  deleteAlarm,
  deleteCalendarEvent,
  deleteContact,
  deleteMemoryById,
  deleteReminder,
  deleteTimer,
  getHomeAssistantToken,
  loadState,
  setHomeAssistantToken,
  toggleAlarm,
  updateMemoryById,
  updateReminder,
  updateSettings,
  updateSmartHome,
  upsertMemory,
} from './server/store.ts';
import {
  executePawanTool,
  getLiveToolDeclarations,
  getStandardToolDeclarations,
} from './server/tools.ts';
import type { LiveServerPacket, PendingAction, SearchCitation, SmartDeviceItem } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);

function sendWs(ws: WebSocket, packet: LiveServerPacket): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(packet));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: hasGeminiApiKey(),
      timestamp: new Date().toISOString(),
    });
  });

  // Full state sync
  app.get('/api/state', (_req, res) => {
    res.json(loadState());
  });

  // Reminders CRUD
  app.post('/api/reminders', (req, res) => {
    const { title, dateTime } = req.body ?? {};
    if (!title || !dateTime) {
      res.status(400).json({ error: 'title and dateTime are required' });
      return;
    }
    const item = addReminder(String(title), String(dateTime));
    res.json({ item, state: loadState() });
  });

  app.patch('/api/reminders/:id', (req, res) => {
    const updated = updateReminder(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }
    res.json({ item: updated, state: loadState() });
  });

  app.delete('/api/reminders/:id', (req, res) => {
    deleteReminder(req.params.id);
    res.json({ state: loadState() });
  });

  // Alarms CRUD
  app.post('/api/alarms', (req, res) => {
    const { time, label } = req.body ?? {};
    if (!time) {
      res.status(400).json({ error: 'time is required' });
      return;
    }
    const item = addAlarm(String(time), String(label || 'Alarm'));
    res.json({ item, state: loadState() });
  });

  app.patch('/api/alarms/:id', (req, res) => {
    const updated = toggleAlarm(req.params.id, req.body?.enabled);
    if (!updated) {
      res.status(404).json({ error: 'Alarm not found' });
      return;
    }
    res.json({ item: updated, state: loadState() });
  });

  app.delete('/api/alarms/:id', (req, res) => {
    deleteAlarm(req.params.id);
    res.json({ state: loadState() });
  });

  // Timers CRUD
  app.post('/api/timers', (req, res) => {
    const { durationSeconds, label } = req.body ?? {};
    if (!durationSeconds || Number(durationSeconds) <= 0) {
      res.status(400).json({ error: 'Valid durationSeconds is required' });
      return;
    }
    const item = addTimer(Number(durationSeconds), String(label || 'Timer'));
    res.json({ item, state: loadState() });
  });

  app.delete('/api/timers/:id', (req, res) => {
    deleteTimer(req.params.id);
    res.json({ state: loadState() });
  });

  // Calendar events CRUD
  app.post('/api/events', (req, res) => {
    const { title, dateTime, notes } = req.body ?? {};
    if (!title || !dateTime) {
      res.status(400).json({ error: 'title and dateTime are required' });
      return;
    }
    const item = addCalendarEvent(String(title), String(dateTime), notes ? String(notes) : undefined);
    res.json({ item, state: loadState() });
  });

  app.delete('/api/events/:id', (req, res) => {
    deleteCalendarEvent(req.params.id);
    res.json({ state: loadState() });
  });

  // Memories CRUD
  app.post('/api/memories', (req, res) => {
    const { category, key, content } = req.body ?? {};
    if (!key || !content) {
      res.status(400).json({ error: 'key and content are required' });
      return;
    }
    const item = upsertMemory(category || 'fact', String(key), String(content));
    res.json({ item, state: loadState() });
  });

  app.patch('/api/memories/:id', (req, res) => {
    const { content, key } = req.body ?? {};
    if (!content) {
      res.status(400).json({ error: 'content is required' });
      return;
    }
    const item = updateMemoryById(req.params.id, String(content), key ? String(key) : undefined);
    if (!item) {
      res.status(404).json({ error: 'Memory not found' });
      return;
    }
    res.json({ item, state: loadState() });
  });

  app.delete('/api/memories/:id', (req, res) => {
    deleteMemoryById(req.params.id);
    res.json({ state: loadState() });
  });

  // Contacts CRUD
  app.post('/api/contacts', (req, res) => {
    const { name, phone, whatsapp, email, relationship } = req.body ?? {};
    if (!name) {
      res.status(400).json({ error: 'name is required' });
      return;
    }
    const item = addContact({ name, phone, whatsapp, email, relationship });
    res.json({ item, state: loadState() });
  });

  app.delete('/api/contacts/:id', (req, res) => {
    deleteContact(req.params.id);
    res.json({ state: loadState() });
  });

  // Settings & Conversations
  app.patch('/api/settings', (req, res) => {
    const settings = updateSettings(req.body ?? {});
    res.json({ settings, state: loadState() });
  });

  app.delete('/api/conversations', (_req, res) => {
    clearConversations();
    res.json({ state: loadState() });
  });

  // Real Home Assistant Integration
  app.post('/api/smart-home/connect', async (req, res) => {
    const { homeAssistantUrl, accessToken } = req.body ?? {};
    const cleanUrl = String(homeAssistantUrl || '').trim().replace(/\/$/, '');
    const token = String(accessToken || getHomeAssistantToken()).trim();

    if (!cleanUrl || !token) {
      res.status(400).json({
        error: 'Both Home Assistant URL and Long-Lived Access Token are required.',
      });
      return;
    }

    try {
      const haRes = await fetch(`${cleanUrl}/api/states`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (!haRes.ok) {
        const text = await haRes.text();
        updateSmartHome({
          connected: false,
          homeAssistantUrl: cleanUrl,
          lastError: `HTTP ${haRes.status}: ${text.slice(0, 120)}`,
          lastCheckedAt: new Date().toISOString(),
        });
        res.status(haRes.status).json({
          error: `Home Assistant authentication or connection failed (HTTP ${haRes.status}).`,
        });
        return;
      }

      const entities = (await haRes.json()) as Array<{
        entity_id: string;
        state: string;
        attributes?: { friendly_name?: string; brightness?: number };
      }>;

      const supportedDevices: SmartDeviceItem[] = entities
        .filter((e) =>
          ['light.', 'fan.', 'switch.', 'climate.'].some((prefix) => e.entity_id.startsWith(prefix))
        )
        .slice(0, 30)
        .map((e) => {
          const domain = e.entity_id.split('.')[0];
          const type: SmartDeviceItem['type'] =
            domain === 'light'
              ? 'light'
              : domain === 'fan'
                ? 'fan'
                : domain === 'climate'
                  ? 'ac'
                  : 'switch';
          return {
            id: e.entity_id,
            entityId: e.entity_id,
            name: e.attributes?.friendly_name || e.entity_id,
            room: 'Home Assistant',
            type,
            state: e.state === 'on' ? 'on' : 'off',
            brightness: e.attributes?.brightness,
          };
        });

      setHomeAssistantToken(token);
      const smartHome = updateSmartHome({
        connected: true,
        homeAssistantUrl: cleanUrl,
        lastError: undefined,
        lastCheckedAt: new Date().toISOString(),
        devices: supportedDevices,
      });

      res.json({ smartHome, state: loadState() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Home Assistant URL.';
      updateSmartHome({
        connected: false,
        homeAssistantUrl: cleanUrl,
        lastError: msg,
        lastCheckedAt: new Date().toISOString(),
      });
      res.status(502).json({ error: `Could not reach Home Assistant: ${msg}` });
    }
  });

  app.post('/api/smart-home/control', async (req, res) => {
    const { deviceName, action } = req.body ?? {};
    const outcome = await executePawanTool('controlSmartDevice', { deviceName, action });
    if (!outcome.result.ok) {
      res.status(400).json({ error: outcome.result.error, state: loadState() });
      return;
    }
    res.json({ result: outcome.result, state: loadState() });
  });

  app.post('/api/smart-home/disconnect', (_req, res) => {
    setHomeAssistantToken('');
    const smartHome = updateSmartHome({
      connected: false,
      homeAssistantUrl: '',
      devices: [],
      lastError: undefined,
    });
    res.json({ smartHome, state: loadState() });
  });

  // Standard Turn Fallback Chat + Tool Execution + Optional TTS
  app.post('/api/chat', async (req, res) => {
    try {
      const { message, history = [], generateAudio = true } = req.body ?? {};
      const userText = String(message || '').trim();
      if (!userText) {
        res.status(400).json({ error: 'message is required' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = buildPawanSystemInstruction();
      const tools = [{ functionDeclarations: getStandardToolDeclarations() }];

      const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
      for (const h of Array.isArray(history) ? history.slice(-8) : []) {
        if (h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string') {
          contents.push({ role: h.role, parts: [{ text: h.text }] });
        }
      }
      contents.push({ role: 'user', parts: [{ text: userText }] });

      let response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools,
        },
      });

      const pendingActions: PendingAction[] = [];
      const citations: SearchCitation[] = [];
      const toolsUsed: string[] = [];

      // Up to 4 sequential tool-call rounds
      for (let round = 0; round < 4; round++) {
        const calls = response.functionCalls;
        if (!calls || calls.length === 0) break;

        const prevContent = response.candidates?.[0]?.content;
        if (prevContent) {
          contents.push(prevContent as unknown as { role: string; parts: Array<Record<string, unknown>> });
        }

        const responseParts: Array<Record<string, unknown>> = [];
        for (const call of calls) {
          const toolName = call.name || 'unknown';
          toolsUsed.push(toolName);
          const outcome = await executePawanTool(
            toolName,
            (call.args as Record<string, unknown>) || {}
          );
          if (outcome.pendingAction) pendingActions.push(outcome.pendingAction);
          if (outcome.citations) citations.push(...outcome.citations);

          responseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: outcome.result,
            },
          });
        }

        contents.push({ role: 'user', parts: responseParts });

        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            tools,
          },
        });
      }

      const replyText = (response.text || '').trim();
      appendConversation('user', userText);
      if (replyText) {
        appendConversation('pawan', replyText, toolsUsed[0]);
      }

      let audioWavBase64: string | undefined;
      if (generateAudio && replyText) {
        try {
          const state = loadState();
          const ttsRes = await ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: replyText,
                    speechMetadata: {
                      style:
                        'Warm, expressive, confident young Indian female assistant speaking naturally in Hindi/English/Marathi',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: state.settings.voiceName || 'Kore' },
                },
              },
            },
          });
          audioWavBase64 =
            ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || undefined;
        } catch {
          // If TTS quota hits, still return text so user can use browser SpeechSynthesis fallback
          audioWavBase64 = undefined;
        }
      }

      res.json({
        reply: replyText,
        audioWavBase64,
        pendingActions,
        citations,
        toolsUsed,
        state: loadState(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Dedicated TTS endpoint
  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voiceName } = req.body ?? {};
      if (!text) {
        res.status(400).json({ error: 'text is required' });
        return;
      }
      const ai = getGeminiClient();
      const state = loadState();
      const ttsRes = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: String(text),
                speechMetadata: {
                  style: 'Natural, warm, expressive Indian female Hindi voice',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceName || state.settings.voiceName || 'Kore' },
            },
          },
        },
      });
      const audioWavBase64 = ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioWavBase64) {
        res.status(502).json({ error: 'No audio returned from TTS model.' });
        return;
      }
      res.json({ audioWavBase64 });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    if (request.url?.startsWith('/live')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs, req) => {
    const urlObj = new URL(req.url || '/live', `http://${req.headers.host || 'localhost'}`);
    const state = loadState();
    const voiceName = urlObj.searchParams.get('voice') || state.settings.voiceName || 'Kore';
    const modeParam = urlObj.searchParams.get('mode') || state.settings.engineMode || 'live-thinking';
    const isThinkingModel = modeParam !== 'live-fast';
    const modelName = isThinkingModel ? 'gemini-3.8-live-extended-thinking' : 'gemini-3.8-live';

    let session: Awaited<ReturnType<ReturnType<typeof getGeminiClient>['live']['connect']>> | null = null;
    let userTranscriptBuffer = '';
    let pawanTranscriptBuffer = '';
    let closed = false;
    let readySent = false;
    const emitReady = () => {
      if (!readySent && !closed) {
        readySent = true;
        sendWs(clientWs, {
          type: 'session_ready',
          model: modelName,
        });
      }
    };

    try {
      const ai = getGeminiClient();
      const systemInstruction = buildPawanSystemInstruction();

      const liveConfig: Record<string, unknown> = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction,
        tools: [
          {
            functionDeclarations: isThinkingModel
              ? getLiveToolDeclarations()
              : getStandardToolDeclarations(),
          },
        ],
      };

      if (isThinkingModel) {
        liveConfig.thinkingConfig = {
          thinkingLevel: ThinkingLevel.LOW,
        };
      }

      session = await ai.live.connect({
        model: modelName,
        config: liveConfig as never,
        callbacks: {
          onopen: () => {
            emitReady();
          },
          onmessage: async (message: LiveServerMessage) => {
            if (closed) return;

            const serverContent = message.serverContent;
            if (serverContent?.interrupted) {
              sendWs(clientWs, { type: 'interrupted' });
            }

            if (serverContent?.inputTranscription?.text) {
              const txt = serverContent.inputTranscription.text;
              userTranscriptBuffer += txt;
              sendWs(clientWs, { type: 'input_transcript', text: txt });
            }

            if (serverContent?.outputTranscription?.text) {
              const txt = serverContent.outputTranscription.text;
              pawanTranscriptBuffer += txt;
              sendWs(clientWs, { type: 'output_transcript', text: txt });
            }

            for (const part of serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendWs(clientWs, {
                  type: 'audio',
                  audio: part.inlineData.data,
                });
              }
            }

            if (serverContent?.interactionStatus) {
              sendWs(clientWs, {
                type: 'interaction_status',
                status:
                  serverContent.interactionStatus === InteractionStatus.IN_PROGRESS
                    ? 'IN_PROGRESS'
                    : 'IDLE',
              });
            }

            if (serverContent?.turnComplete) {
              if (userTranscriptBuffer.trim()) {
                appendConversation('user', userTranscriptBuffer.trim());
                userTranscriptBuffer = '';
              }
              if (pawanTranscriptBuffer.trim()) {
                appendConversation('pawan', pawanTranscriptBuffer.trim());
                pawanTranscriptBuffer = '';
              }
              sendWs(clientWs, { type: 'turn_complete', state: loadState() });
            }

            const calls = message.toolCall?.functionCalls;
            if (calls && calls.length > 0 && session) {
              const responses = [];
              for (const call of calls) {
                const toolName = call.name || 'unknown';
                sendWs(clientWs, {
                  type: 'tool_activity',
                  toolName,
                  toolStatus: 'running',
                });

                const outcome = await executePawanTool(
                  toolName,
                  (call.args as Record<string, unknown>) || {}
                );

                if (outcome.pendingAction) {
                  sendWs(clientWs, { type: 'pending_action', action: outcome.pendingAction });
                }
                if (outcome.citations && outcome.citations.length > 0) {
                  sendWs(clientWs, { type: 'citations', citations: outcome.citations });
                }
                if (outcome.stateChanged) {
                  sendWs(clientWs, { type: 'state_sync', state: loadState() });
                }

                sendWs(clientWs, {
                  type: 'tool_activity',
                  toolName,
                  toolStatus: outcome.result.ok === false ? 'error' : 'done',
                  toolDetail:
                    typeof outcome.result.error === 'string' ? outcome.result.error : undefined,
                });

                responses.push({
                  id: call.id,
                  name: toolName,
                  response: outcome.result,
                  ...(isThinkingModel ? { scheduling: FunctionResponseScheduling.WHEN_IDLE } : {}),
                });
              }

              session.sendToolResponse({ functionResponses: responses });
            }
          },
          onerror: (errEvent) => {
            const formatted = formatGeminiError(errEvent);
            sendWs(clientWs, {
              type: 'error',
              errorCode: formatted.code,
              errorMessage: formatted.message,
            });
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
      emitReady();
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendWs(clientWs, {
        type: 'error',
        errorCode: formatted.code,
        errorMessage: formatted.message,
      });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; audio?: string; text?: string };
        if (msg.type === 'audio' && msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PAWAN AI BOSS server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PAWAN AI BOSS server:', err);
  process.exit(1);
});
