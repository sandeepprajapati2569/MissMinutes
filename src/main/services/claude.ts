import OpenAI from 'openai'
import { PERSONALITY_PROMPT } from '../../shared/constants'
import type { ConversationMessage } from '../../shared/types'

let client: OpenAI | null = null

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      throw new Error(
        'OPENAI_API_KEY environment variable is not set. Add it to your .env file.'
      )
    }
    client = new OpenAI({ apiKey })
  }
  return client
}

// Tool definitions in OpenAI function calling format (disabled for now)
/* const tools: OpenAI.ChatCompletionTool[] = [
  // === APP CONTROL ===
  {
    type: 'function',
    function: {
      name: 'open_application',
      description: 'Opens a macOS application by name.',
      parameters: {
        type: 'object',
        properties: {
          app_name: {
            type: 'string',
            description: "The application name, e.g. 'Safari', 'Notes', 'Terminal'"
          }
        },
        required: ['app_name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'open_file',
      description: 'Opens a file or folder with its default application.',
      parameters: {
        type: 'object',
        properties: {
          file_path: {
            type: 'string',
            description: 'Absolute path to the file or folder to open'
          }
        },
        required: ['file_path']
      }
    }
  },

  // === MOUSE CONTROL ===
  {
    type: 'function',
    function: {
      name: 'click_at',
      description:
        'Clicks at specific screen coordinates. Use after taking a screenshot to identify where to click. The screenshot shows pixel coordinates - click at the center of the element you want to interact with.',
      parameters: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'X coordinate on screen' },
          y: { type: 'number', description: 'Y coordinate on screen' },
          click_type: {
            type: 'string',
            enum: ['left', 'right', 'double'],
            description: 'Type of click (default: left)'
          }
        },
        required: ['x', 'y']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'click_element',
      description:
        'Clicks a named UI element (button, checkbox, etc.) in the frontmost app using Accessibility API. More reliable than coordinate clicking when you know the element name.',
      parameters: {
        type: 'object',
        properties: {
          element_name: {
            type: 'string',
            description:
              'The name/label of the UI element to click, e.g. "Save", "OK", "Cancel"'
          },
          element_type: {
            type: 'string',
            enum: [
              'button',
              'checkbox',
              'radio button',
              'pop up button',
              'menu button',
              'link',
              'tab',
              'text field'
            ],
            description: 'Type of UI element (default: button)'
          }
        },
        required: ['element_name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'click_menu',
      description: 'Clicks a menu item in the app menu bar. Use for File, Edit, View menu actions.',
      parameters: {
        type: 'object',
        properties: {
          menu_name: {
            type: 'string',
            description: 'The menu name, e.g. "File", "Edit", "View"'
          },
          menu_item: {
            type: 'string',
            description: 'The menu item name, e.g. "Save", "Copy", "Paste"'
          }
        },
        required: ['menu_name', 'menu_item']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'move_mouse',
      description: 'Moves the mouse cursor to specific coordinates without clicking.',
      parameters: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'X coordinate' },
          y: { type: 'number', description: 'Y coordinate' }
        },
        required: ['x', 'y']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'drag',
      description: 'Drags from one position to another (click and hold, move, release).',
      parameters: {
        type: 'object',
        properties: {
          from_x: { type: 'number' },
          from_y: { type: 'number' },
          to_x: { type: 'number' },
          to_y: { type: 'number' }
        },
        required: ['from_x', 'from_y', 'to_x', 'to_y']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'scroll',
      description: 'Scrolls up or down in the current app.',
      parameters: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['up', 'down'] },
          amount: { type: 'number', description: 'Number of scroll steps (default: 3)' }
        },
        required: ['direction']
      }
    }
  },

  // === KEYBOARD CONTROL ===
  {
    type: 'function',
    function: {
      name: 'type_text',
      description:
        'Types text at the current cursor position. Make sure to click on a text field first.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The text to type' }
        },
        required: ['text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'press_keys',
      description:
        'Presses a key or keyboard shortcut. Use "+" for combos like "cmd+c", "cmd+shift+s", "cmd+v".',
      parameters: {
        type: 'object',
        properties: {
          keys: {
            type: 'string',
            description:
              'Key or combo. Examples: "enter", "tab", "escape", "cmd+c", "cmd+shift+s", "cmd+v", "cmd+z"'
          }
        },
        required: ['keys']
      }
    }
  },

  // === SCREEN AWARENESS ===
  {
    type: 'function',
    function: {
      name: 'capture_screen',
      description:
        'Takes a fresh screenshot of the entire screen. Use this BEFORE clicking to see where things are. The screenshot will be included in the next response for you to analyze.',
      parameters: {
        type: 'object',
        properties: {},
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_ui_elements',
      description:
        'Reads all interactive UI elements (buttons, text fields, menus, toolbar items) in the frontmost app window using Accessibility API. Useful to know what you can interact with.',
      parameters: {
        type: 'object',
        properties: {},
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_frontmost_app',
      description: 'Gets the name and window title of the currently active application.',
      parameters: {
        type: 'object',
        properties: {},
        required: []
      }
    }
  },

  // === FILE & SYSTEM ===
  {
    type: 'function',
    function: {
      name: 'find_files',
      description: 'Searches for files using macOS Spotlight.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          file_type: {
            type: 'string',
            enum: ['any', 'document', 'image', 'folder', 'application', 'music', 'video']
          },
          max_results: { type: 'number', description: 'Max results (default 10)' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_system_info',
      description: 'Gets system info: battery, disk, memory, network, active apps, uptime.',
      parameters: {
        type: 'object',
        properties: {
          info_type: {
            type: 'string',
            enum: ['battery', 'disk_space', 'memory', 'network', 'active_apps', 'uptime', 'all']
          }
        },
        required: ['info_type']
      }
    }
  }
] */

