# ⚡ High-Scale Energy Ingestion Engine

A NestJS-based backend service that ingests telemetry from **10,000+ Smart Meters** and **EV Fleets**, correlates AC/DC energy data, and provides real-time analytical insights into power efficiency and vehicle performance.

---

## 📐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     Ingestion Layer (NestJS)                    │
│                                                                 │
│  POST /v1/ingestion/meter       POST /v1/ingestion/vehicle      │
│  POST /v1/ingestion/meter/bulk  POST /v1/ingestion/vehicle/bulk │
│  POST /v1/ingestion/device-mapping                              │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │         A. Polymorphic Validation (DTOs)                 │   │
│  │   MeterStreamDto          VehicleStreamDto               │   │
│  └──────────────────────────────────────────────────────────┘   │
│                          │                                      │
│         C. Persistence Logic: Insert vs. Upsert                 │
│              ┌───────────┴───────────┐                          │
│              ▼                       ▼                          │
│  ┌──────────────────┐   ┌──────────────────┐                   │
│  │   COLD PATH      │   │   HOT PATH       │                   │
│  │   (INSERT)       │   │   (UPSERT)       │                   │
│  │                  │   │                  │                    │
│  │  meter_readings  │   │ meter_live_status│                    │
│  │ vehicle_readings │   │vehicle_live_status│                   │
│  │  (Audit Trail)   │   │  (Dashboard)     │                   │
│  └──────────────────┘   └──────────────────┘                   │
│                                                                 │
│  D. GET /v1/analytics/performance/:vehicleId                    │
│  → 24h summary + Power Loss Thesis alert                        │
└─────────────────────────────────────────────────────────────────┘
                          │
                          ▼
              ┌──────────────────┐
              │   PostgreSQL     │
              │   (Indexed)      │
              └──────────────────┘
