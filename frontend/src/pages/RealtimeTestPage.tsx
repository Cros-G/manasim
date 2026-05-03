import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Button, Card, Select, Input, Space, Tag, Switch, Row, Col, Typography,
  Alert, Tooltip, Badge, Collapse, message, Radio,
} from 'antd';
import {
  AudioOutlined, AudioMutedOutlined, ApiOutlined, DisconnectOutlined,
  SendOutlined, ClearOutlined, DeleteOutlined, ToolOutlined,
  SoundOutlined, PauseOutlined,
} from '@ant-design/icons';

const { TextArea } = Input;
const { Text } = Typography;

// ─── Audio Utilities ──────────────────────────────────────────

function float32ToInt16(float32: Float32Array): Int16Array {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return int16;
}

function int16ToFloat32(int16: Int16Array): Float32Array {
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

// ─── Types ────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  type: 'text' | 'audio_transcript' | 'function_call' | 'function_result';
  timestamp: Date;
}

interface EventLog {
  id: string;
  direction: 'sent' | 'received';
  type: string;
  data: any;
  timestamp: Date;
}

type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
type Provider = 'openai' | 'gemini';

// ─── Constants ────────────────────────────────────────────────

const OPENAI_MODELS = [
  { value: 'gpt-4o-realtime-preview-2024-12-17', label: 'gpt-4o-realtime-preview' },
  { value: 'gpt-4o-mini-realtime-preview-2024-12-17', label: 'gpt-4o-mini-realtime-preview' },
];

