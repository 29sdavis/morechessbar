/**
 * Simple chess bot for singleplayer mode.
 * Difficulties:
 *   easy   – random legal move
 *   medium – 1-ply material + positional eval with light noise
 *   hard   – 2-ply minimax with alpha-beta
 */

const { Pawn, King, Queen, Bishop, Knight, Rook } = require('./pieces')

const classes = { Pawn, Rook, Knight, Bishop, Queen, King }

const PIECE_VALUE = {
    Pawn: 100,
    Knight: 320,
    Bishop: 330,
    Rook: 500,
    Queen: 900,
    King: 20000
}

// Small center-control bonuses (from white's perspective; flipped for black)
const PAWN_TABLE = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 20, 20, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0]
]

const KNIGHT_TABLE = [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50]
]

function cloneLayout(layout) {
    return layout.map(row => row.map(cell => {
        if (!cell) return 0
        const C = classes[cell.name]
        if (!C) return 0
        const copy = new C(cell.side, cell.moves || 0)
        if (cell.enPassant) copy.enPassant = true
        return copy
    }))
}

function evaluate(layout, side) {
    let score = 0
    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            const p = layout[y][x]
            if (!p) continue
            const base = PIECE_VALUE[p.name] || 0
            let positional = 0
            if (p.name === 'Pawn') {
                positional = p.side === 'white' ? PAWN_TABLE[y][x] : PAWN_TABLE[7 - y][x]
            } else if (p.name === 'Knight') {
                positional = p.side === 'white' ? KNIGHT_TABLE[y][x] : KNIGHT_TABLE[7 - y][x]
            }
            const total = base + positional
            score += p.side === side ? total : -total
        }
    }
    return score
}

function isSquareAttackedOn(layout, x, y, bySide) {
    for (let py = 0; py < 8; py++) {
        for (let px = 0; px < 8; px++) {
            const attacker = layout[py][px]
            if (!attacker || attacker.side !== bySide) continue
            if (attacker.name === 'Pawn') {
                if (attacker.side === 'white') {
                    if (py - 1 === y && Math.abs(px - x) === 1) return true
                } else {
                    if (py + 1 === y && Math.abs(px - x) === 1) return true
                }
                continue
            }
            if (attacker.name === 'King') {
                if (Math.max(Math.abs(px - x), Math.abs(py - y)) === 1) return true
                continue
            }
            try {
                const foo = new classes[attacker.name](attacker.side, attacker.moves || 0)
                if (foo.validMove(layout, px, py, x, y)) return true
            } catch (e) { /* ignore */ }
        }
    }
    return false
}

function findKingOn(layout, side) {
    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            const p = layout[y][x]
            if (p && p.name === 'King' && p.side === side) return { x, y }
        }
    }
    return null
}

function inCheckOn(layout, side) {
    const king = findKingOn(layout, side)
    if (!king) return false
    const opponent = side === 'white' ? 'black' : 'white'
    return isSquareAttackedOn(layout, king.x, king.y, opponent)
}

function wouldBeInCheck(layout, x1, y1, x2, y2) {
    const copy = cloneLayout(layout)
    const moving = copy[y1][x1]
    if (!moving) return false
    const dest = copy[y2][x2]
    // crude en-passant simulation
    if (moving.name === 'Pawn' && !dest && Math.abs(x2 - x1) === 1) {
        copy[y1][x2] = 0
    }
    copy[y2][x2] = moving
    copy[y1][x1] = 0
    return inCheckOn(copy, moving.side)
}

function getLegalMoves(layout, side) {
    const moves = []
    for (let y1 = 0; y1 < 8; y1++) {
        for (let x1 = 0; x1 < 8; x1++) {
            const p = layout[y1][x1]
            if (!p || p.side !== side) continue
            for (let y2 = 0; y2 < 8; y2++) {
                for (let x2 = 0; x2 < 8; x2++) {
                    if (x1 === x2 && y1 === y2) continue
                    const dest = layout[y2][x2]
                    if (dest && dest.side === side) continue
                    try {
                        const foo = new classes[p.name](p.side, p.moves || 0)
                        const vm = foo.validMove(layout, x1, y1, x2, y2)
                        if (!vm) continue
                    } catch (e) {
                        continue
                    }
                    if (wouldBeInCheck(layout, x1, y1, x2, y2)) continue
                    moves.push({
                        x1, y1, x2, y2,
                        name: p.name,
                        side: p.side,
                        moves: p.moves || 0
                    })
                }
            }
        }
    }
    return moves
}

