import { onScopeDispose } from 'vue';
import { useSmartfrontClient } from '@smartfront/vue';
import { defineSmartfront } from '@smartfront/core';
import { createBoardModule } from '../../../demo-shared/smartfront/kanban.smartfront';
import type { BoardPort } from '../../../demo-shared/board';

export const config = defineSmartfront({ endpoint: '/v1/chat', persist: 'local' });

/** View callbacks are component-owned; Pinia remains the only source of board state. */
export function useBoardIntegration(port: BoardPort): void {
  onScopeDispose(useSmartfrontClient().registerModules([() => createBoardModule(port)]));
}
