import { inject, watch, type InjectionKey } from 'vue'
import type { Session } from '../session'
import type { CaseQuery } from './contracts'
import { sessionScope } from './scope'

export function createCasesWorkspace(session: Session) {
    let notice: { kind: 'active' | 'trash'; message: string } | undefined
    let filters: Partial<Record<'active' | 'trash', CaseQuery>> = {}
    watch(
        () => sessionScope(session.state.value),
        () => {
            filters = {}
            notice = undefined
        },
        { flush: 'sync' },
    )
    return {
        announce: (kind: 'active' | 'trash', message: string) => {
            notice = { kind, message }
        },
        takeNotice: (kind: 'active' | 'trash') => {
            if (notice?.kind !== kind) return undefined
            const message = notice.message
            notice = undefined
            return message
        },
        readFilters: (kind: 'active' | 'trash') => filters[kind] ?? {},
        saveFilters: (kind: 'active' | 'trash', query: CaseQuery) => {
            filters[kind] = { ...query }
        },
    }
}

export const casesWorkspaceKey: InjectionKey<
    ReturnType<typeof createCasesWorkspace>
> = Symbol('Case workspace')

export function useCasesWorkspace() {
    const workspace = inject(casesWorkspaceKey)
    if (!workspace) throw new Error('Case workspace was not provided')
    return workspace
}
