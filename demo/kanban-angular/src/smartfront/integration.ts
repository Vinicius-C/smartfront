import { DestroyRef, inject } from '@angular/core';
import { SmartfrontService } from '@smartfront/angular';
import { defineSmartfront } from '@smartfront/core';
import { createBoardModule } from '../../../demo-shared/smartfront/kanban.smartfront';
import type { BoardPort } from '../../../demo-shared/board';

export const config = defineSmartfront({ endpoint: '/v1/chat', persist: 'local' });

/** This demo owns its board in App; bind its explicit port in that component's DI context. */
export function bindBoardIntegration(port: BoardPort): void {
  inject(DestroyRef).onDestroy(
    inject(SmartfrontService).client.registerModules([() => createBoardModule(port)]),
  );
}
