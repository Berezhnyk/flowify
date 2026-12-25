<script setup lang="ts">
import { useLayoutStore } from '@/stores/layout'
import ChatPanel from '@/components/chat/ChatPanel.vue'

const layoutStore = useLayoutStore()

function expandPanel() {
  layoutStore.setCollapsed('bottomPanel', false)
}
</script>

<template>
  <div :class="['panel', 'bottom-panel', { collapsed: layoutStore.isBottomPanelCollapsed }]">
    <div
      v-if="layoutStore.isBottomPanelCollapsed"
      class="collapsed-bar"
      role="button"
      tabindex="0"
      title="Expand AI assistant"
      aria-label="Expand AI assistant panel"
      @click="expandPanel"
      @keydown.enter.prevent="expandPanel"
      @keydown.space.prevent="expandPanel"
    >
      <svg
        class="collapsed-icon"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="1.75" />
        <line x1="1.75" y1="9.25" x2="14.25" y2="9.25" />
      </svg>
      <span class="collapsed-label">AI Assistant</span>
      <span class="collapsed-chevron" aria-hidden="true">▴</span>
    </div>
    <div v-else class="panel-content">
      <ChatPanel />
    </div>
  </div>
</template>

<style scoped>
.bottom-panel {
  height: 100%;
}

.collapsed-bar {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  height: 100%;
  width: 100%;
  padding: 0 var(--spacing-md);
  background-color: var(--color-surface);
  cursor: pointer;
  user-select: none;
  transition: background-color var(--transition-fast);
}

.collapsed-bar:hover,
.collapsed-bar:focus-visible {
  background-color: var(--color-surface-elevated);
  outline: none;
}

.collapsed-icon {
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.collapsed-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.collapsed-chevron {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.collapsed-bar:hover .collapsed-icon,
.collapsed-bar:hover .collapsed-label,
.collapsed-bar:hover .collapsed-chevron {
  color: var(--color-primary);
}
</style>
