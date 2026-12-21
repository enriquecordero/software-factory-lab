# software-factory-lab

Repo de practica para aprender a montar una *software factory*: un ciclo en el
que la IA automatiza partes del desarrollo (senal, triage, spec, codigo, PR,
monitoreo) con una persona decidiendo en los puntos clave.

La app es una lista de tareas en memoria, deliberadamente pequena.

## Uso

```bash
npm install        # TypeScript y tipos de Node (solo desarrollo)
npm run check      # chequeo de tipos + tests
npm run signals    # senales del backlog de Linear
npm run triage     # simulacion; --apply crea los tickets de Triage
npm run spec       # simulacion; --apply escribe la spec con Claude Code
```

El codigo es TypeScript estricto y se ejecuta directamente con Node 24 (sin paso
de compilacion): `tsc` solo comprueba tipos. Las claves de Linear viven en
`~/.config/software-factory/.env`, fuera del repo. El `.npmrc` del proyecto fija
el registro publico de npm.

## Etapas

0. Repo, app de practica y CI (esta).
1. Senales unificadas desde Linear.
2. Triage con humano.
3. Agente de spec.
4. Agente de implementacion en worktrees.
5. Verificacion determinista.
6. CI/CD y cierre del ciclo con monitoreo.
