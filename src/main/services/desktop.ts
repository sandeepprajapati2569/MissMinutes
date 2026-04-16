import { exec } from 'child_process'
import { promisify } from 'util'

const execAsync = promisify(exec)

// ===== APPLICATION CONTROL =====

export async function openApplication(appName: string): Promise<string> {
  try {
    // Step 1: Try to open and activate the app
    await execAsync(`open -a "${appName}"`)

    // Step 2: Give it a moment to launch, then force it to the front
    await new Promise((r) => setTimeout(r, 500))
    try {
      await execAsync(
        `osascript -e 'tell application "${appName}" to activate'`
      )
    } catch {
      // Some apps (Chrome PWAs) need the full path approach
    }

    // Step 3: Verify it actually opened by checking running apps
    try {
      const { stdout: running } = await execAsync(
        `osascript -e 'tell application "System Events" to get name of every process whose background only is false'`
      )
      if (running.toLowerCase().includes(appName.toLowerCase())) {
        return `Opened and activated ${appName}.`
      }
    } catch {
      // Verification failed, but the open command succeeded
    }

    return `Opened ${appName}.`
  } catch {
    // Fallback: search for the app using Spotlight and open by full path
    try {
      const { stdout } = await execAsync(
        `mdfind "kMDItemKind == 'Application'" -name "${appName}" | head -1`
      )
      const appPath = stdout.trim()
      if (appPath) {
        await execAsync(`open "${appPath}"`)
        await new Promise((r) => setTimeout(r, 500))
        // Try to activate by the app's actual bundle name
        try {
          const { stdout: bundleName } = await execAsync(
            `defaults read "${appPath}/Contents/Info" CFBundleName 2>/dev/null || basename "${appPath}" .app`
          )
          await execAsync(
            `osascript -e 'tell application "${bundleName.trim()}" to activate'`
          )
        } catch {
          // Best effort activation
        }
        return `Opened ${appName} from ${appPath}.`
      }
    } catch {
      // Fall through
    }
    return `Could not find application "${appName}". Please check the name and try again.`
  }
}

// ===== MOUSE CONTROL (via cliclick) =====

