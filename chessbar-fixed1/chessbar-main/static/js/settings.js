// Default settings
const DEFAULT_SETTINGS = {
    boardSquareSize: 100,
    darkSquareColor: 'rgba(88, 51, 16, 1)',
    lightSquareColor: 'rgba(187, 123, 62, 1)',
    defaultPieceMargin: 15,
    pieceStyle: 'neo',
    hoverSizeIncrease: 5,
    moveColor: 'rgba(255, 230, 0, 0.39)',
    checkColor: 'rgba(255, 0, 0, 0.39)',
    arrowColor: 'rgba(0, 0, 0, 0.6)',
    arrowHeadBaseWidth: 50,
    // Sound
    soundEnabled: true,
    soundVolume: 0.7,
    soundMove: true,
    soundCapture: true,
    soundCheck: true,
    soundEnd: true,
    soundClock: true,
    soundMusic: true
}

const BOARD_PRESETS = {
    classic: {
        label: 'Classic wood',
        lightSquareColor: 'rgba(187, 123, 62, 1)',
        darkSquareColor: 'rgba(88, 51, 16, 1)'
    },
    green: {
        label: 'Tournament green',
        lightSquareColor: 'rgba(235, 236, 208, 1)',
        darkSquareColor: 'rgba(119, 149, 86, 1)'
    },
    blue: {
        label: 'Ice blue',
        lightSquareColor: 'rgba(222, 227, 230, 1)',
        darkSquareColor: 'rgba(70, 110, 145, 1)'
    },
    gray: {
        label: 'Modern gray',
        lightSquareColor: 'rgba(240, 240, 240, 1)',
        darkSquareColor: 'rgba(90, 90, 90, 1)'
    },
    purple: {
        label: 'Royal purple',
        lightSquareColor: 'rgba(230, 220, 240, 1)',
        darkSquareColor: 'rgba(90, 50, 120, 1)'
    },
    coral: {
        label: 'Coral',
        lightSquareColor: 'rgba(255, 230, 220, 1)',
        darkSquareColor: 'rgba(180, 90, 70, 1)'
    }
}

const PIECE_STYLES = [
    { id: 'neo', label: 'Neo' },
    { id: 'basic', label: 'Basic' },
    { id: 'pixel', label: 'Pixel' },
    { id: 'goofy', label: 'Goofy' }
]

const DEFAULT_DEBUG = {
    logMouseEvents: false,
    showHoverSquare: true,
    showClickSquare: false,
    logMoveEvents: false
}

let settingOpen = false

// Current in-memory settings (will be populated from localStorage if present)
let Settings = Object.assign({}, DEFAULT_SETTINGS)
let Debug = Object.assign({}, DEFAULT_DEBUG)

// Helper: parse stored values and merge with defaults
function loadSettingsFromStorage() {
    try {
        const s = JSON.parse(localStorage.getItem('chessbar_settings') || '{}')
        const d = JSON.parse(localStorage.getItem('chessbar_debug') || '{}')

        Settings = Object.assign({}, DEFAULT_SETTINGS, s)
        Debug = Object.assign({}, DEFAULT_DEBUG, d)
    } catch (e) {
        console.warn('Failed to load settings, using defaults', e)
        Settings = Object.assign({}, DEFAULT_SETTINGS)
        Debug = Object.assign({}, DEFAULT_DEBUG)
    }
}

function saveSettingsToStorage() {
    localStorage.setItem('chessbar_settings', JSON.stringify(Settings))
    localStorage.setItem('chessbar_debug', JSON.stringify(Debug))
}

// Color helpers: convert between rgba string and hex for color input
function rgbaToHex(rgba) {
    // rgba like 'rgba(187, 123, 62, 1)'
    const m = String(rgba || '').match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
    if (!m) return '#000000'
    return '#' + [1, 2, 3].map(i => parseInt(m[i]).toString(16).padStart(2, '0')).join('')
}

function hexToRgba(hex, a = 1) {
    if (!hex) return `rgba(0,0,0,${a})`
    const h = hex.replace('#', '')
    const r = parseInt(h.substring(0, 2), 16)
    const g = parseInt(h.substring(2, 4), 16)
    const b = parseInt(h.substring(4, 6), 16)
    return `rgba(${r}, ${g}, ${b}, ${a})`
}

