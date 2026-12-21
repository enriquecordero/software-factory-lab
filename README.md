# software-factory-lab

Repo de practica para aprender a montar una *software factory*: un ciclo en el
que la IA automatiza partes del desarrollo (senal, triage, spec, codigo, PR,
monitoreo) con una persona decidiendo en los puntos clave.

La app es una lista de tareas en memoria, deliberadamente pequena.

## Uso

```bash
npm test
```

No tiene dependencias externas; solo necesita Node 20 o superior.

## Etapas

0. Repo, app de practica y CI (esta).
1. Senales unificadas desde Linear.
2. Triage con humano.
3. Agente de spec.
4. Agente de implementacion en worktrees.
5. Verificacion determinista.
6. CI/CD y cierre del ciclo con monitoreo.