function applyMoveOnCopy(layout, move) {
    const copy = cloneLayout(layout)
    const piece = copy[move.y1][move.x1]
    const dest = copy[move.y2][move.x2]

    // en passant
    if (piece && piece.name === 'Pawn' && !dest && Math.abs(move.x2 - move.x1) === 1) {
        copy[move.y1][move.x2] = 0
    }

    // castling (king moves 2 files)
    if (piece && piece.name === 'King' && Math.abs(move.x2 - move.x1) === 2) {
        if (move.x2 === 6) {
            // kingside
            const rook = copy[move.y1][7]
            copy[move.y1][5] = rook
            copy[move.y1][7] = 0
            if (rook) rook.moves = (rook.moves || 0) + 1
        } else if (move.x2 === 2) {
            // queenside
            const rook = copy[move.y1][0]
            copy[move.y1][3] = rook
            copy[move.y1][0] = 0
            if (rook) rook.moves = (rook.moves || 0) + 1
        }
    }

    copy[move.y2][move.x2] = piece
    copy[move.y1][move.x1] = 0
    if (piece) piece.moves = (piece.moves || 0) + 1

    // auto-promote to queen
    if (piece && piece.name === 'Pawn' && (move.y2 === 0 || move.y2 === 7)) {
        copy[move.y2][move.x2] = new Queen(piece.side, 0)
    }

    return copy
}

function minimax(layout, side, depth, alpha, beta, maximizing) {
    if (depth === 0) return evaluate(layout, side)

    const currentSide = maximizing ? side : (side === 'white' ? 'black' : 'white')
    const moves = getLegalMoves(layout, currentSide)

    if (moves.length === 0) {
        if (inCheckOn(layout, currentSide)) {
            // checkmate
            return maximizing ? -100000 - depth : 100000 + depth
        }
        return 0 // stalemate
    }

    if (maximizing) {
        let best = -Infinity
        for (const m of moves) {
            const next = applyMoveOnCopy(layout, m)
            const val = minimax(next, side, depth - 1, alpha, beta, false)
            if (val > best) best = val
            if (best > alpha) alpha = best
            if (beta <= alpha) break
        }
        return best
    } else {
        let best = Infinity
        for (const m of moves) {
            const next = applyMoveOnCopy(layout, m)
            const val = minimax(next, side, depth - 1, alpha, beta, true)
            if (val < best) best = val
            if (best < beta) beta = best
            if (beta <= alpha) break
        }
        return best
    }
}

function pickRandom(moves) {
    if (!moves.length) return null
    return moves[Math.floor(Math.random() * moves.length)]
}

function pickBest(layout, side, depth, noise = 0) {
    const moves = getLegalMoves(layout, side)
    if (!moves.length) return null

    // shuffle so equal scores don't always pick the same move
    for (let i = moves.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [moves[i], moves[j]] = [moves[j], moves[i]]
    }

    let bestMove = moves[0]
    let bestScore = -Infinity

    for (const m of moves) {
        const next = applyMoveOnCopy(layout, m)
        let score
        if (depth <= 1) {
            score = evaluate(next, side)
        } else {
            score = minimax(next, side, depth - 1, -Infinity, Infinity, false)
        }
        if (noise > 0) score += (Math.random() - 0.5) * noise
        if (score > bestScore) {
            bestScore = score
            bestMove = m
        }
    }
    return bestMove
}

/**
 * Choose a move for the bot.
 * @param {object} board - Board instance with .layout and .turn
 * @param {string} side - 'white' | 'black'
 * @param {string} difficulty - 'easy' | 'medium' | 'hard'
 * @returns {{x1,y1,x2,y2,name,side}|null}
 */
function chooseMove(board, side, difficulty = 'medium') {
    if (!board || !board.layout) return null
    const layout = board.layout
    const moves = getLegalMoves(layout, side)
    if (!moves.length) return null

    switch (String(difficulty).toLowerCase()) {
        case 'easy':
            return pickRandom(moves)
        case 'hard':
            return pickBest(layout, side, 2, 10)
        case 'medium':
        default:
            return pickBest(layout, side, 1, 40)
    }
}

module.exports = { chooseMove, getLegalMoves, evaluate }
