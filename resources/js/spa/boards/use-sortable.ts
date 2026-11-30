import Sortable from 'sortablejs'
import { watch, type Ref } from 'vue'
import type { BoardColumn, MoveIntent } from './ordering'

export function useSortable(
    list: Readonly<Ref<HTMLElement | null>>,
    options: {
        group: string
        enabled: () => boolean
        revision: () => readonly BoardColumn[]
        canMove: (from: number, to: number) => boolean
        propose: (move: MoveIntent) => void
    },
) {
    watch(
        list,
        (element, _, onCleanup) => {
            if (!element) return
            let original:
                | { next: ChildNode | null; revision: readonly BoardColumn[] }
                | undefined
            const status = (node: HTMLElement) => Number(node.dataset.statusId)
            const instance = Sortable.create(element, {
                group: options.group,
                disabled: !options.enabled(),
                draggable: '[data-record-id]',
                handle: '.expedflow-drag-handle',
                forceFallback: true,
                fallbackOnBody: true,
                fallbackTolerance: 4,
                emptyInsertThreshold: 12,
                ghostClass: 'expedflow-board-ghost',
                onStart(event) {
                    original = {
                        next: event.item.nextSibling,
                        revision: options.revision(),
                    }
                },
                onMove(event) {
                    return (
                        options.enabled() &&
                        options.canMove(status(event.from), status(event.to))
                    )
                },
                onEnd(event) {
                    const snapshot = original
                    original = undefined
                    if (!snapshot) return
                    const { from, to, item, newDraggableIndex } = event
                    from.insertBefore(
                        item,
                        snapshot.next?.parentNode === from
                            ? snapshot.next
                            : null,
                    )
                    if (
                        newDraggableIndex === undefined ||
                        snapshot.revision !== options.revision() ||
                        !options.enabled() ||
                        !options.canMove(status(from), status(to))
                    )
                        return
                    options.propose({
                        id: Number(item.dataset.recordId),
                        from: status(from),
                        to: status(to),
                        gap: newDraggableIndex,
                    })
                },
            })
            const stop = watch(options.enabled, (enabled) =>
                instance.option('disabled', !enabled),
            )
            onCleanup(() => {
                original = undefined
                stop()
                instance.destroy()
            })
        },
        { flush: 'post', immediate: true },
    )
}