function parseAlpha(rgba, fallback = 1) {
    const m = String(rgba || '').match(/rgba\([^,]+,[^,]+,[^,]+,\s*([^)]+)\)/)
    if (!m) return fallback
    const a = parseFloat(m[1])
    return isNaN(a) ? fallback : a
}

// Apply volume to all preloaded Audio elements (defined in socket.js)
function applySoundSettings() {
    try {
        if (typeof soundMap === 'undefined' || !soundMap) return
        const vol = Settings.soundEnabled ? Math.max(0, Math.min(1, Number(Settings.soundVolume) || 0)) : 0
        for (const key of Object.keys(soundMap)) {
            const a = soundMap[key]
            if (a && typeof a.volume === 'number') {
                try { a.volume = vol } catch (e) { }
            }
        }
    } catch (e) { }
}

// Whether a given logical sound should play under current settings
function shouldPlaySound(name) {
    if (!Settings.soundEnabled) return false
    if (name === 'move') return !!Settings.soundMove
    if (name === 'break' || name === 'smash') return !!Settings.soundCapture
    if (name === 'check') return !!Settings.soundCheck
    if (name === 'explosion' || name === 'tada') return !!Settings.soundEnd
    if (name === 'alarm' || name === 'warning') return !!Settings.soundClock
    if (name === 'bullet_music') return !!Settings.soundMusic
    return true
}

// UI wiring: populate inputs, handle save/reset
function openSettingsUI() {
    settingOpen = true
    const modal = document.getElementById('settings-modal')
    if (modal) {
        modal.classList.add('active')
        modal.setAttribute('aria-hidden', 'false')
        const closeBtn = document.getElementById('close-settings')
        if (closeBtn) closeBtn.focus()
    }
    updatePiecePreview()
}

function closeSettingsUI() {
    const modal = document.getElementById('settings-modal')
    if (modal) {
        modal.classList.remove('active')
        modal.setAttribute('aria-hidden', 'true')
        const btn = document.getElementById('settings-btn')
        if (btn) btn.focus()
    }
    settingOpen = false
}

function updatePiecePreview() {
    const wrap = document.getElementById('piecePreview')
    if (!wrap) return
    const style = (document.getElementById('pieceStyle') || {}).value || Settings.pieceStyle || 'neo'
    const pieces = ['white_king', 'white_queen', 'white_rook', 'white_bishop', 'white_knight', 'white_pawn',
        'black_king', 'black_queen', 'black_rook', 'black_bishop', 'black_knight', 'black_pawn']
    wrap.innerHTML = ''
    for (const p of pieces) {
        const img = document.createElement('img')
        img.src = `img/${style}/${p}.png`
        img.alt = p
        img.title = p.replace('_', ' ')
        img.className = 'piece-preview-img'
        wrap.appendChild(img)
    }
}

function updateBoardPreview() {
    const light = document.getElementById('boardPreviewLight')
    const dark = document.getElementById('boardPreviewDark')
    const lightEl = document.getElementById('lightSquareColor')
    const darkEl = document.getElementById('darkSquareColor')
    if (light && lightEl) light.style.background = lightEl.value
    if (dark && darkEl) dark.style.background = darkEl.value
}

function applyBoardPreset(name) {
    const preset = BOARD_PRESETS[name]
    if (!preset) return
    const lightEl = document.getElementById('lightSquareColor')
    const darkEl = document.getElementById('darkSquareColor')
    if (lightEl) lightEl.value = rgbaToHex(preset.lightSquareColor)
    if (darkEl) darkEl.value = rgbaToHex(preset.darkSquareColor)
    updateBoardPreview()
}

