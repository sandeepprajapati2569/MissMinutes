import {
  openApplication,
  openFile,
  findFiles,
  getSystemInfo,
  getFrontmostApp,
  clickAt,
  clickElement,
  clickMenuItem,
  moveMouse,
  dragMouse,
  scroll,
  typeText,
  pressKeys,
  getUIElements
} from '../services/desktop'
import { captureScreenJpeg } from '../services/screenshot'

export async function executeTool(
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  switch (name) {
    // === APP CONTROL ===
    case 'open_application':
      return openApplication(input.app_name as string)

    case 'open_file':
      return openFile(input.file_path as string)

    // === MOUSE CONTROL ===
    case 'click_at':
      return clickAt(
        input.x as number,
        input.y as number,
        (input.click_type as string) || 'left'
      )

    case 'click_element':
      return clickElement(
        input.element_name as string,
        (input.element_type as string) || 'button'
      )

    case 'click_menu':
      return clickMenuItem(input.menu_name as string, input.menu_item as string)

    case 'move_mouse':
      return moveMouse(input.x as number, input.y as number)

    case 'drag':
      return dragMouse(
        input.from_x as number,
        input.from_y as number,
        input.to_x as number,
        input.to_y as number
      )

    case 'scroll':
      return scroll(input.direction as string, (input.amount as number) || 3)

    // === KEYBOARD CONTROL ===
    case 'type_text':
      return typeText(input.text as string)

    case 'press_keys':
      return pressKeys(input.keys as string)

    // === SCREEN AWARENESS ===
    case 'capture_screen': {
      const base64 = await captureScreenJpeg()
      // Prefix with SCREENSHOT: so the AI service knows to embed it as an image
      return `SCREENSHOT:${base64}`
    }

    case 'get_ui_elements':
      return getUIElements()

    case 'get_frontmost_app':
      return getFrontmostApp()

    // === FILE & SYSTEM ===
    case 'find_files':
      return findFiles(
        input.query as string,
        input.file_type as string | undefined,
        (input.max_results as number) || 10
      )

    case 'get_system_info':
      return getSystemInfo(input.info_type as string)

    default:
      return `Unknown tool: ${name}`
  }
}
