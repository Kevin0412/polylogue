import { createRouter, createWebHistory } from 'vue-router';
import ConsultationsPage from './pages/ConsultationsPage.vue';
import ConsultationPage from './pages/ConsultationPage.vue';
import ConfigPage from './pages/ConfigPage.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'consultations', component: ConsultationsPage },
    { path: '/c/:id', name: 'consultation', component: ConsultationPage, props: true },
    { path: '/config', name: 'config', component: ConfigPage },
  ],
});