function populateUI() {
    const el = (id) => document.getElementById(id)
    if (!el('boardSquareSize')) return

    el('boardSquareSize').value = Settings.boardSquareSize

    const lightHex = rgbaToHex(Settings.lightSquareColor)
    el('lightSquareColor').value = lightHex

    const darkHex = rgbaToHex(Settings.darkSquareColor)
    el('darkSquareColor').value = darkHex

    const moveHex = rgbaToHex(Settings.moveColor)
    if (el('moveColor')) el('moveColor').value = moveHex
    const moveAlphaInput = el('moveAlpha')
    if (moveAlphaInput) moveAlphaInput.value = parseAlpha(Settings.moveColor, 0.39)

    if (el('checkColor')) el('checkColor').value = rgbaToHex(Settings.checkColor)
    const checkAlphaInput = el('checkAlpha')
    if (checkAlphaInput) checkAlphaInput.value = parseAlpha(Settings.checkColor, 0.39)

    const arrowHex = rgbaToHex(Settings.arrowColor)
    if (el('arrowColor')) el('arrowColor').value = arrowHex
    const arrowAlphaInput = el('arrowAlpha')
    if (arrowAlphaInput) arrowAlphaInput.value = parseAlpha(Settings.arrowColor, 0.6)

    const arrowBaseEl = el('arrowHeadBaseWidth')
    if (arrowBaseEl) arrowBaseEl.value = Settings.arrowHeadBaseWidth

    if (el('defaultPieceMargin')) el('defaultPieceMargin').value = Settings.defaultPieceMargin
    if (el('pieceStyle')) el('pieceStyle').value = Settings.pieceStyle
    if (el('hoverSizeIncrease')) el('hoverSizeIncrease').value = Settings.hoverSizeIncrease

    // Sounds
    if (el('soundEnabled')) el('soundEnabled').checked = !!Settings.soundEnabled
    if (el('soundVolume')) el('soundVolume').value = Settings.soundVolume
    if (el('soundVolumeLabel')) el('soundVolumeLabel').textContent = Math.round((Settings.soundVolume || 0) * 100) + '%'
    if (el('soundMove')) el('soundMove').checked = !!Settings.soundMove
    if (el('soundCapture')) el('soundCapture').checked = !!Settings.soundCapture
    if (el('soundCheck')) el('soundCheck').checked = !!Settings.soundCheck
    if (el('soundEnd')) el('soundEnd').checked = !!Settings.soundEnd
    if (el('soundClock')) el('soundClock').checked = !!Settings.soundClock
    if (el('soundMusic')) el('soundMusic').checked = !!Settings.soundMusic

    if (el('logMouseEvents')) el('logMouseEvents').checked = !!Debug.logMouseEvents
    if (el('showHoverSquare')) el('showHoverSquare').checked = !!Debug.showHoverSquare
    if (el('showClickSquare')) el('showClickSquare').checked = !!Debug.showClickSquare
    if (el('logMoveEvents')) el('logMoveEvents').checked = !!Debug.logMoveEvents

    updatePiecePreview()
    updateBoardPreview()
}

function readUIToSettings() {
    const el = (id) => document.getElementById(id)

    const boardEl = el('boardSquareSize')
    if (boardEl) Settings.boardSquareSize = parseInt(boardEl.value || Settings.boardSquareSize, 10)

    const lightEl = el('lightSquareColor')
    if (lightEl && lightEl.value) Settings.lightSquareColor = hexToRgba(lightEl.value, 1)

    const darkEl = el('darkSquareColor')
    if (darkEl && darkEl.value) Settings.darkSquareColor = hexToRgba(darkEl.value, 1)

    const moveEl = el('moveColor')
    const moveAlphaEl = el('moveAlpha')
    const moveAlpha = moveAlphaEl ? parseFloat(moveAlphaEl.value || 0.39) : 0.39
    if (moveEl && moveEl.value) Settings.moveColor = hexToRgba(moveEl.value, isNaN(moveAlpha) ? 0.39 : moveAlpha)

    const checkEl = el('checkColor')
    const checkAlphaEl = el('checkAlpha')
    const checkAlpha = checkAlphaEl ? parseFloat(checkAlphaEl.value || 0.39) : 0.39
    if (checkEl && checkEl.value) Settings.checkColor = hexToRgba(checkEl.value, isNaN(checkAlpha) ? 0.39 : checkAlpha)

    const arrowEl = el('arrowColor')
    const arrowAlphaEl = el('arrowAlpha')
    const arrowAlpha = arrowAlphaEl ? parseFloat(arrowAlphaEl.value || 0.6) : 0.6
    if (arrowEl && arrowEl.value) Settings.arrowColor = hexToRgba(arrowEl.value, isNaN(arrowAlpha) ? 0.6 : arrowAlpha)

    const arrowBaseEl = el('arrowHeadBaseWidth')
    if (arrowBaseEl) Settings.arrowHeadBaseWidth = parseInt(arrowBaseEl.value || Settings.arrowHeadBaseWidth, 10)

    const marginEl = el('defaultPieceMargin')
    if (marginEl) Settings.defaultPieceMargin = parseInt(marginEl.value || 0, 10)

    const styleEl = el('pieceStyle')
    if (styleEl) Settings.pieceStyle = styleEl.value

    const hoverEl = el('hoverSizeIncrease')
    if (hoverEl) Settings.hoverSizeIncrease = parseInt(hoverEl.value || 0, 10)

    // Sounds
    if (el('soundEnabled')) Settings.soundEnabled = !!el('soundEnabled').checked
    if (el('soundVolume')) Settings.soundVolume = Math.max(0, Math.min(1, parseFloat(el('soundVolume').value || 0.7)))
    if (el('soundMove')) Settings.soundMove = !!el('soundMove').checked
    if (el('soundCapture')) Settings.soundCapture = !!el('soundCapture').checked
    if (el('soundCheck')) Settings.soundCheck = !!el('soundCheck').checked
    if (el('soundEnd')) Settings.soundEnd = !!el('soundEnd').checked
    if (el('soundClock')) Settings.soundClock = !!el('soundClock').checked
    if (el('soundMusic')) Settings.soundMusic = !!el('soundMusic').checked

    const logMouseEl = el('logMouseEvents')
    if (logMouseEl) Debug.logMouseEvents = !!logMouseEl.checked
    const hoverSquareEl = el('showHoverSquare')
    if (hoverSquareEl) Debug.showHoverSquare = !!hoverSquareEl.checked
    const clickSquareEl = el('showClickSquare')
    if (clickSquareEl) Debug.showClickSquare = !!clickSquareEl.checked
    const logMoveEl = el('logMoveEvents')
    if (logMoveEl) Debug.logMoveEvents = !!logMoveEl.checked
}