export async function chat(
  userMessage: string,
  conversationHistory: ConversationMessage[],
  toolExecutor: (name: string, input: Record<string, unknown>) => Promise<string>,
  imageBase64?: string
): Promise<string> {
  const openai = getClient()

  // Build messages with system prompt
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: 'system', content: PERSONALITY_PROMPT }
  ]

  // Add conversation history (last 10 messages for speed)
  for (const msg of conversationHistory.slice(-10)) {
    messages.push({ role: msg.role, content: msg.content })
  }

  // Add current user message - include screenshot if available
  if (imageBase64) {
    messages.push({
      role: 'user',
      content: [
        {
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${imageBase64}`, detail: 'low' }
        },
        {
          type: 'text',
          text: "[This is a screenshot of the user's current screen. Use it to understand what they're looking at and provide contextual help.]"
        },
        { type: 'text', text: userMessage }
      ]
    })
  } else {
    messages.push({ role: 'user', content: userMessage })
  }

  // Call OpenAI with tools (30s timeout to prevent hanging)
  let response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    max_tokens: 150,
    messages
  }, { timeout: 15000 })

  // Process tool calls in a loop
  let iterations = 0
  const maxIterations = 10

  while (response.choices[0].finish_reason === 'tool_calls' && iterations < maxIterations) {
    iterations++
    const assistantMessage = response.choices[0].message
    messages.push(assistantMessage)

    const toolCalls = assistantMessage.tool_calls || []
    for (const toolCall of toolCalls) {
      const args = JSON.parse(toolCall.function.arguments)
      try {
        const result = await toolExecutor(toolCall.function.name, args)

        if (toolCall.function.name === 'capture_screen' && result.startsWith('SCREENSHOT:')) {
          const screenshotBase64 = result.replace('SCREENSHOT:', '')
          // OpenAI tool results are text-only, so add the image as a follow-up user message
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: 'Screenshot captured successfully. The image is provided in the next message.'
          })
          messages.push({
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${screenshotBase64}`, detail: 'low' }
              },
              {
                type: 'text',
                text: 'Here is the fresh screenshot you just captured. Analyze it to see what is on screen and identify UI elements and their positions.'
              }
            ]
          })
        } else {
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: result
          })
        }
      } catch (error) {
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
        })
      }
    }

    response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      max_tokens: 150,
      messages
    }, { timeout: 15000 })
  }

  // Extract final text response
  return (
    response.choices[0].message.content ||
    "[emotion:concerned] Well, I seem to have lost my words there, sugar!"
  )
}

export function isConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY
}
