import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouterHistory,
} from 'vue-router'
import HomeView from './views/HomeView.vue'
import ResourceView from './views/ResourceView.vue'
import SearchView from './views/SearchView.vue'

export const routes = [
  { path: '/', name: 'home', component: HomeView },
  {
    path: '/search/',
    name: 'search',
    component: SearchView,
    // Without a query, show the newest published resources.
    beforeEnter: (to: RouteLocationNormalized) => {
      if (Object.keys(to.query).length === 0) {
        return { name: 'search', query: { sortBy: 'datePublished', order: 'desc', a: 'Published' } }
      }
    },
  },
  { path: '/resource/:resourceId', name: 'resource', component: ResourceView },
]

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  return createRouter({ history, routes })
}