function resetToDefaults() {
    localStorage.removeItem('chessbar_settings')
    localStorage.removeItem('chessbar_debug')
    loadSettingsFromStorage()
    populateUI()
    applySoundSettings()
}

function initSettingsUI() {
    loadSettingsFromStorage()
    applySoundSettings()

    const btn = document.getElementById('settings-btn')
    if (btn) btn.addEventListener('click', () => { populateUI(); openSettingsUI() })

    const close = document.getElementById('close-settings')
    if (close) close.addEventListener('click', () => closeSettingsUI())

    const save = document.getElementById('save-settings')
    if (save) save.addEventListener('click', () => {
        readUIToSettings()
        saveSettingsToStorage()
        applySoundSettings()
        location.reload()
    })

    const reset = document.getElementById('reset-settings')
    if (reset) reset.addEventListener('click', () => {
        resetToDefaults()
    })

    const modal = document.getElementById('settings-modal')
    if (modal) modal.addEventListener('click', (e) => {
        if (e.target === modal) closeSettingsUI()
    })

    // Live previews
    const styleEl = document.getElementById('pieceStyle')
    if (styleEl) styleEl.addEventListener('change', updatePiecePreview)

    const lightEl = document.getElementById('lightSquareColor')
    const darkEl = document.getElementById('darkSquareColor')
    if (lightEl) lightEl.addEventListener('input', updateBoardPreview)
    if (darkEl) darkEl.addEventListener('input', updateBoardPreview)

    const presetEl = document.getElementById('boardPreset')
    if (presetEl) presetEl.addEventListener('change', () => {
        if (presetEl.value) applyBoardPreset(presetEl.value)
    })

    const vol = document.getElementById('soundVolume')
    if (vol) vol.addEventListener('input', () => {
        const label = document.getElementById('soundVolumeLabel')
        if (label) label.textContent = Math.round(parseFloat(vol.value || 0) * 100) + '%'
        // live volume preview
        Settings.soundVolume = parseFloat(vol.value || 0.7)
        applySoundSettings()
    })

    const testBtn = document.getElementById('testSound')
    if (testBtn) testBtn.addEventListener('click', () => {
        readUIToSettings()
        applySoundSettings()
        try {
            if (typeof soundMap !== 'undefined' && soundMap.move && shouldPlaySound('move')) {
                soundMap.move.currentTime = 0
                soundMap.move.play()
            }
        } catch (e) { }
    })

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const modalEl = document.getElementById('settings-modal')
            if (modalEl && modalEl.classList.contains('active')) {
                closeSettingsUI()
            }
        }
    })
}

// Load settings immediately so other scripts see them
loadSettingsFromStorage()

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSettingsUI)
} else {
    initSettingsUI()
}
