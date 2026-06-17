# Finper — Plan de Libertad Financiera

Aplicación web personal para planificar la salida de deudas usando estrategias de amortización **Bola de Nieve** (Snowball) y **Avalancha** (Avalanche). Diseñada para uso local, con persistencia en SQLite y una interfaz responsiva que funciona tanto en escritorio como en dispositivo móvil.

---

## Objetivo

Reemplazar la típica hoja de cálculo de deudas con una herramienta interactiva que permita:

- Registrar el presupuesto mensual y calcular el **fondo de choque disponible** (ingreso − gastos fijos)
- Mantener un registro de deudas (tarjetas, préstamos personales, cualquier obligación)
- Simular el plan de amortización mes a mes bajo distintas estrategias
- Visualizar el progreso real marcando los meses que ya fueron pagados

---

## Funcionalidades

### Presupuesto Mensual
- Registro de ingreso neto y gastos fijos (SRI, IESS/Seguro, Vivienda, Gastos de Vida, Fondo de Emergencia)
- Cálculo reactivo del fondo de choque disponible para pago de deudas

### Registro de Deudas
- Alta, edición inline y eliminación de deudas (tarjetas de crédito, préstamos personales, deudas a personas)
- Campos: nombre, saldo, tasa anual (%), pago mínimo mensual
- Deudas sin tasa (0%) son compatibles con la simulación (útil para deudas personales)
- Fecha de inicio del plan para calcular fechas reales en el cronograma

### Simulador de Amortización
- Estrategia **Snowball**: liquida primero la deuda de menor saldo (motivación psicológica)
- Estrategia **Avalanche**: liquida primero la deuda de mayor tasa (menor costo total)
- Límite de 120 meses; muestra resultados parciales si la deuda no converge
- KPIs: meses hasta libertad, deuda inicial total, intereses estimados
- Gráfico de evolución de deuda (Chart.js)

### Cronograma de Pagos
- Tabla mensual con acciones detalladas por deuda
- Fechas reales basadas en la fecha de inicio del plan
- **Panel de progreso**: objetivo, deuda reducida, saldo actual y barra de progreso
- **Marcar como pagado**: persiste en `localStorage` por simulación; actualiza el panel en tiempo real

---

## Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | [Astro 5](https://astro.build/) + [TailwindCSS v3](https://tailwindcss.com/) + [Flowbite](https://flowbite.com/) |
| Gráficos | [Chart.js 4](https://www.chartjs.org/) |
| Backend | [Fastify 5](https://fastify.dev/) + TypeScript |
| Base de datos | SQLite vía [@libsql/client](https://github.com/tursodatabase/libsql-client-ts) + [Drizzle ORM](https://orm.drizzle.team/) |
| Runtime | Node.js v22 |
| Package manager | [pnpm](https://pnpm.io/) workspaces |
| Tests | [Vitest](https://vitest.dev/) |

---

## Estructura del Proyecto

```
finper/
├── packages/
│   ├── shared/          # Motor de simulación puro + contratos de tipos
│   │   └── src/
│   │       ├── engine/  # runSimulation() — determinístico, sin I/O
│   │       └── contracts/  # Interfaces TypeScript compartidas
│   │
│   ├── backend/         # API REST (Fastify)
│   │   └── src/
│   │       ├── routes/  # budget, debts, simulate
│   │       ├── db/      # Schema Drizzle + migraciones inline
│   │       └── plugins/ # CORS, DB
│   │
│   └── frontend/        # SPA estática (Astro)
│       └── src/
│           ├── components/   # BudgetForm, DebtTable, ResultsPanel, SimulatorControls
│           ├── scripts/      # budget.ts, debts.ts, simulate.ts, format.ts, chart.ts
│           ├── lib/          # apiClient.ts
│           └── pages/        # index.astro
│
├── pnpm-workspace.yaml
└── package.json         # Scripts raíz: dev, build, test
```

---

## Instalación y Uso

### Requisitos

- Node.js v22+
- pnpm v9+

### Setup

```bash
# Clonar el repositorio
git clone https://github.com/jonathanludena/finper.git
cd finper

# Instalar dependencias
pnpm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env si necesitás cambiar el puerto o la ruta de la base de datos

# Levantar frontend y backend en paralelo
pnpm dev
```

El frontend queda disponible en `http://localhost:4321` y el backend en `http://localhost:3000`.

### Tests

```bash
pnpm test
```

### Variables de Entorno

| Variable | Default | Descripción |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | Ruta del archivo SQLite |
| `PUBLIC_API_URL` | `http://localhost:3000` | URL base del backend (frontend) |

---

## Arquitectura de la Simulación

El motor de simulación vive en `packages/shared` como una función pura `runSimulation(input)` sin efectos secundarios:

1. Calcula el **fondo de choque** (ingreso − gastos fijos)
2. Valida que los pagos mínimos quepan dentro del fondo
3. Por cada mes (máx. 120):
   - Acumula interés mensual en cada deuda activa
   - Aplica pagos mínimos
   - Asigna el **surplus** completo a la deuda prioritaria según la estrategia
   - Elimina deudas liquidadas
4. Retorna resultado convergente o error con datos parciales

---

## Posibles Mejoras Futuras

- **Plan de Ahorro**: proyección de metas de ahorro con aportes mensuales e interés compuesto; visualización del tiempo para alcanzar objetivos (viaje, fondo de emergencia, compra)
- **Plan de Inversión**: simulación de portafolio básico (renta fija, fondos indexados); proyección de retorno según perfil de riesgo y horizonte temporal
- **Control de Impuestos**: calendario de obligaciones tributarias para personas naturales en Ecuador (declaraciones mensuales/semestrales IVA, renta anual); estimación del impuesto a pagar según ingresos y gastos deducibles
- **Facturación Electrónica / RUC Persona Natural**: emisión de facturas electrónicas (XML + RIDE) conforme al esquema SRI Ecuador; registro de actividad económica y cálculo automático de base imponible para declaraciones

---

## Licencia

MIT
