import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTodoList } from '../src/todos.ts';

test('add crea una tarea pendiente con id incremental', () => {
  const list = createTodoList();
  const a = list.add('Comprar leche');
  const b = list.add('Estudiar');
  assert.equal(a.id, 1);
  assert.equal(b.id, 2);
  assert.equal(a.done, false);
});

test('add rechaza titulos vacios', () => {
  const list = createTodoList();
  assert.throws(() => list.add('   '), /obligatorio/);
});

test('complete marca la tarea como hecha', () => {
  const list = createTodoList();
  const t = list.add('Tarea');
  list.complete(t.id);
  assert.equal(list.list()[0]?.done, true);
});

test('complete falla si la tarea no existe', () => {
  const list = createTodoList();
  assert.throws(() => list.complete(99), /No existe/);
});

test('list con onlyPending oculta las completadas', () => {
  const list = createTodoList();
  const a = list.add('A');
  list.add('B');
  list.complete(a.id);
  assert.deepEqual(
    list.list({ onlyPending: true }).map((t) => t.title),
    ['B'],
  );
});
