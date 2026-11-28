import { Behavior, FunctionDeclaration, Type } from '@google/genai';
import { getGeminiClient, formatGeminiError } from './gemini.ts';
import {
  addAlarm,
  addCalendarEvent,
  addReminder,
  addTimer,
  deleteMemoryById,
  deleteReminder,
  getHomeAssistantToken,
  loadState,
  makeId,
  updateMemoryById,
  updateReminder,
  updateSmartHome,
  upsertMemory,
} from './store.ts';
import type { PendingAction, SearchCitation } from '../src/types.ts';

export interface ToolExecutionOutcome {
  result: Record<string, unknown>;
  pendingAction?: PendingAction;
  citations?: SearchCitation[];
  stateChanged?: boolean;
}

const RAW_TOOL_DEFINITIONS: Omit<FunctionDeclaration, 'behavior'>[] = [
  {
    name: 'createReminder',
    description: 'Create a persistent reminder for Pawan Boss with a title and date/time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'What to remind Pawan Boss about.' },
        dateTime: {
          type: Type.STRING,
          description: 'When to remind (ISO string or clear human date/time like "Today 6:00 PM" or "2026-11-28 09:00").',
        },
      },
      required: ['title', 'dateTime'],
    },
  },
  {
    name: 'listReminders',
    description: 'List Pawan Boss pending and completed reminders.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'updateReminder',
    description: 'Update an existing reminder dateTime, title, or completion status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: 'The reminder ID to update.' },
        dateTime: { type: Type.STRING, description: 'New date/time.' },
        title: { type: Type.STRING, description: 'New title.' },
        completed: { type: Type.BOOLEAN, description: 'Mark completed or not.' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'deleteReminder',
    description: 'Delete a reminder by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: 'The reminder ID to delete.' },
      },
      required: ['reminderId'],
    },
  },
  {
    name: 'setAlarm',
    description: 'Set an alarm for Pawan Boss at a specific time with a label.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        time: { type: Type.STRING, description: 'Alarm time (e.g. "07:00" or "7:00 AM").' },
        label: { type: Type.STRING, description: 'Short label for the alarm.' },
      },
      required: ['time'],
    },
  },
  {
    name: 'listAlarms',
    description: 'List all configured alarms.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'setTimer',
    description: 'Start a live countdown timer for a given number of seconds.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        durationSeconds: { type: Type.NUMBER, description: 'Duration in seconds.' },
        label: { type: Type.STRING, description: 'Label for the timer.' },
      },
      required: ['durationSeconds'],
    },
  },
  {
    name: 'createCalendarEvent',
    description: 'Create a calendar event or meeting in Pawan Boss schedule.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Meeting or event title.' },
        dateTime: { type: Type.STRING, description: 'Event date and time.' },
        notes: { type: Type.STRING, description: 'Optional notes.' },
      },
      required: ['title', 'dateTime'],
    },
  },
  {
    name: 'checkUpcomingEvents',
    description: 'Check upcoming calendar events and summarize schedule.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'webSearch',
    description:
      'Search the live web using Google Search grounding for real-time news, weather, current events, YouTube info, technical facts, or general knowledge.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'The search query in English or Hindi.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'saveMemory',
    description:
      'Save or update an important preference, project, routine, contact detail, or personal fact for Pawan Boss.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'One of: preference, project, routine, contact, fact.',
        },
        key: { type: Type.STRING, description: 'Short memory title/key.' },
        content: { type: Type.STRING, description: 'The fact or preference to remember.' },
      },
      required: ['category', 'key', 'content'],
    },
  },
  {
    name: 'searchMemory',
    description: 'Search saved personal memories of Pawan Boss.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Keyword to search memories.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'updateMemory',
    description: 'Update an existing saved memory by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        memoryId: { type: Type.STRING, description: 'Memory ID.' },
        content: { type: Type.STRING, description: 'Updated content.' },
      },
      required: ['memoryId', 'content'],
    },
  },
  {
    name: 'deleteMemory',
    description: 'Delete a saved memory by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        memoryId: { type: Type.STRING, description: 'Memory ID to delete.' },
      },
      required: ['memoryId'],
    },
  },
  {
    name: 'prepareWhatsAppMessage',
    description:
      'Prepare a WhatsApp message draft for Pawan Boss to review and confirm before opening WhatsApp.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        contactName: { type: Type.STRING, description: 'Recipient contact name or phone number.' },
        message: { type: Type.STRING, description: 'Message body to prepare.' },
      },
      required: ['contactName', 'message'],
    },
  },
  {
    name: 'composeEmail',
    description:
      'Prepare an email draft for Pawan Boss to review and confirm before opening Gmail/Email client.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient: { type: Type.STRING, description: 'Recipient name or email address.' },
        subject: { type: Type.STRING, description: 'Email subject.' },
        body: { type: Type.STRING, description: 'Email body text.' },
      },
      required: ['recipient', 'subject', 'body'],
    },
  },
  {
    name: 'openDialer',
    description:
      'Prepare a phone call or dialer intent for Pawan Boss to confirm before dialing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        contactName: { type: Type.STRING, description: 'Contact name to look up.' },
        phoneNumber: { type: Type.STRING, description: 'Phone number if explicitly spoken.' },
      },
      required: ['contactName'],
    },
  },
  {
    name: 'openAppOrUrl',
    description:
      'Prepare an action card to open YouTube, Instagram, WhatsApp, Gmail, Google Maps, or a requested website.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: {
          type: Type.STRING,
          description: 'App or service name (youtube, instagram, whatsapp, gmail, maps, url).',
        },
        query: { type: Type.STRING, description: 'Optional search query or destination URL.' },
      },
      required: ['appName'],
    },
  },
  {
    name: 'getSmartHomeStatus',
    description: 'Check Home Assistant smart home connection status and device states.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'controlSmartDevice',
    description:
      'Control a paired Home Assistant smart device (light, fan, switch) only when Home Assistant is connected.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        deviceName: { type: Type.STRING, description: 'Device name or entity ID.' },
        action: { type: Type.STRING, description: 'turn_on, turn_off, or toggle.' },
      },
      required: ['deviceName', 'action'],
    },
  },
];

