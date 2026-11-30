export interface BoardCard {
    id: number
    name: string
    hidden?: boolean
}

export interface BoardColumn {
    id: number
    name: string
    cards: readonly BoardCard[]
}

export interface MoveIntent {
    id: number
    from: number
    to: number
    gap: number
}

export function insertionPosition(
    columns: readonly BoardColumn[],
    move: MoveIntent,
) {
    const source = columns.find(({ id }) => id === move.from)
    const destination = columns.find(({ id }) => id === move.to)
    const sourceIndex =
        source?.cards
            .filter(({ hidden }) => !hidden)
            .findIndex(({ id }) => id === move.id) ?? -1
    if (
        !destination ||
        sourceIndex < 0 ||
        !Number.isSafeInteger(move.gap) ||
        move.gap < 0
    )
        return
    const ids = columns.flatMap(({ cards }) => cards.map(({ id }) => id))
    if (new Set(ids).size !== ids.length) return
    const remaining = destination.cards.filter(({ id }) => id !== move.id)
    const visible = remaining.filter(({ hidden }) => !hidden)
    if (
        move.gap > visible.length ||
        (move.from === move.to && sourceIndex === move.gap)
    )
        return
    const anchor = visible[move.gap]
    return anchor ? remaining.indexOf(anchor) + 1 : remaining.length + 1
}
