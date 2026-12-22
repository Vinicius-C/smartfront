import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { Smartfront } from '@smartfront/vue';
import { App } from './App';
import { config } from './smartfront/integration';
import '../../demo-shared/styles.css';

createApp(App).use(createPinia()).use(Smartfront, config).mount('#app');
