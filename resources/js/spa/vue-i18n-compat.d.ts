import type { ComponentInternalInstance } from 'vue/dist/vue.mjs'

export * from 'vue/dist/vue.mjs'

// The pinned Vue I18n missing-message callback receives Vue's getCurrentInstance().
export type GenericComponentInstance = ComponentInternalInstance