```

---

## 📋 Functional Requirements Implementation

### A. Polymorphic Ingestion

The system recognizes and validates **two distinct types of telemetry** arriving via 1-minute heartbeats:

| Stream Type     | Payload Fields                                          | DTO                  |
| --------------- | ------------------------------------------------------- | -------------------- |
| **Meter Stream**   | `meterId`, `kwhConsumedAc`, `voltage`, `timestamp`      | `MeterStreamDto`     |
| **Vehicle Stream** | `vehicleId`, `soc`, `kwhDeliveredDc`, `batteryTemp`, `timestamp` | `VehicleStreamDto` |

Both DTOs use `class-validator` decorators for strict type checking and `class-transformer` for automatic type coercion. The `ValidationPipe` with `whitelist: true` and `forbidNonWhitelisted: true` strips unknown fields and rejects invalid payloads.

### B. Data Strategy (PostgreSQL) — Hot vs. Cold Store

#### Cold Store (Historical / Append-Only)

| Table              | Purpose                                    |
| ------------------ | ------------------------------------------ |
| `meter_readings`   | Every 60s Smart Meter heartbeat (INSERT)   |
| `vehicle_readings` | Every 60s EV/Charger heartbeat (INSERT)    |

- **Append-only** — every reading is preserved for audit trail and long-term reporting.
- **Composite indexes** on `(meterId, timestamp)` and `(vehicleId, timestamp)` ensure analytical queries avoid full table scans.

#### Hot Store (Operational / Live)

| Table                | Purpose                                  |
| -------------------- | ---------------------------------------- |
| `meter_live_status`  | Current meter state (UPSERT on meterId)  |
| `vehicle_live_status`| Current vehicle state (UPSERT on vehicleId) |

- **Single row per device** — the dashboard reads one row instead of scanning millions.
- **UPSERT** (`INSERT ... ON CONFLICT DO UPDATE`) ensures atomic updates.

#### Why This Separation?

With **10,000 devices × 1 heartbeat/min × 2 streams = 28.8 million rows/day**, a single table would quickly become unmanageable for both writes and reads. By separating:

1. **Writes stay fast** — the cold store is append-only (no index contention on updates).
2. **Dashboard reads stay O(1)** — the hot store has exactly one row per device.
3. **Analytics use indexed range scans** — composite indexes on `(deviceId, timestamp)` turn 24-hour aggregations into efficient index-only scans.

### C. Persistence Logic: Insert vs. Upsert

Each heartbeat triggers **two operations in a single database transaction**:

| Path          | Operation | Target Table          | Purpose                                                |
| ------------- | --------- | --------------------- | ------------------------------------------------------ |
| **History Path** | `INSERT`  | `meter_readings` / `vehicle_readings` | Append-only audit trail for long-term reporting        |
| **Live Path**    | `UPSERT`  | `meter_live_status` / `vehicle_live_status` | Atomic update so dashboard avoids scanning millions of rows |

The UPSERT uses PostgreSQL's `INSERT ... ON CONFLICT (primary_key) DO UPDATE SET ...` to atomically create or update the live status row.

### D. Analytical Endpoint + Power Loss Thesis

**`GET /v1/analytics/performance/:vehicleId`** returns a 24-hour summary:

| Field                | Description                                                    |
| -------------------- | -------------------------------------------------------------- |
| `totalKwhConsumedAc` | Total AC energy consumed by the associated meter               |
| `totalKwhDeliveredDc`| Total DC energy delivered to the vehicle battery               |
| `efficiencyRatio`    | DC / AC ratio (should be < 1 due to conversion loss)           |
| `avgBatteryTemp`     | Average battery temperature over the period                    |
| `powerLossAlert`     | **`true`** if efficiency < 85% — indicates hardware fault      |
| `powerLossMessage`   | Detailed alert message with energy loss breakdown              |

---

## ⚡ Power Loss Thesis

> *"In the real world, AC Consumed is always higher than DC Delivered due to heat and conversion loss. A drop in efficiency (e.g., below 85%) indicates a hardware fault or energy leakage."*

The analytics endpoint implements this thesis by:

1. **Correlating** meter (AC) and vehicle (DC) data using the `device_mappings` table or naming convention.
2. **Computing** the efficiency ratio: `efficiencyRatio = totalKwhDeliveredDc / totalKwhConsumedAc`.
3. **Alerting** when `efficiencyRatio < 0.85`:
   - `powerLossAlert: true`
   - `powerLossMessage` includes the exact efficiency percentage, total AC consumed, DC delivered, and energy lost.

### Example Alert Response

```json
{
  "vehicleId": "VEH-001",
  "meterId": "METER-VEH-001",
  "periodStart": "2025-01-14T10:30:00.000Z",
  "periodEnd": "2025-01-15T10:30:00.000Z",
  "totalKwhConsumedAc": 150.25,
  "totalKwhDeliveredDc": 120.20,
  "efficiencyRatio": 0.8001,
  "avgBatteryTemp": 42.50,
  "readingsCount": 1440,
  "powerLossAlert": true,
  "powerLossMessage": "⚠️ Power Loss Alert: Efficiency ratio 80.01% is below the 85% threshold. This may indicate a hardware fault, charger degradation, or energy leakage. Total AC consumed: 150.2500 kWh, DC delivered: 120.2000 kWh, energy lost: 30.0500 kWh."
}
```

---

## 🔗 Data Correlation Strategy

Smart Meters and EVs are correlated using a **three-tier resolution strategy**:

1. **Explicit Mapping** — The `device_mappings` table stores `vehicleId → meterId` associations. Register via `POST /v1/ingestion/device-mapping`.
2. **Direct Convention** — If no mapping exists, the system checks if `meterId = vehicleId`.
3. **Prefix Convention** — Falls back to `meterId = "METER-{vehicleId}"`.

This allows flexible deployment: operators can either register explicit mappings or rely on naming conventions.

---

## 🔌 API Endpoints

### Ingestion

| Method | Endpoint                        | Description                    |
| ------ | ------------------------------- | ------------------------------ |
| POST   | `/v1/ingestion/meter`           | Single Smart Meter heartbeat   |
| POST   | `/v1/ingestion/meter/bulk`      | Bulk Smart Meter heartbeats    |
| POST   | `/v1/ingestion/vehicle`         | Single EV/Charger heartbeat    |
| POST   | `/v1/ingestion/vehicle/bulk`    | Bulk EV/Charger heartbeats     |
| POST   | `/v1/ingestion/device-mapping`  | Register vehicle→meter mapping |
| GET    | `/v1/ingestion/device-mappings` | List all device mappings       |

#### Meter Stream Payload

```json
{
  "meterId": "METER-VEH-001",
  "kwhConsumedAc": 12.5,
  "voltage": 230.1,
  "timestamp": "2025-01-15T10:30:00Z"
}
```

#### Vehicle Stream Payload

```json
{
  "vehicleId": "VEH-001",
  "soc": 72.5,
  "kwhDeliveredDc": 10.2,
  "batteryTemp": 35.4,
  "timestamp": "2025-01-15T10:30:00Z"
}
```

#### Bulk Payload (both streams)

```json
{
  "data": [
    { "meterId": "METER-VEH-001", "kwhConsumedAc": 12.5, "voltage": 230.1, "timestamp": "2025-01-15T10:30:00Z" },
    { "meterId": "METER-VEH-002", "kwhConsumedAc": 8.3, "voltage": 229.8, "timestamp": "2025-01-15T10:30:00Z" }
  ]
}
```

#### Device Mapping Payload

```json
{
  "vehicleId": "VEH-001",
  "meterId": "METER-VEH-001",
  "description": "Bay 1 charger"
}
```

### Analytics

| Method | Endpoint                                  | Description                |
| ------ | ----------------------------------------- | -------------------------- |
| GET    | `/v1/analytics/performance/:vehicleId`    | 24-hour performance summary with Power Loss Thesis alert |

---

## 📊 Handling 14.4 Million Records Daily

With 10,000 devices sending 2 streams every 60 seconds:

- **Per minute**: 10,000 × 2 = 20,000 rows
- **Per hour**: 1,200,000 rows
- **Per day**: 28,800,000 rows (14.4M per stream)

### Strategies employed:

1. **Bulk INSERT** — batch multiple readings in a single SQL transaction to reduce round-trips.
2. **Composite indexes** — `(deviceId, timestamp)` enables efficient range queries without full table scans.
3. **Hot/Cold separation** — live status tables stay tiny (one row per device), while history tables grow unbounded but are only queried with indexed range scans.
4. **Transaction batching** — all writes within a single heartbeat batch are wrapped in one DB transaction.
5. **UPSERT atomicity** — `INSERT ... ON CONFLICT DO UPDATE` avoids race conditions on the live status tables.
6. **Future scaling** — PostgreSQL table partitioning by time range (e.g., daily/weekly partitions) can be added to further optimize cold store performance at billions of rows.

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+
- **PostgreSQL** 14+ (or use Docker)
- **Docker & Docker Compose** (optional)

### Option 1: Docker Compose (Recommended)

```bash
docker-compose up --build
```

This spins up both PostgreSQL and the NestJS application. The API will be available at `http://localhost:3000`.

