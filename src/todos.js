// Lista de tareas en memoria. Sencilla a proposito: servira de terreno
// para practicar con bugs y features pequenas.

export function createTodoList() {
  const todos = [];
  let nextId = 1;

  return {
    add(title) {
      if (typeof title !== 'string' || title.trim() === '') {
        throw new Error('El titulo es obligatorio');
      }
      const todo = { id: nextId++, title: title.trim(), done: false };
      todos.push(todo);
      return todo;
    },

    complete(id) {
      const todo = todos.find((t) => t.id === id);
      if (!todo) {
        throw new Error(`No existe la tarea ${id}`);
      }
      todo.done = true;
      return todo;
    },

    list({ onlyPending = false } = {}) {
      return onlyPending ? todos.filter((t) => !t.done) : [...todos];
    },
  };
}