const OPENAI_VOICES = [
  'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse',
].map(v => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

const OPENAI_VAD_MODES = [
  { value: 'server_vad', label: 'Server VAD' },
  { value: 'semantic_vad', label: 'Semantic VAD' },
  { value: 'none', label: 'Off (Manual)' },
];

const GEMINI_MODELS = [
  { value: 'gemini-2.5-flash-native-audio-preview', label: 'gemini-2.5-flash-native-audio' },
  { value: 'gemini-2.0-flash-live-001', label: 'gemini-2.0-flash-live' },
];

const GEMINI_VOICES = [
  'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr',
].map(v => ({ value: v, label: v }));

const DEMO_TOOLS_OPENAI = [
  {
    type: 'function' as const, name: 'get_weather',
    description: 'Get the current weather for a given location.',
    parameters: { type: 'object', properties: { location: { type: 'string', description: 'City name' } }, required: ['location'] },
  },
  {
    type: 'function' as const, name: 'get_current_time',
    description: 'Get the current date and time.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    type: 'function' as const, name: 'calculate',
    description: 'Perform a math calculation.',
    parameters: { type: 'object', properties: { expression: { type: 'string', description: 'Math expression' } }, required: ['expression'] },
  },
];

const DEMO_TOOLS_GEMINI = [{
  functionDeclarations: [
    {
      name: 'get_weather', description: 'Get the current weather for a given location.',
      parameters: { type: 'OBJECT', properties: { location: { type: 'STRING', description: 'City name' } }, required: ['location'] },
    },
    {
      name: 'get_current_time', description: 'Get the current date and time.',
      parameters: { type: 'OBJECT', properties: {}, required: [] },
    },
    {
      name: 'calculate', description: 'Perform a math calculation.',
      parameters: { type: 'OBJECT', properties: { expression: { type: 'STRING', description: 'Math expression' } }, required: ['expression'] },
    },
  ],
}];

// ─── Tool Execution ───────────────────────────────────────────

function executeTool(name: string, args: Record<string, any>): any {
  switch (name) {
    case 'get_weather': {
      const weathers = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy'];
      const temps = [15, 22, 28, 5, 18, 32];
      return { location: args.location, temperature: temps[Math.floor(Math.random() * temps.length)], condition: weathers[Math.floor(Math.random() * weathers.length)], humidity: Math.floor(Math.random() * 60) + 30 + '%' };
    }
    case 'get_current_time':
      return { datetime: new Date().toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    case 'calculate':
      try {
        const expr = (args.expression || '').replace(/[^0-9+\-*/().% ]/g, '');
        // eslint-disable-next-line no-new-func
        const result = Function(`"use strict"; return (${expr})`)();
        return { expression: args.expression, result };
      } catch { return { error: 'Invalid expression' }; }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// ─── Main Component ───────────────────────────────────────────

const RealtimeTestPage: React.FC = () => {
  // ── Connection State ──
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [errorMsg, setErrorMsg] = useState('');

  // ── Provider & Config ──
  const [provider, setProvider] = useState<Provider>('openai');
  const [oaiModel, setOaiModel] = useState(OPENAI_MODELS[0].value);
  const [oaiVoice, setOaiVoice] = useState('alloy');
  const [oaiVad, setOaiVad] = useState('server_vad');
  const [gemModel, setGemModel] = useState(GEMINI_MODELS[0].value);
  const [gemVoice, setGemVoice] = useState('Puck');
  const [gemApiKey, setGemApiKey] = useState('');
  const [gemResponseModality, setGemResponseModality] = useState<string[]>(['AUDIO']);
  const [instructions, setInstructions] = useState('You are a helpful and friendly assistant. Respond concisely.');
  const [enableTools, setEnableTools] = useState(true);
  const [autoFunctionCall, setAutoFunctionCall] = useState(true);

  // ── Runtime ──
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [events, setEvents] = useState<EventLog[]>([]);
  const [inputText, setInputText] = useState('');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isModelSpeaking, setIsModelSpeaking] = useState(false);
  const [eventFilter, setEventFilter] = useState('all');

  // ── Refs ──
  const providerRef = useRef<Provider>(provider);
  // OpenAI
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const oaiStreamRef = useRef<MediaStream | null>(null);
  const oaiAudioRef = useRef<HTMLAudioElement | null>(null);
  // Gemini
  const wsRef = useRef<WebSocket | null>(null);
  const gemCaptureCtxRef = useRef<AudioContext | null>(null);
  const gemPlayCtxRef = useRef<AudioContext | null>(null);
  const gemProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const gemStreamRef = useRef<MediaStream | null>(null);
  const gemNextPlayTimeRef = useRef(0);
  const gemMutedRef = useRef(false);
  // Shared
  const chatEndRef = useRef<HTMLDivElement>(null);
  const eventEndRef = useRef<HTMLDivElement>(null);
  const currentAssistantRef = useRef<{ id: string; text: string; transcript: string }>({ id: '', text: '', transcript: '' });
  const pendingFuncArgsRef = useRef<Record<string, string>>({});

  useEffect(() => { providerRef.current = provider; }, [provider]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { eventEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [events]);

  const msgId = () => `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  // ─── Event Log ──────────────────────────────────────────────

  const addEvent = useCallback((direction: 'sent' | 'received', type: string, data: any) => {
    setEvents(prev => [...prev, {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction, type, data, timestamp: new Date(),
    }]);
  }, []);

  // ─── OpenAI: send via DataChannel ──────────────────────────

  const sendOaiEvent = useCallback((event: any) => {
    if (dcRef.current?.readyState === 'open') {
      dcRef.current.send(JSON.stringify(event));
      addEvent('sent', event.type, event);
    }
  }, [addEvent]);

  // ─── Gemini: send via WebSocket ────────────────────────────

  const sendGemEvent = useCallback((data: any, label?: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
      addEvent('sent', label || Object.keys(data)[0] || 'message', data);
    }
  }, [addEvent]);

  // ─── Handle Function Call (shared) ─────────────────────────

  const handleFunctionCallDone = useCallback((callId: string, name: string, args: string, prov: Provider) => {
    let parsedArgs: Record<string, any> = {};
    try { parsedArgs = JSON.parse(args); } catch { /* ignore */ }

    setMessages(prev => [...prev, {
      id: msgId(), role: 'assistant', type: 'function_call',
      content: `[Tool Call] ${name}(${JSON.stringify(parsedArgs, null, 2)})`,
      timestamp: new Date(),
    }]);

    if (autoFunctionCall) {
      const result = executeTool(name, parsedArgs);
      setMessages(prev => [...prev, {
        id: msgId(), role: 'tool', type: 'function_result',
        content: `[Tool Result] ${name}: ${JSON.stringify(result)}`,
        timestamp: new Date(),
      }]);

      if (prov === 'openai') {
        sendOaiEvent({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: callId, output: JSON.stringify(result) } });
        sendOaiEvent({ type: 'response.create' });
      } else {
        sendGemEvent({
          toolResponse: {
            functionResponses: [{ name, id: callId, response: { result } }],
          },
        }, 'toolResponse');
      }
    }
  }, [autoFunctionCall, sendOaiEvent, sendGemEvent]);

  // ─── OpenAI: handle DataChannel message ────────────────────

  const handleOaiDCMessage = useCallback((ev: MessageEvent) => {
    try {
      const event = JSON.parse(ev.data);
      addEvent('received', event.type, event);

      switch (event.type) {
        case 'response.created':
          currentAssistantRef.current = { id: msgId(), text: '', transcript: '' };
          setIsModelSpeaking(true);
          break;

        case 'response.text.delta':
        case 'response.output_text.delta': {
          currentAssistantRef.current.text += (event.delta || '');
          const cur = { ...currentAssistantRef.current };
          setMessages(prev => {
            const idx = prev.findIndex(m => m.id === cur.id);
            if (idx >= 0) return prev.map(m => m.id === cur.id ? { ...m, content: cur.text } : m);
            return [...prev, { id: cur.id, role: 'assistant', type: 'text', content: cur.text, timestamp: new Date() }];
          });
          break;
        }

        case 'response.audio_transcript.delta':
        case 'response.output_audio_transcript.delta': {
          currentAssistantRef.current.transcript += (event.delta || '');
          const cur = { ...currentAssistantRef.current };
          const display = cur.text || cur.transcript;
          setMessages(prev => {
            const idx = prev.findIndex(m => m.id === cur.id);
            if (idx >= 0) return prev.map(m => m.id === cur.id ? { ...m, content: display, type: cur.text ? 'text' : 'audio_transcript' } : m);
            return [...prev, { id: cur.id, role: 'assistant', type: 'audio_transcript', content: display, timestamp: new Date() }];
          });
          break;
        }

        case 'response.done':
          setIsModelSpeaking(false);
          break;

        case 'response.function_call_arguments.delta': {
          const cid = event.call_id || '';
          pendingFuncArgsRef.current[cid] = (pendingFuncArgsRef.current[cid] || '') + (event.delta || '');
          break;
        }
        case 'response.function_call_arguments.done': {
          const cid = event.call_id || '';
          const name = event.name || '';
          const args = event.arguments || pendingFuncArgsRef.current[cid] || '{}';
          delete pendingFuncArgsRef.current[cid];
          handleFunctionCallDone(cid, name, args, 'openai');
          break;
        }

        case 'input_audio_buffer.speech_started': setIsSpeaking(true); break;
        case 'input_audio_buffer.speech_stopped': setIsSpeaking(false); break;

        case 'conversation.item.input_audio_transcription.completed': {
          const t = (event.transcript || '').trim();
          if (t) setMessages(prev => [...prev, { id: msgId(), role: 'user', type: 'audio_transcript', content: t, timestamp: new Date() }]);
          break;
        }

        case 'error':
          message.error(`OpenAI Error: ${event.error?.message || 'Unknown'}`);
          setErrorMsg(event.error?.message || 'Unknown error');
          break;

        default: break;
      }
    } catch { /* non-JSON */ }
  }, [addEvent, handleFunctionCallDone]);

  // ─── Gemini: handle WebSocket message ──────────────────────

  const handleGemMessage = useCallback((ev: MessageEvent) => {
    try {
      const data = JSON.parse(ev.data);
      const evtType = data.setupComplete ? 'setupComplete'
        : data.serverContent ? 'serverContent'
        : data.toolCall ? 'toolCall'
        : 'unknown';
      addEvent('received', evtType, data);

      // Setup complete
      if (data.setupComplete) {
        setStatus('connected');
        return;
      }

      // Server content
      if (data.serverContent) {
        const sc = data.serverContent;

        // Audio data from model
        if (sc.modelTurn?.parts) {
          setIsModelSpeaking(true);
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data) {
              // Play audio
              const playCtx = gemPlayCtxRef.current;
              if (playCtx) {
                try {
                  const int16 = base64ToInt16(part.inlineData.data);
                  const float32 = int16ToFloat32(int16);
                  const buffer = playCtx.createBuffer(1, float32.length, 24000);
                  buffer.getChannelData(0).set(float32);
                  const source = playCtx.createBufferSource();
                  source.buffer = buffer;
                  source.connect(playCtx.destination);
                  const now = playCtx.currentTime;
                  if (gemNextPlayTimeRef.current < now) gemNextPlayTimeRef.current = now;
                  source.start(gemNextPlayTimeRef.current);
                  gemNextPlayTimeRef.current += buffer.duration;
                } catch (e) { /* audio decode error */ }
              }
            }
            // Text part
            if (part.text) {
              currentAssistantRef.current.text += part.text;
              const cur = { ...currentAssistantRef.current };
              setMessages(prev => {
                const idx = prev.findIndex(m => m.id === cur.id);
                if (idx >= 0) return prev.map(m => m.id === cur.id ? { ...m, content: cur.text } : m);
                return [...prev, { id: cur.id, role: 'assistant', type: 'text', content: cur.text, timestamp: new Date() }];
              });
            }
          }
        }

        // Turn complete
        if (sc.turnComplete) {
          setIsModelSpeaking(false);
          currentAssistantRef.current = { id: msgId(), text: '', transcript: '' };
        }

        // Interrupted
        if (sc.interrupted) {
          setIsModelSpeaking(false);
        }

        // Input transcription (user voice)
        if (sc.inputTranscription?.text) {
          const t = sc.inputTranscription.text.trim();
          if (t) setMessages(prev => [...prev, { id: msgId(), role: 'user', type: 'audio_transcript', content: t, timestamp: new Date() }]);
        }

        // Output transcription (model voice)
        if (sc.outputTranscription?.text) {
          currentAssistantRef.current.transcript += sc.outputTranscription.text;
          const cur = { ...currentAssistantRef.current };
          const display = cur.text || cur.transcript;
          setMessages(prev => {
            const idx = prev.findIndex(m => m.id === cur.id);
            if (idx >= 0) return prev.map(m => m.id === cur.id ? { ...m, content: display } : m);
            return [...prev, { id: cur.id, role: 'assistant', type: 'audio_transcript', content: display, timestamp: new Date() }];
          });
        }
      }

      // Tool call
      if (data.toolCall?.functionCalls) {
        for (const fc of data.toolCall.functionCalls) {
          handleFunctionCallDone(fc.id || '', fc.name, JSON.stringify(fc.args || {}), 'gemini');
        }
      }
    } catch { /* non-JSON */ }
  }, [addEvent, handleFunctionCallDone]);

  // ═══════════════════════════════════════════════════════════
  //  CONNECT
  // ═══════════════════════════════════════════════════════════

  const connect = useCallback(async () => {
    setStatus('connecting');
    setErrorMsg('');

    if (provider === 'openai') {
      await connectOpenAI();
    } else {
      await connectGemini();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, oaiModel, oaiVoice, oaiVad, instructions, enableTools, gemModel, gemVoice, gemApiKey, gemResponseModality, handleOaiDCMessage, handleGemMessage]);

  // ─── OpenAI Connect ────────────────────────────────────────

  async function connectOpenAI() {
    try {
      const tools = enableTools ? DEMO_TOOLS_OPENAI : [];
      const turnDetection = oaiVad === 'none' ? null : { type: oaiVad };

      const sessionRes = await fetch('http://localhost:3001/api/realtime/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: oaiModel, voice: oaiVoice, instructions, modalities: ['audio', 'text'], turn_detection: turnDetection, tools }),
      });
      if (!sessionRes.ok) throw new Error(`Session failed: ${await sessionRes.text()}`);

      const sessionData = await sessionRes.json();
      const ephemeralKey = sessionData.client_secret?.value;
      if (!ephemeralKey) throw new Error('No client_secret returned');

      addEvent('received', 'session.token_acquired', { model: oaiModel });

      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      const audioEl = new Audio();
      audioEl.autoplay = true;
      oaiAudioRef.current = audioEl;
      pc.ontrack = (e) => { audioEl.srcObject = e.streams[0]; };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      oaiStreamRef.current = stream;
      pc.addTrack(stream.getTracks()[0]);

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onopen = () => {
        setStatus('connected');
        addEvent('received', 'datachannel.open', {});
        if (dc.readyState === 'open') {
          dc.send(JSON.stringify({ type: 'session.update', session: { input_audio_transcription: { model: 'whisper-1' } } }));
          addEvent('sent', 'session.update', { input_audio_transcription: true });
        }
      };
      dc.onclose = () => { setStatus('disconnected'); };
      dc.onmessage = handleOaiDCMessage;

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpRes = await fetch(`https://api.openai.com/v1/realtime?model=${oaiModel}`, {
        method: 'POST', body: offer.sdp,
        headers: { 'Authorization': `Bearer ${ephemeralKey}`, 'Content-Type': 'application/sdp' },
      });
      if (!sdpRes.ok) throw new Error(`SDP exchange failed: ${await sdpRes.text()}`);

      await pc.setRemoteDescription({ type: 'answer', sdp: await sdpRes.text() });
      addEvent('sent', 'webrtc.connected', {});
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(err.message);
      message.error(err.message);
      disconnect();
    }
  }

  // ─── Gemini Connect ────────────────────────────────────────

  async function connectGemini() {
    try {
      let wsUrl = '';

      // 1) Try backend config
      if (!gemApiKey) {
        const res = await fetch('http://localhost:3001/api/realtime/gemini-config');
        if (res.ok) {
          const data = await res.json();
          wsUrl = data.url;
        }
      }

      // 2) Use user-provided key
      if (!wsUrl) {
        if (!gemApiKey) throw new Error('No Google API Key. Set GOOGLE_API_KEY in backend/.env or paste it in the UI.');
        wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${gemApiKey}`;
      }

      // Create WebSocket
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        addEvent('received', 'ws.open', {});

        // Send setup config
        const config: any = {
          setup: {
            model: `models/${gemModel}`,
            generationConfig: {
              responseModalities: gemResponseModality,
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: gemVoice },
                },
              },
            },
            systemInstruction: { parts: [{ text: instructions }] },
          },
        };

        if (enableTools) {
          config.setup.tools = DEMO_TOOLS_GEMINI;
        }

        ws.send(JSON.stringify(config));
        addEvent('sent', 'setup', config);
      };

      ws.onmessage = handleGemMessage;

      ws.onerror = () => {
        setStatus('error');
        setErrorMsg('WebSocket connection error');
      };

      ws.onclose = (e) => {
        addEvent('received', 'ws.close', { code: e.code, reason: e.reason });
        setStatus('disconnected');
        cleanupGeminiAudio();
      };

      // Setup audio capture (mic → Gemini)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      gemStreamRef.current = stream;

      const captureCtx = new AudioContext({ sampleRate: 16000 });
      gemCaptureCtxRef.current = captureCtx;
      const source = captureCtx.createMediaStreamSource(stream);
      // ScriptProcessor for simplicity (deprecated but works everywhere)
      const processor = captureCtx.createScriptProcessor(4096, 1, 1);
      gemProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (gemMutedRef.current) return;
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;
        const float32 = e.inputBuffer.getChannelData(0);
        const int16 = float32ToInt16(float32);
        const base64 = arrayBufferToBase64(int16.buffer);
        wsRef.current.send(JSON.stringify({
          realtimeInput: { audio: { data: base64, mimeType: 'audio/pcm;rate=16000' } },
        }));
      };

      source.connect(processor);
      // Connect to destination to keep processor alive (output is silent since input is mic)
      const gainNode = captureCtx.createGain();
      gainNode.gain.value = 0;
      processor.connect(gainNode);
      gainNode.connect(captureCtx.destination);

      // Setup audio playback (Gemini → speaker)
      const playCtx = new AudioContext({ sampleRate: 24000 });
      gemPlayCtxRef.current = playCtx;
      gemNextPlayTimeRef.current = 0;

    } catch (err: any) {
      setStatus('error');
      setErrorMsg(err.message);
      message.error(err.message);
      disconnect();
    }
  }

  // ─── Cleanup helpers ───────────────────────────────────────

  function cleanupGeminiAudio() {
    gemProcessorRef.current?.disconnect();
    gemCaptureCtxRef.current?.close().catch(() => {});
    gemPlayCtxRef.current?.close().catch(() => {});
    gemStreamRef.current?.getTracks().forEach(t => t.stop());
    gemProcessorRef.current = null;
    gemCaptureCtxRef.current = null;
    gemPlayCtxRef.current = null;
    gemStreamRef.current = null;
  }

  // ═══════════════════════════════════════════════════════════
  //  DISCONNECT
  // ═══════════════════════════════════════════════════════════

  const disconnect = useCallback(() => {
    // OpenAI cleanup
    dcRef.current?.close();
    pcRef.current?.close();
    oaiStreamRef.current?.getTracks().forEach(t => t.stop());
    if (oaiAudioRef.current) oaiAudioRef.current.srcObject = null;
    dcRef.current = null;
    pcRef.current = null;
    oaiStreamRef.current = null;

    // Gemini cleanup
    wsRef.current?.close();
    wsRef.current = null;
    cleanupGeminiAudio();

    setStatus('disconnected');
    setIsSpeaking(false);
    setIsModelSpeaking(false);
  }, []);

  // ═══════════════════════════════════════════════════════════
  //  ACTIONS
  // ═══════════════════════════════════════════════════════════

  const sendTextMessage = useCallback(() => {
    const text = inputText.trim();
    if (!text) return;

    setMessages(prev => [...prev, { id: msgId(), role: 'user', type: 'text', content: text, timestamp: new Date() }]);

    if (providerRef.current === 'openai') {
      sendOaiEvent({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
      sendOaiEvent({ type: 'response.create' });
    } else {
      sendGemEvent({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }, 'clientContent');
      currentAssistantRef.current = { id: msgId(), text: '', transcript: '' };
    }
    setInputText('');
  }, [inputText, sendOaiEvent, sendGemEvent]);

  const toggleMic = useCallback(() => {
    if (providerRef.current === 'openai') {
      if (oaiStreamRef.current) {
        const track = oaiStreamRef.current.getTracks()[0];
        track.enabled = !track.enabled;
        setIsMicMuted(!track.enabled);
      }
    } else {
      gemMutedRef.current = !gemMutedRef.current;
      setIsMicMuted(gemMutedRef.current);
    }
  }, []);

  const cancelResponse = useCallback(() => {
    if (providerRef.current === 'openai') {
      sendOaiEvent({ type: 'response.cancel' });
    }
    // Gemini doesn't have explicit cancel; speaking into mic will interrupt
    setIsModelSpeaking(false);
  }, [sendOaiEvent]);

  // ═══════════════════════════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════════════════════════

  const statusColor = { disconnected: 'default', connecting: 'processing', connected: 'success', error: 'error' }[status] as any;
  const statusText = { disconnected: '未连接', connecting: '连接中...', connected: '已连接', error: '错误' }[status];
  const isConnected = status === 'connected';
  const isDisconnected = status === 'disconnected' || status === 'error' || status === 'connecting';

  const filteredEvents = events.filter(e => {
    if (eventFilter === 'all') return true;
    if (eventFilter === 'sent') return e.direction === 'sent';
    if (eventFilter === 'received') return e.direction === 'received';
    if (eventFilter === 'important') return !['response.audio.delta', 'response.output_audio.delta'].includes(e.type);
    return true;
  });

  const toolNames = DEMO_TOOLS_OPENAI.map(t => t.name);

  return (
    <div style={{ height: 'calc(100vh - 140px)', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* ── Config ── */}
      <Collapse defaultActiveKey={['config']} size="small" items={[{
        key: 'config',
        label: (
          <Space>
            <span style={{ fontWeight: 600 }}>Session Configuration</span>
            <Badge status={statusColor} text={statusText} />
            {isSpeaking && <Tag color="green">User Speaking</Tag>}
            {isModelSpeaking && <Tag color="blue">AI Speaking</Tag>}
          </Space>
        ),
        children: (
          <div>
            {/* Provider switch */}
            <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
              <Col span={24}>
                <Radio.Group value={provider} onChange={e => setProvider(e.target.value)}
                  disabled={!isDisconnected} buttonStyle="solid" size="small">
                  <Radio.Button value="openai">OpenAI Realtime (WebRTC)</Radio.Button>
                  <Radio.Button value="gemini">Gemini Live (WebSocket)</Radio.Button>
                </Radio.Group>
              </Col>
            </Row>

            {/* Provider-specific config */}
            {provider === 'openai' ? (
              <Row gutter={[12, 8]}>
                <Col span={7}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Model</Text>
                  <Select value={oaiModel} onChange={setOaiModel} style={{ width: '100%' }}
                    disabled={!isDisconnected} options={OPENAI_MODELS} size="small" />
                </Col>
                <Col span={4}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Voice</Text>
                  <Select value={oaiVoice} onChange={setOaiVoice} style={{ width: '100%' }}
                    disabled={!isDisconnected} options={OPENAI_VOICES} size="small" />
                </Col>
                <Col span={5}>
                  <Text type="secondary" style={{ fontSize: 12 }}>VAD Mode</Text>
                  <Select value={oaiVad} onChange={setOaiVad} style={{ width: '100%' }}
                    disabled={!isDisconnected} options={OPENAI_VAD_MODES} size="small" />
                </Col>
                <Col span={8}>
                  <Space direction="vertical" size={2}>
                    <Space><Switch size="small" checked={enableTools} onChange={setEnableTools} disabled={!isDisconnected} />
                      <Text style={{ fontSize: 12 }}><ToolOutlined /> Function Calling</Text></Space>
                    <Space><Switch size="small" checked={autoFunctionCall} onChange={setAutoFunctionCall} />
                      <Text style={{ fontSize: 12 }}>Auto Execute</Text></Space>
                  </Space>
                </Col>
              </Row>
            ) : (
              <Row gutter={[12, 8]}>
                <Col span={7}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Model</Text>
                  <Select value={gemModel} onChange={setGemModel} style={{ width: '100%' }}
                    disabled={!isDisconnected} options={GEMINI_MODELS} size="small" />
                </Col>
                <Col span={4}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Voice</Text>
                  <Select value={gemVoice} onChange={setGemVoice} style={{ width: '100%' }}
                    disabled={!isDisconnected} options={GEMINI_VOICES} size="small" />
                </Col>
                <Col span={5}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Response Mode</Text>
                  <Select value={gemResponseModality} onChange={setGemResponseModality} mode="multiple"
                    style={{ width: '100%' }} disabled={!isDisconnected} size="small"
                    options={[{ value: 'AUDIO', label: 'Audio' }, { value: 'TEXT', label: 'Text' }]} />
                </Col>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Google API Key (optional if .env configured)</Text>
                  <Input.Password size="small" value={gemApiKey} onChange={e => setGemApiKey(e.target.value)}
                    disabled={!isDisconnected} placeholder="Leave empty to use backend .env" />
                </Col>
              </Row>
            )}

            {/* Shared config */}
            <Row gutter={[12, 8]} style={{ marginTop: 8 }}>
              <Col span={18}>
                <Text type="secondary" style={{ fontSize: 12 }}>System Instructions</Text>
                <TextArea value={instructions} onChange={e => setInstructions(e.target.value)}
                  autoSize={{ minRows: 1, maxRows: 3 }} size="small" disabled={!isDisconnected} />
              </Col>
              <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                {!isConnected ? (
                  <Button type="primary" icon={<ApiOutlined />} onClick={connect}
                    loading={status === 'connecting'} block>Connect</Button>
                ) : (
                  <Button danger icon={<DisconnectOutlined />} onClick={disconnect} block>Disconnect</Button>
                )}
              </Col>
            </Row>

            {enableTools && (
              <div style={{ marginTop: 6 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>Tools: </Text>
                {toolNames.map(n => <Tag key={n} color="blue" style={{ fontSize: 11 }}>{n}</Tag>)}
              </div>
            )}

            {errorMsg && <Alert type="error" message={errorMsg} showIcon closable style={{ marginTop: 8 }} onClose={() => setErrorMsg('')} />}
          </div>
        ),
      }]} />

      {/* ── Main: Chat + Events ── */}
      <Row gutter={12} style={{ flex: 1, minHeight: 0 }}>
        {/* Chat */}
        <Col span={14} style={{ height: '100%' }}>
          <Card size="small" title="Conversation"
            extra={<Button size="small" icon={<DeleteOutlined />} onClick={() => setMessages([])}>Clear</Button>}
            bodyStyle={{ height: 'calc(100% - 42px)', overflowY: 'auto', padding: '8px 12px', background: '#fafafa' }}
            style={{ height: '100%' }}>
            {messages.length === 0 && (
              <div style={{ textAlign: 'center', color: '#999', marginTop: 60 }}>
                <SoundOutlined style={{ fontSize: 40, marginBottom: 12 }} />
                <div>Connect and start talking or type a message</div>
                <div style={{ fontSize: 12, marginTop: 4, color: '#bbb' }}>
                  {provider === 'openai' ? 'OpenAI Realtime via WebRTC' : 'Gemini Live via WebSocket'} | Voice + Text + Function Calling
                </div>
              </div>
            )}
            {messages.map(msg => (
              <div key={msg.id} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start', marginBottom: 8 }}>
                <div style={{
                  maxWidth: '80%', padding: '8px 12px', borderRadius: 12, fontSize: 13,
                  background: msg.role === 'user' ? '#1890ff' : msg.role === 'tool' ? '#f6ffed' : msg.type === 'function_call' ? '#fff7e6' : '#fff',
                  color: msg.role === 'user' ? '#fff' : '#333',
                  border: msg.role === 'user' ? 'none' : '1px solid #e8e8e8',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                }}>
                  <div style={{ marginBottom: 2 }}>
                    <Text style={{ fontSize: 11, color: msg.role === 'user' ? 'rgba(255,255,255,0.7)' : '#999' }}>
                      {msg.role === 'user' ? 'You' : msg.role === 'tool' ? 'Tool' : 'Assistant'}
                      {msg.type === 'audio_transcript' && ' (voice)'}
                      {msg.type === 'function_call' && ' (tool call)'}
                    </Text>
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{msg.content}</div>
                  <div style={{ fontSize: 10, marginTop: 4, textAlign: 'right', color: msg.role === 'user' ? 'rgba(255,255,255,0.5)' : '#ccc' }}>
                    {msg.timestamp.toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </Card>
        </Col>

        {/* Event Log */}
        <Col span={10} style={{ height: '100%' }}>
          <Card size="small"
            title={<span>Event Log <Tag>{events.length}</Tag></span>}
            extra={
              <Space size={4}>
                <Select size="small" value={eventFilter} onChange={setEventFilter} style={{ width: 100 }}
                  options={[{ value: 'all', label: 'All' }, { value: 'sent', label: 'Sent' }, { value: 'received', label: 'Received' }, { value: 'important', label: 'Key' }]} />
                <Button size="small" icon={<ClearOutlined />} onClick={() => setEvents([])} />
              </Space>
            }
            bodyStyle={{ height: 'calc(100% - 42px)', overflowY: 'auto', padding: 4, background: '#1e1e1e', fontFamily: 'Monaco, Menlo, monospace' }}
            style={{ height: '100%' }}>
            {filteredEvents.map(evt => (
              <Tooltip key={evt.id} title={
                <pre style={{ maxHeight: 300, overflow: 'auto', margin: 0, fontSize: 11 }}>
                  {JSON.stringify(evt.data, null, 2).slice(0, 2000)}
                </pre>
              } placement="left" overlayStyle={{ maxWidth: 500 }}>
                <div style={{
                  padding: '2px 6px', fontSize: 11, cursor: 'pointer',
                  color: evt.direction === 'sent' ? '#4ec9b0' : '#9cdcfe',
                  borderBottom: '1px solid #2d2d2d',
                  display: 'flex', justifyContent: 'space-between',
                }}>
                  <span>
                    <span style={{ color: evt.direction === 'sent' ? '#4ec9b0' : '#ce9178' }}>
                      {evt.direction === 'sent' ? '→' : '←'}
                    </span>{' '}
                    <span style={{
                      color: evt.type.includes('error') ? '#f44747' : evt.type.includes('tool') || evt.type.includes('function') ? '#dcdcaa' : evt.direction === 'sent' ? '#4ec9b0' : '#9cdcfe',
                    }}>{evt.type}</span>
                  </span>
                  <span style={{ color: '#666', fontSize: 10 }}>{evt.timestamp.toLocaleTimeString()}</span>
                </div>
              </Tooltip>
            ))}
            <div ref={eventEndRef} />
          </Card>
        </Col>
      </Row>

      {/* ── Bottom Controls ── */}
      <Card size="small" bodyStyle={{ padding: '8px 12px' }}>
        <Row gutter={12} align="middle">
          <Col>
            <Space>
              <Tooltip title={isMicMuted ? 'Unmute' : 'Mute'}>
                <Button shape="circle" size="large"
                  type={isMicMuted ? 'default' : 'primary'} danger={isMicMuted}
                  icon={isMicMuted ? <AudioMutedOutlined /> : <AudioOutlined />}
                  onClick={toggleMic} disabled={!isConnected} />
              </Tooltip>
              {isSpeaking && <Tag color="green" style={{ margin: 0 }}>Listening...</Tag>}
            </Space>
          </Col>
          <Col flex={1}>
            <Input value={inputText} onChange={e => setInputText(e.target.value)}
              onPressEnter={sendTextMessage} disabled={!isConnected}
              placeholder="Type a message and press Enter (or just speak)..."
              suffix={<Button type="text" icon={<SendOutlined />} onClick={sendTextMessage} disabled={!isConnected || !inputText.trim()} />} />
          </Col>
          <Col>
            <Tooltip title="Interrupt AI">
              <Button icon={<PauseOutlined />} onClick={cancelResponse}
                disabled={!isConnected || !isModelSpeaking}>Stop</Button>
            </Tooltip>
          </Col>
        </Row>
      </Card>
    </div>
  );
};

export default RealtimeTestPage;