export function getLiveToolDeclarations(): FunctionDeclaration[] {
  return RAW_TOOL_DEFINITIONS.map((fn) => ({
    ...fn,
    behavior: Behavior.NON_BLOCKING,
  }));
}

export function getStandardToolDeclarations(): FunctionDeclaration[] {
  return RAW_TOOL_DEFINITIONS;
}

function findContact(nameOrTarget: string) {
  const state = loadState();
  const q = nameOrTarget.trim().toLowerCase();
  return state.contacts.find(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      q.includes(c.name.toLowerCase()) ||
      (c.relationship && c.relationship.toLowerCase() === q)
  );
}

export async function executePawanTool(
  name: string,
  args: Record<string, unknown>
): Promise<ToolExecutionOutcome> {
  try {
    switch (name) {
      case 'createReminder': {
        const title = String(args.title || '').trim();
        const dateTime = String(args.dateTime || '').trim();
        if (!title || !dateTime) {
          return { result: { ok: false, error: 'Both title and dateTime are required.' } };
        }
        const reminder = addReminder(title, dateTime);
        return {
          result: { ok: true, reminder },
          stateChanged: true,
        };
      }

      case 'listReminders': {
        const state = loadState();
        return {
          result: {
            ok: true,
            count: state.reminders.length,
            reminders: state.reminders,
          },
        };
      }

      case 'updateReminder': {
        const reminderId = String(args.reminderId || '').trim();
        const updated = updateReminder(reminderId, {
          ...(args.title !== undefined ? { title: String(args.title) } : {}),
          ...(args.dateTime !== undefined ? { dateTime: String(args.dateTime) } : {}),
          ...(args.completed !== undefined ? { completed: Boolean(args.completed) } : {}),
        });
        if (!updated) {
          return { result: { ok: false, error: `Reminder ${reminderId} not found.` } };
        }
        return { result: { ok: true, reminder: updated }, stateChanged: true };
      }

      case 'deleteReminder': {
        const reminderId = String(args.reminderId || '').trim();
        const deleted = deleteReminder(reminderId);
        return {
          result: { ok: deleted, deletedId: reminderId },
          stateChanged: deleted,
        };
      }

      case 'setAlarm': {
        const time = String(args.time || '').trim();
        const label = String(args.label || 'Pawan Boss Alarm').trim();
        if (!time) {
          return { result: { ok: false, error: 'Alarm time is required.' } };
        }
        const alarm = addAlarm(time, label);
        return { result: { ok: true, alarm }, stateChanged: true };
      }

      case 'listAlarms': {
        const state = loadState();
        return { result: { ok: true, alarms: state.alarms } };
      }

      case 'setTimer': {
        const durationSeconds = Number(args.durationSeconds || 0);
        const label = String(args.label || 'Timer').trim();
        if (!durationSeconds || durationSeconds <= 0) {
          return { result: { ok: false, error: 'Valid positive durationSeconds is required.' } };
        }
        const timer = addTimer(durationSeconds, label);
        return { result: { ok: true, timer }, stateChanged: true };
      }

      case 'createCalendarEvent': {
        const title = String(args.title || '').trim();
        const dateTime = String(args.dateTime || '').trim();
        const notes = args.notes ? String(args.notes) : undefined;
        if (!title || !dateTime) {
          return { result: { ok: false, error: 'Event title and dateTime are required.' } };
        }
        const event = addCalendarEvent(title, dateTime, notes);
        return { result: { ok: true, event }, stateChanged: true };
      }

      case 'checkUpcomingEvents': {
        const state = loadState();
        return {
          result: {
            ok: true,
            events: state.events,
            reminders: state.reminders.filter((r) => !r.completed),
          },
        };
      }

      case 'webSearch': {
        const query = String(args.query || '').trim();
        if (!query) {
          return { result: { ok: false, error: 'Search query is required.' } };
        }
        const ai = getGeminiClient();
        const searchResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Provide an accurate, concise, verified summary for this query: ${query}`,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const citations: SearchCitation[] = [];
        for (const chunk of chunks) {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            citations.push({
              title: web.title || web.uri,
              uri: web.uri,
            });
          }
        }

        return {
          result: {
            ok: true,
            query,
            summary: searchResp.text || 'No search summary returned.',
            sourcesCount: citations.length,
            citations: citations.slice(0, 5),
          },
          citations: citations.slice(0, 5),
        };
      }

      case 'saveMemory': {
        const rawCat = String(args.category || 'fact').toLowerCase();
        const validCats = ['preference', 'project', 'routine', 'contact', 'fact'] as const;
        const category = (validCats.includes(rawCat as (typeof validCats)[number])
          ? rawCat
          : 'fact') as (typeof validCats)[number];
        const key = String(args.key || '').trim();
        const content = String(args.content || '').trim();
        if (!key || !content) {
          return { result: { ok: false, error: 'Memory key and content are required.' } };
        }
        const memory = upsertMemory(category, key, content);
        return { result: { ok: true, memory }, stateChanged: true };
      }

      case 'searchMemory': {
        const query = String(args.query || '').toLowerCase().trim();
        const state = loadState();
        const matches = state.memories.filter(
          (m) =>
            m.key.toLowerCase().includes(query) ||
            m.content.toLowerCase().includes(query) ||
            m.category.toLowerCase().includes(query)
        );
        return { result: { ok: true, matches } };
      }

      case 'updateMemory': {
        const memoryId = String(args.memoryId || '').trim();
        const content = String(args.content || '').trim();
        const updated = updateMemoryById(memoryId, content);
        if (!updated) {
          return { result: { ok: false, error: `Memory ${memoryId} not found.` } };
        }
        return { result: { ok: true, memory: updated }, stateChanged: true };
      }

      case 'deleteMemory': {
        const memoryId = String(args.memoryId || '').trim();
        const deleted = deleteMemoryById(memoryId);
        return { result: { ok: deleted, deletedId: memoryId }, stateChanged: deleted };
      }

      case 'prepareWhatsAppMessage': {
        const contactName = String(args.contactName || '').trim();
        const message = String(args.message || '').trim();
        const matched = findContact(contactName);
        const rawPhone = (matched?.whatsapp || matched?.phone || '').replace(/[^\d+]/g, '');
        const cleanDigits = rawPhone.replace(/^\+/, '');
        const encodedText = encodeURIComponent(message);
        const actionUrl = cleanDigits
          ? `https://wa.me/${cleanDigits}?text=${encodedText}`
          : `https://wa.me/?text=${encodedText}`;

        const pendingAction: PendingAction = {
          id: makeId('act'),
          type: 'whatsapp',
          title: `WhatsApp Draft for ${matched?.name || contactName}`,
          summary: message,
          recipient: matched?.name || contactName,
          payload: {
            contactName: matched?.name || contactName,
            phone: rawPhone || 'Select in WhatsApp',
            message,
          },
          actionUrl,
          createdAt: new Date().toISOString(),
        };

        return {
          result: {
            ok: true,
            awaitingConfirmation: true,
            resolvedContact: matched ? matched.name : null,
            note: 'Draft prepared on screen. Ask Pawan Boss to review and tap Open WhatsApp to send.',
          },
          pendingAction,
        };
      }

      case 'composeEmail': {
        const recipient = String(args.recipient || '').trim();
        const subject = String(args.subject || '').trim();
        const body = String(args.body || '').trim();
        const matched = findContact(recipient);
        const targetEmail = matched?.email || (recipient.includes('@') ? recipient : '');
        const actionUrl = `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(
          subject
        )}&body=${encodeURIComponent(body)}`;

        const pendingAction: PendingAction = {
          id: makeId('act'),
          type: 'email',
          title: `Email Draft to ${matched?.name || recipient}`,
          summary: `${subject} — ${body}`,
          recipient: targetEmail || recipient,
          payload: {
            to: targetEmail || recipient,
            subject,
            body,
          },
          actionUrl,
          createdAt: new Date().toISOString(),
        };

        return {
          result: {
            ok: true,
            awaitingConfirmation: true,
            resolvedEmail: targetEmail || null,
            note: 'Email draft displayed for Pawan Boss to review before opening mail app.',
          },
          pendingAction,
        };
      }

      case 'openDialer': {
        const contactName = String(args.contactName || '').trim();
        const explicitPhone = args.phoneNumber ? String(args.phoneNumber).trim() : '';
        const matched = findContact(contactName);
        const targetPhone = explicitPhone || matched?.phone || '';

        const pendingAction: PendingAction = {
          id: makeId('act'),
          type: 'call',
          title: `Call ${matched?.name || contactName}`,
          summary: targetPhone
            ? `Ready to dial ${targetPhone}. Confirm to open phone dialer.`
            : `No saved phone number found for "${contactName}". Add their number in Assistant > Contacts or confirm to dial manually.`,
          recipient: matched?.name || contactName,
          payload: {
            contactName: matched?.name || contactName,
            phoneNumber: targetPhone || 'Not saved',
          },
          actionUrl: targetPhone ? `tel:${targetPhone.replace(/[^\d+]/g, '')}` : 'tel:',
          createdAt: new Date().toISOString(),
        };

        return {
          result: {
            ok: true,
            awaitingConfirmation: true,
            foundNumber: Boolean(targetPhone),
            phoneNumber: targetPhone || null,
          },
          pendingAction,
        };
      }

      case 'openAppOrUrl': {
        const appName = String(args.appName || '').toLowerCase().trim();
        const query = String(args.query || '').trim();

        let actionUrl = 'https://www.google.com';
        let label = appName;

        if (appName.includes('youtube')) {
          label = 'YouTube';
          actionUrl = query
            ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
            : 'https://www.youtube.com';
        } else if (appName.includes('instagram')) {
          label = 'Instagram';
          actionUrl = 'https://www.instagram.com';
        } else if (appName.includes('whatsapp')) {
          label = 'WhatsApp';
          actionUrl = 'https://web.whatsapp.com';
        } else if (appName.includes('gmail') || appName.includes('mail')) {
          label = 'Gmail';
          actionUrl = 'https://mail.google.com';
        } else if (appName.includes('map')) {
          label = 'Google Maps';
          actionUrl = query
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
            : 'https://maps.google.com';
        } else if (query.startsWith('http://') || query.startsWith('https://')) {
          label = query;
          actionUrl = query;
        }

        const pendingAction: PendingAction = {
          id: makeId('act'),
          type: 'open_url',
          title: `Open ${label}`,
          summary: query ? `Target: ${query}` : `Launch ${label} in a secure tab or Android handler.`,
          payload: { appName: label, target: actionUrl },
          actionUrl,
          createdAt: new Date().toISOString(),
        };

        return {
          result: {
            ok: true,
            awaitingConfirmation: true,
            actionUrl,
            note: 'Launch card created for Pawan Boss.',
          },
          pendingAction,
        };
      }

      case 'getSmartHomeStatus': {
        const state = loadState();
        return {
          result: {
            ok: state.smartHome.connected,
            connected: state.smartHome.connected,
            homeAssistantUrl: state.smartHome.homeAssistantUrl || null,
            devices: state.smartHome.devices,
            note: state.smartHome.connected
              ? 'Home Assistant connected.'
              : 'Home Assistant is not connected yet. Configure URL and token in the Smart Home tab.',
          },
        };
      }

      case 'controlSmartDevice': {
        const deviceName = String(args.deviceName || '').trim();
        const action = String(args.action || 'toggle').trim();
        const state = loadState();
        const token = getHomeAssistantToken();

        if (!state.smartHome.connected || !state.smartHome.homeAssistantUrl || !token) {
          return {
            result: {
              ok: false,
              error:
                'Smart Home hub is not connected. Do not claim the device changed; ask Pawan Boss to connect Home Assistant in the Smart Home tab.',
            },
          };
        }

        const match = state.smartHome.devices.find(
          (d) =>
            d.name.toLowerCase().includes(deviceName.toLowerCase()) ||
            d.entityId.toLowerCase() === deviceName.toLowerCase()
        );
        if (!match) {
          return {
            result: {
              ok: false,
              error: `Device "${deviceName}" not found among synced Home Assistant devices.`,
            },
          };
        }

        const domain = match.entityId.split('.')[0] || 'homeassistant';
        const service =
          action === 'turn_on' ? 'turn_on' : action === 'turn_off' ? 'turn_off' : 'toggle';

        const resp = await fetch(
          `${state.smartHome.homeAssistantUrl.replace(/\/$/, '')}/api/services/${domain}/${service}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ entity_id: match.entityId }),
          }
        );

        if (!resp.ok) {
          const text = await resp.text();
          return {
            result: {
              ok: false,
              error: `Home Assistant returned HTTP ${resp.status}: ${text}`,
            },
          };
        }

        const newState: 'on' | 'off' =
          service === 'turn_on' ? 'on' : service === 'turn_off' ? 'off' : match.state === 'on' ? 'off' : 'on';
        const updatedDevices = state.smartHome.devices.map((d) =>
          d.id === match.id ? { ...d, state: newState } : d
        );
        updateSmartHome({ devices: updatedDevices, lastCheckedAt: new Date().toISOString() });

        return {
          result: {
            ok: true,
            device: match.name,
            entityId: match.entityId,
            newState,
          },
          stateChanged: true,
        };
      }

      default:
        return { result: { ok: false, error: `Unknown tool: ${name}` } };
    }
  } catch (err) {
    const formatted = formatGeminiError(err);
    return { result: { ok: false, error: formatted.message, code: formatted.code } };
  }
}
