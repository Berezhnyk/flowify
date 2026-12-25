import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import EditorView from '@/views/EditorView.vue'

const router = createRouter({
  // Electron loads the app from file://, where HTML5 history routing cannot match
  // routes; hash routing works in both development and packaged builds.
  history: window.flowify?.isDesktop
    ? createWebHashHistory()
    : createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'editor',
      component: EditorView,
    },
  ],
})

export default router
