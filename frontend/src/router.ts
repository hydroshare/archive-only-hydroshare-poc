import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import ResourceView from './views/ResourceView.vue'
import SearchView from './views/SearchView.vue'

export const routes = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/search/', name: 'search', component: SearchView },
  { path: '/resource/:resourceId', name: 'resource', component: ResourceView },
]

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  return createRouter({ history, routes })
}
