# NeoSalud

Sistema de control clínico y gestión para Servicios de Neonatología / UCIN.

> **Estado (22/12/2026):** producto con las etapas 0 a 6 terminadas, en pruebas en computadoras locales con **datos ficticios** ([roadmap](docs/roadmap.md)). La puesta en producción (etapa 7) está preparada y ensayada; falta contratar la VPS ([guía](docs/guia-produccion.md)). No contiene ni debe contener datos reales de pacientes.

## Maqueta navegable

- **En línea:** https://alejopalavecino.github.io/NeoSalud/
- **Local:** servir la carpeta por HTTP (abrir `index.html` como archivo bloquea el guardado local del navegador):

  ```bash
  python -m http.server 5180 --directory maqueta
  ```

  y abrir http://localhost:5180

Cada push a `main` que modifique `maqueta/` vuelve a publicar el sitio mediante el workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## Producto

Next.js + TypeScript + PostgreSQL ([diseño](docs/10-diseno-implementacion.md), [tareas](odd/tasks/)).

Para verlo en una computadora con Docker:

```bash
docker compose up --build    # http://localhost:3000
```

Usuarios de prueba, 2FA de demostración y pasos para desarrollar: [guía de instalación local](docs/guia-instalacion-local.md). Para probarlo a fondo: [guía de pruebas (QA / QC)](docs/guia-pruebas-qa.md). Convenciones del proyecto en [`CLAUDE.md`](CLAUDE.md).

## Documentación

Toda la definición funcional, UX/UI, arquitectura y decisiones (ADR) está en [`docs/`](docs/README.md). La guía para recorrer la maqueta está en [`docs/guia-uso-maqueta.md`](docs/guia-uso-maqueta.md).