export async function clickAt(x: number, y: number, clickType: string = 'left'): Promise<string> {
  try {
    const clickCmd = clickType === 'right' ? 'rc' : clickType === 'double' ? 'dc' : 'c'
    await execAsync(`cliclick ${clickCmd}:${Math.round(x)},${Math.round(y)}`)
    return `Clicked (${clickType}) at position (${Math.round(x)}, ${Math.round(y)}).`
  } catch (error) {
    return `Click failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function moveMouse(x: number, y: number): Promise<string> {
  try {
    await execAsync(`cliclick m:${Math.round(x)},${Math.round(y)}`)
    return `Moved mouse to (${Math.round(x)}, ${Math.round(y)}).`
  } catch (error) {
    return `Mouse move failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function dragMouse(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): Promise<string> {
  try {
    await execAsync(
      `cliclick dd:${Math.round(fromX)},${Math.round(fromY)} dm:${Math.round(toX)},${Math.round(toY)} du:${Math.round(toX)},${Math.round(toY)}`
    )
    return `Dragged from (${Math.round(fromX)}, ${Math.round(fromY)}) to (${Math.round(toX)}, ${Math.round(toY)}).`
  } catch (error) {
    return `Drag failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function scroll(direction: string, amount: number = 3): Promise<string> {
  try {
    // cliclick doesn't support scroll, use AppleScript
    const scrollDir = direction === 'up' ? amount : -amount
    await execAsync(
      `osascript -e 'tell application "System Events" to scroll area 1 of (first process whose frontmost is true) by ${scrollDir}'  2>/dev/null || true`
    )
    // Fallback: use cliclick key simulation for scroll
    const key = direction === 'up' ? 'arrow-up' : 'arrow-down'
    for (let i = 0; i < amount; i++) {
      await execAsync(`cliclick kp:${key}`)
    }
    return `Scrolled ${direction} by ${amount} steps.`
  } catch (error) {
    return `Scroll failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

// ===== KEYBOARD CONTROL =====

export async function typeText(text: string): Promise<string> {
  try {
    // Use cliclick to type text character by character
    // Escape special characters for shell
    const sanitized = text.replace(/"/g, '\\"')
    await execAsync(`cliclick t:"${sanitized}"`)
    return `Typed: "${text}"`
  } catch (error) {
    return `Type failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function pressKeys(keys: string): Promise<string> {
  try {
    // Map common key names to cliclick key codes
    const keyMap: Record<string, string> = {
      'enter': 'return',
      'return': 'return',
      'tab': 'tab',
      'escape': 'esc',
      'esc': 'esc',
      'space': 'space',
      'delete': 'delete',
      'backspace': 'delete',
      'up': 'arrow-up',
      'down': 'arrow-down',
      'left': 'arrow-left',
      'right': 'arrow-right',
      'home': 'home',
      'end': 'end',
      'pageup': 'page-up',
      'pagedown': 'page-down',
      'f1': 'f1', 'f2': 'f2', 'f3': 'f3', 'f4': 'f4',
      'f5': 'f5', 'f6': 'f6', 'f7': 'f7', 'f8': 'f8',
      'f9': 'f9', 'f10': 'f10', 'f11': 'f11', 'f12': 'f12'
    }

    // Handle modifier+key combos like "cmd+c", "cmd+shift+s"
    if (keys.includes('+')) {
      return await pressKeyCombo(keys)
    }

    const mappedKey = keyMap[keys.toLowerCase()] || keys
    await execAsync(`cliclick kp:${mappedKey}`)
    return `Pressed key: ${keys}`
  } catch (error) {
    return `Key press failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

async function pressKeyCombo(combo: string): Promise<string> {
  try {
    // Use AppleScript for modifier key combos - much more reliable
    const parts = combo.toLowerCase().split('+').map((p) => p.trim())
    const modifiers: string[] = []
    let key = ''

    for (const part of parts) {
      if (['cmd', 'command'].includes(part)) modifiers.push('command down')
      else if (['shift'].includes(part)) modifiers.push('shift down')
      else if (['alt', 'option', 'opt'].includes(part)) modifiers.push('option down')
      else if (['ctrl', 'control'].includes(part)) modifiers.push('control down')
      else key = part
    }

    // Map common key names to AppleScript key codes
    const keyCodeMap: Record<string, number> = {
      'a': 0, 'b': 11, 'c': 8, 'd': 2, 'e': 14, 'f': 3, 'g': 5,
      'h': 4, 'i': 34, 'j': 38, 'k': 40, 'l': 37, 'm': 46, 'n': 45,
      'o': 31, 'p': 35, 'q': 12, 'r': 15, 's': 1, 't': 17, 'u': 32,
      'v': 9, 'w': 13, 'x': 7, 'y': 16, 'z': 6,
      'space': 49, 'return': 36, 'enter': 36, 'tab': 48,
      'escape': 53, 'esc': 53, 'delete': 51, 'backspace': 51,
      'up': 126, 'down': 125, 'left': 123, 'right': 124,
      'f1': 122, 'f2': 120, 'f3': 99, 'f4': 118,
      'f5': 96, 'f6': 97, 'f7': 98, 'f8': 100,
      'f9': 101, 'f10': 109, 'f11': 103, 'f12': 111,
      '0': 29, '1': 18, '2': 19, '3': 20, '4': 21,
      '5': 23, '6': 22, '7': 26, '8': 28, '9': 25,
      ',': 43, '.': 47, '/': 44, '[': 33, ']': 30,
      '-': 27, '=': 24, '`': 50
    }

    const keyCode = keyCodeMap[key]
    if (keyCode === undefined) {
      return `Unknown key: "${key}" in combo "${combo}"`
    }

    const modifierStr = modifiers.length > 0 ? `using {${modifiers.join(', ')}}` : ''
    await execAsync(
      `osascript -e 'tell application "System Events" to key code ${keyCode} ${modifierStr}'`
    )
    return `Pressed: ${combo}`
  } catch (error) {
    return `Key combo failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

// ===== UI ELEMENT INTERACTION (via AppleScript Accessibility) =====

export async function clickElement(
  elementDescription: string,
  elementType: string = 'button'
): Promise<string> {
  try {
    // Try to click a UI element by name in the frontmost app
    const script = `
tell application "System Events"
  set frontApp to first process whose frontmost is true
  tell frontApp
    try
      click ${elementType} "${elementDescription}" of window 1
      return "Clicked ${elementType} \\"${elementDescription}\\" successfully."
    on error
      try
        click ${elementType} "${elementDescription}" of toolbar 1 of window 1
        return "Clicked ${elementType} \\"${elementDescription}\\" in toolbar."
      on error
        try
          click ${elementType} "${elementDescription}" of menu bar 1
          return "Clicked ${elementType} \\"${elementDescription}\\" in menu bar."
        on error errMsg
          return "Could not find ${elementType} \\"${elementDescription}\\": " & errMsg
        end try
      end try
    end try
  end tell
end tell`
    const { stdout } = await execAsync(`osascript -e '${script.replace(/'/g, "'\\''")}'`)
    return stdout.trim()
  } catch (error) {
    return `Failed to click element: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function clickMenuItem(menuName: string, menuItem: string): Promise<string> {
  try {
    const script = `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    click menu item "${menuItem}" of menu "${menuName}" of menu bar 1
  end tell
end tell`
    await execAsync(`osascript -e '${script.replace(/'/g, "'\\''")}'`)
    return `Clicked menu: ${menuName} > ${menuItem}`
  } catch (error) {
    return `Menu click failed: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function getUIElements(): Promise<string> {
  try {
    const script = `
tell application "System Events"
  set frontApp to first process whose frontmost is true
  set appName to name of frontApp
  tell frontApp
    set winName to ""
    try
      set winName to title of window 1
    end try

    set elementList to {}
    try
      set allButtons to name of every button of window 1
      set end of elementList to "Buttons: " & (allButtons as text)
    end try
    try
      set allTextFields to description of every text field of window 1
      set end of elementList to "Text fields: " & (allTextFields as text)
    end try
    try
      set allMenus to name of every menu bar item of menu bar 1
      set end of elementList to "Menu bar: " & (allMenus as text)
    end try
    try
      set toolbarItems to description of every button of toolbar 1 of window 1
      set end of elementList to "Toolbar: " & (toolbarItems as text)
    end try
    try
      set allGroups to description of every group of window 1
      set end of elementList to "Groups: " & (allGroups as text)
    end try

    return "App: " & appName & "
Window: " & winName & "
" & (elementList as text)
  end tell
end tell`
    const { stdout } = await execAsync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
      timeout: 5000
    })
    return stdout.trim()
  } catch (error) {
    return `Could not read UI elements: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

// ===== FILE SEARCH =====

export async function findFiles(
  query: string,
  fileType?: string,
  maxResults = 10
): Promise<string> {
  try {
    let cmd = `mdfind -name "${query}"`

    if (fileType && fileType !== 'any') {
      const typeMap: Record<string, string> = {
        document:
          'kMDItemContentTypeTree == "public.text" || kMDItemContentTypeTree == "public.composite-content"',
        image: 'kMDItemContentTypeTree == "public.image"',
        folder: 'kMDItemContentType == "public.folder"',
        application: 'kMDItemKind == "Application"',
        music: 'kMDItemContentTypeTree == "public.audio"',
        video: 'kMDItemContentTypeTree == "public.movie"'
      }
      if (typeMap[fileType]) {
        cmd = `mdfind '${typeMap[fileType]}' -name "${query}"`
      }
    }

    const { stdout } = await execAsync(`${cmd} | head -${maxResults}`)
    const files = stdout
      .trim()
      .split('\n')
      .filter(Boolean)

    if (files.length === 0) {
      return `No files found matching "${query}".`
    }

    return `Found ${files.length} file(s):\n${files.map((f) => `  - ${f}`).join('\n')}`
  } catch (error) {
    return `Error searching for files: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function openFile(filePath: string): Promise<string> {
  try {
    await execAsync(`open "${filePath}"`)
    return `Opened: ${filePath}`
  } catch (error) {
    return `Failed to open file: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

// ===== SYSTEM INFO =====

export async function getSystemInfo(infoType: string): Promise<string> {
  const results: string[] = []

  try {
    if (infoType === 'battery' || infoType === 'all') {
      const { stdout } = await execAsync('pmset -g batt')
      results.push(`Battery:\n${stdout.trim()}`)
    }

    if (infoType === 'disk_space' || infoType === 'all') {
      const { stdout } = await execAsync(
        "df -h / | tail -1 | awk '{print \"Total: \"$2\", Used: \"$3\", Available: \"$4\", Usage: \"$5}'"
      )
      results.push(`Disk Space:\n${stdout.trim()}`)
    }

    if (infoType === 'memory' || infoType === 'all') {
      const { stdout: memTotal } = await execAsync(
        "sysctl -n hw.memsize | awk '{print $1/1073741824\" GB\"}'"
      )
      results.push(`Memory: Total ${memTotal.trim()}`)
    }

    if (infoType === 'network' || infoType === 'all') {
      try {
        const { stdout: wifi } = await execAsync(
          "networksetup -getairportnetwork en0 2>/dev/null || echo 'Not connected to Wi-Fi'"
        )
        results.push(`Network:\n${wifi.trim()}`)
      } catch {
        results.push('Network: Unable to determine network status')
      }
    }

    if (infoType === 'active_apps' || infoType === 'all') {
      const { stdout } = await execAsync(
        'osascript -e \'tell application "System Events" to get name of every process whose background only is false\' 2>/dev/null'
      )
      results.push(`Active Applications:\n${stdout.trim()}`)
    }

    if (infoType === 'uptime' || infoType === 'all') {
      const { stdout } = await execAsync('uptime')
      results.push(`Uptime:\n${stdout.trim()}`)
    }

    return results.join('\n\n') || 'No system information available for that category.'
  } catch (error) {
    return `Error getting system info: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

export async function getFrontmostApp(): Promise<string> {
  try {
    const { stdout: appName } = await execAsync(
      'osascript -e \'tell application "System Events" to get name of first process whose frontmost is true\''
    )
    const { stdout: windowTitle } = await execAsync(
      'osascript -e \'tell application "System Events" to get title of first window of (first process whose frontmost is true)\' 2>/dev/null || echo \'No window title\''
    )
    return `Frontmost app: ${appName.trim()}\nWindow title: ${windowTitle.trim()}`
  } catch (error) {
    return `Error getting frontmost app: ${error instanceof Error ? error.message : 'Unknown error'}`
  }
}

// ===== MOUSE POSITION =====

export async function getMousePosition(): Promise<{ x: number; y: number }> {
  try {
    const { stdout } = await execAsync('cliclick p:')
    const match = stdout.trim().match(/(\d+),(\d+)/)
    if (match) {
      return { x: parseInt(match[1]), y: parseInt(match[2]) }
    }
    return { x: 0, y: 0 }
  } catch {
    return { x: 0, y: 0 }
  }
}

// ===== SCREEN RESOLUTION =====

export async function getScreenSize(): Promise<{ width: number; height: number }> {
  try {
    const { stdout } = await execAsync(
      "osascript -e 'tell application \"Finder\" to get bounds of window of desktop' 2>/dev/null || echo '0, 0, 1920, 1080'"
    )
    const parts = stdout.trim().split(',').map((n) => parseInt(n.trim()))
    return { width: parts[2] || 1920, height: parts[3] || 1080 }
  } catch {
    return { width: 1920, height: 1080 }
  }
}
