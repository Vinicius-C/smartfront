import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { loadBoard, saveBoard, type BoardState } from '../../demo-shared/board';

const STORAGE_KEY = 'smartfront-kanban-vue-v2';

export const useBoard = defineStore('board', () => {
  const state = ref<BoardState>(loadBoard(STORAGE_KEY));
  const tasks = computed(() => state.value.tasks);

  function change(transform: (current: BoardState) => BoardState) {
    state.value = transform(state.value);
    saveBoard(STORAGE_KEY, state.value);
  }

  return { state, tasks, change };
});