### Option 2: Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL (ensure it's running on localhost:5432)
#    Create a database named "energy"

# 3. Configure environment
cp .env.example .env   # or edit .env directly

# 4. Start the application
npm run start:dev
```

---

## 🧪 Testing the API

```bash
# 1. Register a device mapping (vehicle → meter)
curl -X POST http://localhost:3000/v1/ingestion/device-mapping \
  -H "Content-Type: application/json" \
  -d '{"vehicleId":"VEH-001","meterId":"METER-VEH-001","description":"Bay 1 charger"}'

# 2. Ingest a meter reading (AC side)
curl -X POST http://localhost:3000/v1/ingestion/meter \
  -H "Content-Type: application/json" \
  -d '{"meterId":"METER-VEH-001","kwhConsumedAc":12.5,"voltage":230.1,"timestamp":"2025-01-15T10:30:00Z"}'

# 3. Ingest a vehicle reading (DC side)
curl -X POST http://localhost:3000/v1/ingestion/vehicle \
  -H "Content-Type: application/json" \
  -d '{"vehicleId":"VEH-001","soc":72.5,"kwhDeliveredDc":10.2,"batteryTemp":35.4,"timestamp":"2025-01-15T10:30:00Z"}'

# 4. Get 24-hour performance summary (includes Power Loss Thesis alert)
curl http://localhost:3000/v1/analytics/performance/VEH-001

# 5. List all device mappings
curl http://localhost:3000/v1/ingestion/device-mappings
```

---

## 📁 Project Structure

```
src/
├── main.ts                          # Bootstrap + global pipes/filters
├── app.module.ts                    # Root module (ConfigModule, all modules)
├── common/
│   └── filters/
│       └── http-exception.filter.ts # Global exception handler
├── database/
│   └── database.module.ts           # TypeORM + PostgreSQL config (env-based)
├── modules/
│   ├── ingestion/                   # A. Polymorphic Ingestion Layer
│   │   ├── controllers/
│   │   │   └── ingestion/
│   │   │       └── ingestion.controller.ts
│   │   ├── dto/
│   │   │   ├── meter-stream.dto.ts         # Meter heartbeat validation
│   │   │   ├── vehicle-stream.dto.ts       # Vehicle heartbeat validation
│   │   │   ├── bulk-meter-stream.dto.ts    # Bulk meter validation
│   │   │   ├── bulk-vehicle-stream.dto.ts  # Bulk vehicle validation
│   │   │   └── create-device-mapping.dto.ts# Device mapping validation
│   │   ├── services/
│   │   │   └── ingestion/
│   │   │       └── ingestion.service.ts    # C. INSERT + UPSERT logic
│   │   └── ingestion.module.ts
│   ├── telemetry/                   # B. Data Strategy (entities)
│   │   ├── entities/
│   │   │   ├── meter-reading.entity.ts       # Cold store (history)
│   │   │   ├── vehicle-reading.entity.ts     # Cold store (history)
│   │   │   ├── meter-live-status.entity.ts   # Hot store (live)
│   │   │   ├── vehicle-live-status.entity.ts # Hot store (live)
│   │   │   └── device-mapping.entity.ts      # Vehicle→Meter correlation
│   │   ├── services/
│   │   │   └── telemetry/
│   │   │       └── telemetry.service.ts
│   │   └── telemetry.module.ts
│   └── analytics/                   # D. Analytical Endpoint
│       ├── controllers/
│       │   └── analytics/
│       │       └── analytics.controller.ts   # GET /v1/analytics/performance/:vehicleId
│       ├── services/
│       │   └── analytics/
│       │       └── analytics.service.ts      # 24h summary + Power Loss Thesis
│       └── analytics.module.ts
docker-compose.yml                   # PostgreSQL + App
Dockerfile                           # Multi-stage build
.env / .env.example                  # Environment variables
```

---

## 🛠️ Tech Stack

- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL
- **ORM**: TypeORM
- **Validation**: class-validator + class-transformer
- **Containerization**: Docker + Docker Compose

---

## 📝 License

UNLICENSED — Assignment project.
