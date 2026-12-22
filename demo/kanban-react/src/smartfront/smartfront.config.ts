import { defineSmartfront } from '@smartfront/core';
import { loadGuard } from '../components/GuardToggle';
import kanban from './kanban.smartfront';

export default defineSmartfront({
  endpoint: '/v1/chat',
  persist: 'local',
  guard: loadGuard(),
  modules: [kanban],
});
