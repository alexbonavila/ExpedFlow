import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCaseAccess } from '../cases/scope'
import { useSession } from '../session'

export function useTaskScope(
    id: Readonly<Ref<number | undefined>>,
    grants: readonly string[],
) {
    const session = useSession()
    const { locale } = useI18n()
    const access = useCaseAccess(() => grants.every(session.can))
    const scope = computed(() =>
        id.value && access.scope.value
            ? JSON.stringify([access.scope.value, id.value, locale.value])
            : undefined,
    )
    return { ...access, scope, can: session.can }
}
