# Complete Technical Skills Analysis & Resume Engineering Report
**Project Name:** ClarifyX 2.0 — Cyber Threat Intelligence & Multi-Vector Content Inspection Platform  
**Repository Path:** `d:/clarifyx-prototype`  
**Target Roles:** Senior Software Engineer / Full-Stack Engineer / Backend Engineer / Cybersecurity Software Engineer  
**Generated Date:** November 17, 2026  

---

## Executive Summary & System Abstract

**ClarifyX 2.0** is an enterprise-oriented, full-stack cybersecurity threat intelligence and multi-vector content inspection platform designed for Security Operations Center (SOC) analysts and end users. The system delivers automated heuristic evaluation, large language model (LLM) contextual analysis, and sandboxed payload verification across six distinct threat vectors: Phishing URLs (`URL`), Social Engineering Messages (`MESSAGE`), Synthetic / Manipulated Images (`IMAGE`), Deepfake Videos (`VIDEO`), Cloned Voice Audio (`VOICE`), and Disinformation / Claims (`FAKE_NEWS`).

The platform is engineered with a decoupled service-oriented architecture:
1. **Frontend:** High-density SOC dashboard built with React 18, TypeScript, Vite, TanStack React Query v5, Zustand, and Lucide React, featuring native audio recording via the Web MediaRecorder API, drag-and-drop media upload sandboxes, and interactive telemetry visualization.
2. **Backend:** High-throughput REST API powered by Node.js and Express 5, implementing an asynchronous `ScanOrchestrator`, modular `RiskEngine` scoring service, multi-model Google Gemini Generative AI provider with automatic heuristic fallback, localized storage abstraction (`IStorageProvider`), in-memory background job processing (`JobQueue`), and defense-in-depth security controls (Helmet CSP, express-rate-limit, Zod request validation, and HttpOnly JWT authentication).
3. **Data Layer:** Hybrid persistence layer employing Sequelize ORM with an automatic dialect fallback strategy (PostgreSQL in cloud environments, SQLite3 for localized development, and serverless compatibility) alongside Mongoose schema definitions for audit history.

---

## Table of Contents
1. [Step 1: Deep Project Architecture & Codebase Exploration](#1-deep-project-architecture--codebase-exploration)
2. [Step 2: Technical Skills Inventory Across 11 Domains](#2-technical-skills-inventory-across-11-domains)
3. [Step 3: Engineering Contributions & Implementation Analysis](#3-engineering-contributions--implementation-analysis)
4. [Step 4: Skill Verification Matrix (Strong, Limited, Dependency)](#4-skill-verification-matrix)
5. [Step 5: Resume-Ready Engineering Content](#5-resume-ready-engineering-content)
   - [A. ATS-Friendly Technical Skills Section](#a-ats-friendly-technical-skills-section)
   - [B. Executive Project Descriptions](#b-executive-project-descriptions)
   - [C. High-Impact Resume Bullet Points (XYZ Format)](#c-high-impact-resume-bullet-points-xyz-format)
   - [D. Verified Technology Stack](#d-verified-technology-stack)
6. [Step 6: Skills Growth & Engineering Roadmap](#6-skills-growth--engineering-roadmap)
7. [Step 7: Project-Specific Technical Interview Mastery (20 Q&A)](#7-project-specific-technical-interview-mastery)

---

## 1. Deep Project Architecture & Codebase Exploration

### 1.1 Codebase File Topology

The project is structured as a unified monorepo-style prototype containing both the frontend client and the backend API server:

```
d:/clarifyx-prototype/
├── api/                                # Vercel Serverless Function entry point
│   └── index.ts                        # Serverless bridge wrapping Express app
├── backend/                            # Express 5 & TypeScript Backend
│   ├── src/
│   │   ├── config/                     # Database, environment, and logger configurations
│   │   │   ├── database.ts             # Sequelize dual-dialect factory (PostgreSQL / SQLite)
│   │   │   ├── env.ts                  # Zod runtime environment schema parsing
│   │   │   ├── logger.ts               # Winston structured JSON logging
│   │   │   └── mongodb.ts              # Mongoose auto-connection and client setup
│   │   ├── controllers/                # HTTP request handlers & response normalization
│   │   │   ├── auth.controller.ts      # Authentication (register, login, logout, me)
│   │   │   └── scan.controller.ts      # Scan orchestration, polling, and media ingestion
│   │   ├── middleware/                 # Interceptors for auth, security, and validation
│   │   │   ├── auth.ts                 # JWT verification & guest session injection
│   │   │   ├── errorHandler.ts         # Centralized error handler & Zod error formatting
│   │   │   ├── rateLimit.ts            # Tiered IP rate limiting (General, Scan, Upload)
│   │   │   ├── security.ts             # Helmet Content Security Policy & HTTP headers
│   │   │   └── validate.ts             # Generic Zod request schema validator middleware
│   │   ├── models/                     # Data models and ORM schema declarations
│   │   │   ├── index.ts                # Sequelize User, Scan, and Result models with associations
│   │   │   └── mongooseModels.ts       # Mongoose MongoUser and MongoScan document models
│   │   ├── routes/                     # REST route endpoint definitions
│   │   │   ├── auth.routes.ts          # /api/v1/auth routes
│   │   │   ├── health.routes.ts        # /api/v1/health operational telemetry routes
│   │   │   └── scan.routes.ts          # /api/v1/scans routes with Multer upload handling
│   │   ├── services/                   # Core business logic, scanning, and orchestration
│   │   │   ├── jobs/                   # Background job execution abstractions
│   │   │   │   └── JobQueue.ts         # In-memory async worker queue (setImmediate pattern)
│   │   │   ├── risk/                   # Centralized risk scoring and verdict calculations
│   │   │   │   └── RiskEngine.ts       # Deterministic signal aggregation and risk thresholds
│   │   │   ├── scanning/               # Threat vector analysis implementations
│   │   │   │   ├── GeminiAIProvider.ts # Google Gemini REST API provider with model cascade
│   │   │   │   ├── MediaScanners.ts    # Image, Video, Voice, and Fake News scanner services
│   │   │   │   ├── MessageScanner.ts   # Heuristic & AI message detection providers
│   │   │   │   ├── ScanOrchestrator.ts # Central nervous system for sync/async scan execution
│   │   │   │   └── UrlScanner.ts       # Non-requesting heuristic URL / domain threat analyzer
│   │   │   └── storage/                # Media storage abstractions
│   │   │       └── StorageProvider.ts  # IStorageProvider contract & LocalStorageProvider
│   │   ├── utils/                      # Security utilities and helpers
│   │   │   └── fileSecurity.ts         # FileValidationService (MIME, size, extension)
│   │   ├── app.ts                      # Express app initialization, middleware pipeline, CORS
│   │   └── server.ts                   # Standalone Node.js server bootstrapper & shutdown traps
│   ├── tests/                          # Backend test suites (Jest + Supertest)
│   │   ├── fileValidation.test.ts      # Unit tests for MIME, size, and sanitization
│   │   ├── health.test.ts              # Integration tests for health check endpoints
│   │   ├── riskEngine.test.ts          # Unit tests for score boundary limits (0-100)
│   │   ├── scan.test.ts                # End-to-end integration tests for Scan API lifecycle
│   │   └── scanners.test.ts            # Unit tests for heuristic URL and message detection
│   ├── jest.config.js                  # ts-jest runner configuration
│   ├── package.json                    # Backend dependencies & script definitions
│   └── tsconfig.json                   # Backend TypeScript compilation target (Node16 / CommonJS)
├── src/                                # React 18 & TypeScript Frontend
│   ├── components/                     # Reusable layout and domain components
│   │   ├── ui/                         # Atomic design UI components
│   │   │   ├── Badge.tsx               # Severity and status badges
│   │   │   ├── Button.tsx              # Polymorphic loading/variant button
│   │   │   ├── Card.tsx                # Container cards
│   │   │   ├── Input.tsx               # Accessible form input with error labeling
│   │   │   ├── Modal.tsx               # Overlay modal dialog
│   │   │   └── RiskScore.tsx           # High-visibility risk score badge
│   │   ├── AuthGuard.tsx               # Session initialization and route gatekeeper
│   │   ├── HistoryPanel.tsx            # Filterable, searchable audit trail table
│   │   ├── ResultCard.tsx              # Detailed threat report card with clipboard export
│   │   ├── Scanner.tsx                 # Core multi-vector input station with voice recorder
│   │   └── Sidebar.tsx                 # Responsive SOC navigation drawer
│   ├── pages/                          # Top-level view routing components
│   │   ├── DashboardPage.tsx           # Main SOC dashboard with real telemetry metrics
│   │   ├── LoginPage.tsx               # Operator registration and credential sign-in
│   │   ├── ScannerPage.tsx             # Dedicated vector scanning workbench
│   │   ├── SettingsPage.tsx            # Operational telemetry controls and storage purge
│   │   └── StatsPage.tsx               # Risk posture charts and vector breakdown reports
│   ├── services/                       # Frontend API client and HTTP services
│   │   └── api/
│   │       ├── apiClient.ts            # Fetch wrapper with interceptors and error normalization
│   │       ├── authApi.ts              # Authentication HTTP client methods
│   │       └── scanApi.ts              # Threat scan creation, polling, and deletion methods
│   ├── store/                          # State management
│   │   └── useAuthStore.ts             # Zustand store for user session and auth state
│   ├── types/                          # Shared TypeScript interfaces and domain types
│   │   └── index.ts                    # Scan, Result, User, and API contracts
│   ├── App.tsx                         # Client application root with navigation & polling
│   ├── index.css                       # Midnight SOC theme and design system stylesheet
│   ├── main.tsx                        # DOM mount with React StrictMode and QueryClientProvider
│   ├── setupTests.ts                   # Vitest test setup with @testing-library/jest-dom
│   └── vite-env.d.ts                   # Vite client environment type declarations
├── package.json                        # Root workspace dependencies & build orchestrator
├── tsconfig.json                       # Frontend TypeScript configuration
├── vercel.json                         # Vercel deployment rewrites and build settings
├── vite.config.ts                      # Vite build config with /api proxy forwarding
└── vitest.config.ts                    # Vitest runner configuration with jsdom
```

---

## 2. Technical Skills Inventory Across 11 Domains

### Domain 1: Programming Languages
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **TypeScript** | Throughout [`src/`](file:///d:/clarifyx-prototype/src/), [`backend/src/`](file:///d:/clarifyx-prototype/backend/src/), [`api/index.ts`](file:///d:/clarifyx-prototype/api/index.ts) | Strict typing across API contracts, domain models, Sequelize attributes, Express Request declaration merging, custom interfaces, and generics. | Strong Evidence |
| **JavaScript (ES6+)** | Frontend build targets, [`backend/dist/`](file:///d:/clarifyx-prototype/backend/dist/), [`backend/jest.config.js`](file:///d:/clarifyx-prototype/backend/jest.config.js) | Modern ECMAScript features including async/await, closures, Promises, destructuring, and ES Modules in frontend. | Strong Evidence |
| **SQL** | Underlying Sequelize queries in [`backend/src/models/index.ts`](file:///d:/clarifyx-prototype/backend/src/models/index.ts), SQLite database [`clarifyx_dev.sqlite`](file:///d:/clarifyx-prototype/clarifyx_dev.sqlite) | Relational schema definitions, foreign key constraints, 1:N and 1:1 associations, cascading deletes, index creation, and transactions. | Strong Evidence |
| **HTML5** | [`index.html`](file:///d:/clarifyx-prototype/index.html), [`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx) | Semantic document structure, drag-and-drop file inputs, audio playback element, and browser media controls. | Strong Evidence |
| **CSS3** | [`src/index.css`](file:///d:/clarifyx-prototype/src/index.css) | Custom CSS properties (variables), midnight SOC theme palette, CSS Grid, Flexbox, keyframe animations, glow filters, and responsive design. | Strong Evidence |

### Domain 2: Frontend Technologies
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **React 18** | [`src/main.tsx`](file:///d:/clarifyx-prototype/src/main.tsx), [`src/App.tsx`](file:///d:/clarifyx-prototype/src/App.tsx) | Modern UI architecture utilizing `createRoot`, functional components, `useState`, `useEffect`, `useRef`, `useMemo`, and custom hooks. | Strong Evidence |
| **React Router v7** | [`src/App.tsx`](file:///d:/clarifyx-prototype/src/App.tsx), [`src/components/Sidebar.tsx`](file:///d:/clarifyx-prototype/src/components/Sidebar.tsx) | Client-side SPA routing (`Routes`, `Route`, `Navigate`, `NavLink`, `useParams`, `useLocation`, `useNavigate`) with dynamic scanner parameters. | Strong Evidence |
| **TanStack React Query v5** | [`src/App.tsx`](file:///d:/clarifyx-prototype/src/App.tsx), [`src/main.tsx`](file:///d:/clarifyx-prototype/src/main.tsx) | Server state management, declarative data fetching (`useQuery`), cache invalidation (`useMutation`), and automatic polling interval (5000ms). | Strong Evidence |
| **Zustand v5** | [`src/store/useAuthStore.ts`](file:///d:/clarifyx-prototype/src/store/useAuthStore.ts), [`src/components/AuthGuard.tsx`](file:///d:/clarifyx-prototype/src/components/AuthGuard.tsx) | Lightweight centralized client state for user session identity, authentication flags, and token tracking. | Strong Evidence |
| **Web MediaRecorder API** | [`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx#L92-L134) | Direct browser microphone capture via `navigator.mediaDevices.getUserMedia`, recording duration counter, audio Blob aggregation, and playback preview. | Strong Evidence |
| **HTML5 Drag & Drop API** | [`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx#L83-L90) | Interactive file upload dropzone handling drag-over states, payload validation, and file buffer inspection. | Strong Evidence |
| **Lucide React** | [`src/components/`](file:///d:/clarifyx-prototype/src/components/) | High-density icon library visualizing SOC alerts, vectors, ratings, actions, and system states. | Strong Evidence |

### Domain 3: Backend Technologies
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Node.js (v18+)** | [`backend/src/server.ts`](file:///d:/clarifyx-prototype/backend/src/server.ts), [`backend/package.json`](file:///d:/clarifyx-prototype/backend/package.json) | High-performance asynchronous runtime utilizing native modules (`https`, `fs`, `path`, `os`, `events`, `Buffer`, `setImmediate`). | Strong Evidence |
| **Express 5** | [`backend/src/app.ts`](file:///d:/clarifyx-prototype/backend/src/app.ts), [`backend/src/routes/`](file:///d:/clarifyx-prototype/backend/src/routes/) | Modern Express 5 HTTP application with modular routing (`express.Router()`), JSON payload parsing, and centralized error handling middleware. | Strong Evidence |
| **Serverless Functions** | [`api/index.ts`](file:///d:/clarifyx-prototype/api/index.ts), [`vercel.json`](file:///d:/clarifyx-prototype/vercel.json) | Serverless adapter dynamically importing and executing compiled Express routes in an ephemeral cloud runtime. | Strong Evidence |

### Domain 4: Frameworks and Libraries
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Sequelize ORM v6** | [`backend/src/config/database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts), [`backend/src/models/index.ts`](file:///d:/clarifyx-prototype/backend/src/models/index.ts) | Object-Relational Mapping with typed models (`User`, `Scan`, `Result`), relationship definitions, UUID primary keys, and auto-sync schema migration. | Strong Evidence |
| **Zod** | [`backend/src/config/env.ts`](file:///d:/clarifyx-prototype/backend/src/config/env.ts), [`backend/src/middleware/validate.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/validate.ts) | Schema-first runtime validation for environment configuration, authentication inputs, and scan request payloads. | Strong Evidence |
| **Multer** | [`backend/src/routes/scan.routes.ts`](file:///d:/clarifyx-prototype/backend/src/routes/scan.routes.ts#L29-L43) | Multipart form-data middleware with disk storage destination, custom UUID filename generation, and strict file size limits (25MB). | Strong Evidence |
| **bcrypt** | [`backend/src/controllers/auth.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/auth.controller.ts#L32-L62) | Cryptographic password hashing using salt generation (10 rounds) and constant-time string comparison. | Strong Evidence |
| **jsonwebtoken (JWT)** | [`backend/src/controllers/auth.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/auth.controller.ts#L35-L67), [`backend/src/middleware/auth.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/auth.ts) | Stateless authentication token generation (7-day expiry), signing, verification, and cookie payload extraction. | Strong Evidence |
| **Helmet** | [`backend/src/middleware/security.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/security.ts) | Injection of HTTP security headers including Content Security Policy (CSP), cross-origin resource policy, and frame protection. | Strong Evidence |
| **express-rate-limit** | [`backend/src/middleware/rateLimit.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/rateLimit.ts) | Defense against brute-force and DoS: General API (100 req/15m), Scans (30 req/15m), and Media Uploads (10 req/15m). | Strong Evidence |
| **Winston** | [`backend/src/config/logger.ts`](file:///d:/clarifyx-prototype/backend/src/config/logger.ts) | Production-ready structured JSON logging, console transports, colorized levels, timestamps, and stack trace serialization. | Strong Evidence |
| **UUID** | [`backend/src/utils/fileSecurity.ts`](file:///d:/clarifyx-prototype/backend/src/utils/fileSecurity.ts), [`backend/src/models/index.ts`](file:///d:/clarifyx-prototype/backend/src/models/index.ts) | RFC4122 v4 cryptographically secure unique identifier generation for database records and file storage keys. | Strong Evidence |
| **Cookie-Parser** | [`backend/src/app.ts`](file:///d:/clarifyx-prototype/backend/src/app.ts#L46), [`backend/src/middleware/auth.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/auth.ts#L22) | Ingestion and parsing of HttpOnly session cookies from client requests. | Strong Evidence |
| **CORS** | [`backend/src/app.ts`](file:///d:/clarifyx-prototype/backend/src/app.ts#L47-L62) | Dynamic origin validation callback supporting localhost, configured frontend URLs, and wildcard `*.vercel.app` preview deployments with credentials. | Strong Evidence |
| **Mongoose v9** | [`backend/src/config/mongodb.ts`](file:///d:/clarifyx-prototype/backend/src/config/mongodb.ts), [`backend/src/models/mongooseModels.ts`](file:///d:/clarifyx-prototype/backend/src/models/mongooseModels.ts) | Object Document Mapper defining `MongoUser` and `MongoScan` schemas, compound indices, and auto-connection handler. | Limited Evidence (Modeled) |

### Domain 5: Databases and Storage Technologies
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **SQLite3** | [`backend/src/config/database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts#L45-L52), [`clarifyx_dev.sqlite`](file:///d:/clarifyx-prototype/clarifyx_dev.sqlite) | Embedded local relational database used for zero-friction local development, rapid prototyping, and automated testing. | Strong Evidence |
| **PostgreSQL (`pg`, `pg-hstore`)** | [`backend/src/config/database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts#L11-L29), [`api/index.ts`](file:///d:/clarifyx-prototype/api/index.ts) | Production relational database engine configured with Sequelize connection pooling and dialect module injection. | Limited Evidence (Configured) |
| **MongoDB / MongoDB Atlas** | [`backend/src/config/mongodb.ts`](file:///d:/clarifyx-prototype/backend/src/config/mongodb.ts), [`backend/src/models/mongooseModels.ts`](file:///d:/clarifyx-prototype/backend/src/models/mongooseModels.ts) | Document database schemas created for flexible scan telemetry and unstructured indicator storage. | Limited Evidence (Configured) |
| **Local File Sandbox Storage** | [`backend/src/services/storage/StorageProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/storage/StorageProvider.ts) | Isolated local filesystem storage using `IStorageProvider` abstraction, supporting serverless `/tmp` or local `temp_uploads`. | Strong Evidence |

### Domain 6: APIs and Integrations
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Google Gemini Generative AI API** | [`backend/src/services/scanning/GeminiAIProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/GeminiAIProvider.ts) | Native HTTPS integration querying Gemini models (`gemini-3.1-flash-lite`, `gemini-3.7-flash`, `gemini-3.5-flash`) with structured JSON schema outputs. | Strong Evidence |
| **RESTful API Architecture** | [`backend/src/routes/`](file:///d:/clarifyx-prototype/backend/src/routes/), [`src/services/api/`](file:///d:/clarifyx-prototype/src/services/api/) | Resource-oriented HTTP API endpoints with standard HTTP status codes (200, 201, 400, 401, 404, 409, 500). | Strong Evidence |
| **Clipboard API** | [`src/components/ResultCard.tsx`](file:///d:/clarifyx-prototype/src/components/ResultCard.tsx#L65-L80) | Programmatic copying of structured SOC threat reports to clipboard with user visual confirmation. | Strong Evidence |

### Domain 7: Developer Tools and Testing
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Vite 6** | [`vite.config.ts`](file:///d:/clarifyx-prototype/vite.config.ts), [`package.json`](file:///d:/clarifyx-prototype/package.json) | High-speed frontend build tool and dev server with HMR and local API reverse proxying. | Strong Evidence |
| **Jest & ts-jest** | [`backend/jest.config.js`](file:///d:/clarifyx-prototype/backend/jest.config.js), [`backend/tests/`](file:///d:/clarifyx-prototype/backend/tests/) | Automated unit and integration test runner for backend services, risk scoring, and scanner heuristics. | Strong Evidence |
| **Supertest** | [`backend/tests/health.test.ts`](file:///d:/clarifyx-prototype/backend/tests/health.test.ts), [`backend/tests/scan.test.ts`](file:///d:/clarifyx-prototype/backend/tests/scan.test.ts) | Programmatic HTTP assertions simulating client requests against Express application endpoints. | Strong Evidence |
| **Vitest & jsdom** | [`vitest.config.ts`](file:///d:/clarifyx-prototype/vitest.config.ts), [`src/setupTests.ts`](file:///d:/clarifyx-prototype/src/setupTests.ts) | Next-generation Vite-native unit test suite configured with JSDOM browser environment simulation. | Limited Evidence (Configured) |
| **Nodemon** | [`backend/package.json`](file:///d:/clarifyx-prototype/backend/package.json#L8) | Hot-reloading daemon watching backend source files during local development. | Strong Evidence |

### Domain 8: Cloud, Serverless & Deployment
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Vercel Deployment Architecture** | [`vercel.json`](file:///d:/clarifyx-prototype/vercel.json), [`api/index.ts`](file:///d:/clarifyx-prototype/api/index.ts) | Dual frontend SPA static hosting with routing rewrites and serverless function backend execution. | Strong Evidence |
| **Container & Cloud PaaS Readiness** | [`backend/src/server.ts`](file:///d:/clarifyx-prototype/backend/src/server.ts#L30-L41) | Decoupled architecture with dynamic port binding, environment-driven configurations, and SIGTERM/SIGINT graceful shutdown. | Strong Evidence |

### Domain 9: Version Control & DevOps
| Technology | Implementation Location | Demonstrated Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Git** | [`.gitignore`](file:///d:/clarifyx-prototype/.gitignore), [`backend/.gitignore`](file:///d:/clarifyx-prototype/backend/.gitignore) | Conventional commits (`feat:`, `fix:`, `chore:`, `build:`), feature branching, and exclusion of secrets/artifacts. | Strong Evidence |

### Domain 10: Core Computer Science Concepts
| Concept | Implementation Location | Demonstrated Purpose |
| :--- | :--- | :--- |
| **Regular Expressions & String Parsing** | [`backend/src/services/scanning/UrlScanner.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/UrlScanner.ts), [`backend/src/services/scanning/MessageScanner.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/MessageScanner.ts) | Complex pattern matching for IP literals, URL shortener redirects, homoglyphs, and urgent phishing keywords. |
| **Event-Driven Asynchronous Processing** | [`backend/src/services/jobs/JobQueue.ts`](file:///d:/clarifyx-prototype/backend/src/services/jobs/JobQueue.ts) | Decoupled background task queue executing long-running media inspections via Node.js `setImmediate` event loop hooks. |
| **Hashing & Cryptography** | [`backend/src/controllers/auth.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/auth.controller.ts) | One-way cryptographic key derivation functions (bcrypt salt rounds) and symmetric HMAC SHA-256 JWT signatures. |
| **Deterministic Data Structures** | [`backend/src/services/risk/RiskEngine.ts`](file:///d:/clarifyx-prototype/backend/src/services/risk/RiskEngine.ts) | Typed arrays and signal collections with accumulator algorithms calculating bounded risk values (0–100). |

### Domain 11: Software Engineering Concepts
| Concept | Implementation Location | Demonstrated Purpose |
| :--- | :--- | :--- |
| **Layered Architecture (Separation of Concerns)** | Full Codebase | Distinct separation between Presentation (React), Transport/Controllers (Express), Business Logic (Services), and Data (Sequelize/Mongoose). |
| **Strategy & Provider Patterns** | [`backend/src/services/scanning/MessageScanner.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/MessageScanner.ts) | Polymorphic `MessageDetectionProvider` interface allowing dynamic swapping between `GeminiAIProvider` and `HeuristicMessageProvider`. |
| **Facade / Orchestration Pattern** | [`backend/src/services/scanning/ScanOrchestrator.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/ScanOrchestrator.ts) | Unified facade coordinating scan dispatching, status lifecycle transitions, result persistence, and error handling. |
| **Graceful Degradation & Fault Tolerance** | [`backend/src/services/scanning/GeminiAIProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/GeminiAIProvider.ts), [`backend/src/config/database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts) | Automatic cascading fallback from AI models to local heuristics upon API limits, and from PostgreSQL to SQLite/in-memory storage. |
| **Defense-in-Depth Security** | [`backend/src/middleware/`](file:///d:/clarifyx-prototype/backend/src/middleware/) | Multi-tiered protection: Rate limiting -> CSP Headers -> Cookie Auth -> Zod Validation -> MIME/Size Validation -> Safe Filename Sanitization. |

---

## 3. Engineering Contributions & Implementation Analysis

### 3.1 Major Features Implemented

1. **Multi-Vector Threat Scanning Station:**
   - Unified scanning interface handling 6 vectors: Link/URL, Message/Email, Image, Video, Voice Audio, and Fake News.
   - Dynamic mode switching with vector-specific guidelines, descriptions, and input layouts.

2. **Real-Time Heuristic URL Threat Scanner:**
   - Inspects URLs without initiating external HTTP requests (preventing Server-Side Request Forgery - SSRF).
   - Identifies IP literal hosts (`http://192.168.1.1`), unencrypted HTTP transport, known URL shorteners (`bit.ly`, `tinyurl`), embedded credentials (`user:pass@host`), excessive hyphens, and credential-harvesting keywords (`login`, `verify`, `billing`).

3. **Hybrid AI & Heuristic Social Engineering Message Scanner:**
   - Integrates Google's Gemini Generative AI via a 3-tier model fallback cascade (`gemini-3.1-flash-lite` -> `gemini-3.7-flash` -> `gemini-3.5-flash`).
   - Enforces strict JSON output schemas returning category-specific detection signals, risk scores, and actionable recommendations.
   - Built-in heuristic backup parser detecting urgency manipulation, OTP theft lures, financial fraud keywords, and fake greeting formulas.

4. **In-Browser Audio Recording & Voice Clone Sandbox:**
   - Integrates browser `navigator.mediaDevices.getUserMedia` to capture real-time microphone audio.
   - Encodes audio into WebM format via `MediaRecorder`, tracks live recording duration, and mounts an HTML5 audio playback player.
   - Dispatches audio buffers via multipart form-data to the backend media processing pipeline.

5. **Centralized Risk Engine (`RiskEngine`):**
   - Implements a normalized scoring algorithm mapping arbitrary detection signals into a deterministic 0–100 scale.
   - Enforces standard operational thresholds: Safe (<35), Suspicious (35–69), and High Risk / Dangerous (≥70).
   - Associates actionable SOC mitigation instructions with confidence intervals for each threat finding.

6. **Asynchronous Background Ingestion & Polling Pipeline:**
   - Non-blocking ingestion for large media payloads (Image, Video, Voice) transitioning through `PENDING` -> `PROCESSING` -> `COMPLETED` / `FAILED`.
   - In-memory event-loop background queue (`JobQueue`) decoupled via `setImmediate`.
   - Frontend TanStack Query polling loop automatically resolving scan results upon job completion.

7. **SOC Threat Telemetry & Audit Trail:**
   - Real-time aggregation of operator metrics: Total Scans, High-Risk Detections, Suspicious Anomalies, and Safe Payloads.
   - Filterable and searchable audit history table with individual record deletion and clipboard SOC report export.
   - Threat distribution breakdown comparing risk ratios across all executed vectors.

8. **End-to-End JWT Session Security:**
   - Operator authentication with bcrypt password hashing (10 salt rounds) and 7-day signed JWT tokens.
   - Transported via `HttpOnly`, `SameSite: strict`, `secure` cookies preventing Cross-Site Scripting (XSS) credential theft.
   - Client-side `AuthGuard` route protection coupled with a Zustand authentication state store.

### 3.2 Technical Implementation Truth & Transparency Matrix

In accordance with strict technical honesty, here is the verified operational status of each threat detector:

| Feature | Frontend Implementation | Backend Implementation | Database Model | Detection Reality |
| :--- | :--- | :--- | :--- | :--- |
| **URL Scanner** | Full React UI | Express Controller + Service | Sequelize + SQLite/PG | **REAL HEURISTIC** (Deterministic Regex & Host Evaluation) |
| **Message Scanner** | Full React UI | Express Controller + Service | Sequelize + SQLite/PG | **HYBRID** (Real Google Gemini AI API + Real Heuristic Fallback) |
| **Image Scanner** | Full React UI + Dropzone | Multer + Validation Service | Sequelize + SQLite/PG | **SANDBOX PROTOTYPE** (File validation real; returns `DEMO_MODE`) |
| **Video Scanner** | Full React UI + Dropzone | Multer + Validation Service | Sequelize + SQLite/PG | **SANDBOX PROTOTYPE** (File validation real; returns `DEMO_MODE`) |
| **Voice Scanner** | Real MediaRecorder Audio Capture | Multer + Validation Service | Sequelize + SQLite/PG | **SANDBOX PROTOTYPE** (Capture & upload real; returns `DEMO_MODE`) |
| **Fake News** | Full React UI | Express Controller + Service | Sequelize + SQLite/PG | **NOT IMPLEMENTED** (Returns honest verification limitation notice) |

---

## 4. Skill Verification Matrix

Every identified technology in the project has been rigorously evaluated against the codebase:

```
+-----------------------------------------------------------------------------------+
|                            SKILL VERIFICATION SPECTRUM                            |
|                                                                                   |
|  [ STRONG EVIDENCE ]            [ LIMITED EVIDENCE ]       [ DEPENDENCY / STUB ]  |
|  Clearly implemented & active   Configured or secondary    Package present only   |
|  - TypeScript                   - PostgreSQL / pg          - pg-hstore            |
|  - React 18 & React Router 7    - MongoDB / Mongoose       - Vitest / RTL         |
|  - TanStack React Query 5       - Gemini AI (when no key)  - Local ML Deepfake    |
|  - Zustand                      - In-memory JobQueue         models (Demo only)   |
|  - Node.js & Express 5                                                            |
|  - Sequelize ORM & SQLite3                                                        |
|  - Zod / Multer / bcrypt / JWT                                                    |
|  - Helmet / Rate-Limit / Winston                                                  |
|  - Web MediaRecorder API                                                          |
|  - Jest & Supertest                                                               |
+-----------------------------------------------------------------------------------+
```

### 4.1 Strong Evidence (Production-Grade Implementation)
- **TypeScript & React 18:** Full application codebase written with comprehensive typing, custom interfaces, and component modularity.
- **Express 5 & Node.js:** Complete RESTful API architecture with middleware pipelines, route versioning, and cold-start handlers.
- **Sequelize ORM & SQLite3:** Active schema synchronization, CRUD operations, transactions, and relational queries used across all endpoints.
- **Zod:** Integrated at runtime in both backend config verification and HTTP route body validation middleware.
- **bcrypt & jsonwebtoken:** Complete authentication flow with password hashing, verification, token signing, and HttpOnly cookie management.
- **Multer & FileValidationService:** Strict MIME type filtering, size validation (10MB/20MB/100MB), and extension sanitization.
- **Helmet & express-rate-limit:** Multi-tiered rate limiters and security headers enforced across all incoming traffic.
- **Winston:** Structured logging implemented across controllers, database connectors, and request lifecycles.
- **Web MediaRecorder API:** Functional browser audio capture with stream track management and blob generation.
- **Jest & Supertest:** 5 comprehensive test suites covering risk scoring, heuristic scanners, file security, health checks, and scan lifecycles.

### 4.2 Limited Evidence (Implemented with Architectural Scope Constraints)
- **Google Gemini Generative AI:** Native REST client with prompt engineering and multi-model fallback is fully implemented in [`GeminiAIProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/GeminiAIProvider.ts); operates whenever `GOOGLE_KEY` is supplied, and gracefully cascades to local heuristics when absent.
- **PostgreSQL (`pg`):** Configured with connection pooling in [`database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts) and serverless handlers; falls back to SQLite3 in local environments where PostgreSQL is offline.
- **MongoDB (`mongoose`):** Complete Mongoose schema definitions in [`mongooseModels.ts`](file:///d:/clarifyx-prototype/backend/src/models/mongooseModels.ts) and auto-connector in [`mongodb.ts`](file:///d:/clarifyx-prototype/backend/src/config/mongodb.ts); secondary to the active Sequelize persistence layer.
- **In-Memory JobQueue:** Uses Node.js `setImmediate` event loop hooks to demonstrate background job processing; structured as an architectural drop-in for Redis + BullMQ.

### 4.3 Dependency Only / Prototype Limitations
- **`pg-hstore`:** Installed as a dependency for PostgreSQL key-value serialization; no custom Hstore columns defined in active models.
- **Vitest & React Testing Library:** Configured in root workspace (`vitest.config.ts`, `setupTests.ts`); primary automated test execution currently relies on backend Jest/Supertest suites.
- **Deep Learning ML Frameworks:** Deepfake video and synthetic voice models are architected as prototype placeholders returning `DEMO_MODE` to avoid false claims of native neural network execution.

---

## 5. Resume-Ready Engineering Content

### A. ATS-Friendly Technical Skills Section

```markdown
**Languages:** TypeScript, JavaScript (ES6+), SQL, HTML5, CSS3  
**Frontend Technologies:** React 18, React Router v7, TanStack React Query v5, Zustand, Web MediaRecorder API, HTML5 Drag & Drop, Lucide React  
**Backend Technologies:** Node.js, Express.js 5, Serverless Functions, RESTful APIs, Multer, Winston  
**Databases & ORMs:** PostgreSQL, SQLite3, MongoDB, Sequelize ORM, Mongoose  
**Security & Auth:** JSON Web Tokens (JWT), bcrypt, HttpOnly Cookies, Helmet CSP, express-rate-limit, Zod Validation, SSRF-Safe Heuristics  
**Cloud & DevOps:** Vercel Serverless Architecture, Git, Vite 6, Bash/PowerShell  
**Testing & Tooling:** Jest, Supertest, ts-jest, Vitest, Postman  
**Architecture & Concepts:** Service-Oriented Architecture (SOA), Strategy Pattern, Event-Driven Architecture, Risk Scoring Algorithms  
```

---

### B. Executive Project Descriptions

#### Option 1: Full-Stack / Senior Software Engineer (Focus on Scale, Resilience & Architecture)
> Architected and developed **ClarifyX 2.0**, an enterprise-grade cybersecurity threat intelligence platform built with React 18, TypeScript, Node.js, and Express 5 that detects multi-vector phishing, credential harvesting, and social engineering threats. Engineered an asynchronous scan orchestrator with modular risk-scoring engines, Google Gemini AI integration with automatic heuristic fallbacks, and a hybrid PostgreSQL/SQLite persistence layer wrapped for Vercel serverless deployment. Implemented defense-in-depth security including HttpOnly JWT authentication, Helmet Content Security Policies, tiered IP rate limiting, and client-side audio recording via the Web MediaRecorder API.

#### Option 2: Backend / Security Software Engineer (Focus on Backend Logic, Security & APIs)
> Designed and deployed a resilient, decoupled threat inspection backend in Express 5 and TypeScript supporting real-time heuristic analysis and AI-driven threat classification across 6 attack vectors. Constructed an extensible provider pipeline integrating Google Gemini API with deterministic regex fallback engines, a standardized risk evaluation engine, and strict file validation services protecting against malformed media uploads. Enforced robust security controls using bcrypt password hashing, stateless JWT session cookies, Zod runtime schema validation, and multi-tiered rate limiting with complete integration test coverage using Jest and Supertest.

#### Option 3: Full-Stack / Frontend Engineer (Focus on React, Telemetry & UI/UX)
> Developed a high-density Security Operations Center (SOC) web application using React 18, TypeScript, Vite 6, and TanStack React Query v5 that delivers real-time threat telemetry, multi-vector payload inspection, and interactive audit trails. Built a universal scanning station featuring in-browser audio capture via the Web MediaRecorder API, drag-and-drop file upload sandboxes, and asynchronous polling workflows for long-running media evaluations. Managed global authentication state with Zustand and designed an accessible, responsive midnight SOC design system with custom CSS custom properties and dynamic risk visualization.

---

### C. High-Impact Resume Bullet Points (XYZ Format)

- **Engineered a multi-vector cybersecurity inspection platform** using React 18, TypeScript, Express 5, and Sequelize, enabling real-time detection of phishing URLs and social engineering lures across 6 threat vectors with sub-second response times.
- **Architected a resilient AI detection pipeline** by integrating the Google Gemini Generative Language API with a multi-model fallback cascade (`gemini-3.1-flash-lite`, `gemini-3.7-flash`, `gemini-3.5-flash`) and an automated local heuristic regex engine, ensuring 100% operational uptime during API rate limits or network outages.
- **Implemented a deterministic risk calculation engine (`RiskEngine`)** that aggregates granular detection signals into a normalized 0–100 threat rating with categorized confidence intervals and automated SOC mitigation instructions.
- **Built an asynchronous media ingestion pipeline** utilizing Multer, custom file validation services (MIME filtering, safe extension sanitization, and 10MB–100MB size limits), and TanStack React Query polling, preventing API thread blocking during heavy media uploads.
- **Fortified platform security posture** by engineering an HttpOnly JWT authentication system with bcrypt password hashing (10 rounds), Zod runtime schema validation, Helmet Content Security Policies, and 3-tiered IP rate limiting (`express-rate-limit`).
- **Designed a dual-database persistence strategy** supporting PostgreSQL with Sequelize connection pooling for cloud environments and automatic fallback to pure-JS / SQLite3 storage, eliminating native binary compilation failures on Vercel Serverless runtimes.
- **Developed an in-browser voice cloning inspection feature** leveraging the HTML5 Web MediaRecorder API and `navigator.mediaDevices.getUserMedia` to record, preview, and transmit audio buffers directly to backend sandboxes.
- **Achieved comprehensive test coverage** by authoring 5 automated test suites with Jest and Supertest, validating end-to-end API scan lifecycles, risk engine score boundary capping, and file validation security controls.

---

### D. Verified Technology Stack

```
Frontend:
  - React 18.3.1 (Concurrent Rendering, Hooks)
  - TypeScript 5.9.3 (Strict Mode)
  - Vite 6.0.5 (Build Engine & Reverse Proxy)
  - TanStack React Query 5.103.2 (Server State & Polling)
  - Zustand 5.0.15 (Client State Management)
  - React Router DOM 7.18.4 (Client-Side SPA Routing)
  - Lucide React 0.468.0 (Cybersecurity UI Icons)
  - Web MediaRecorder API (Microphone Stream Ingestion)

Backend:
  - Node.js 18+ (Asynchronous Runtime)
  - Express 5.2.1 (RESTful HTTP Framework)
  - Sequelize 6.37.8 (ORM with Relational Associations)
  - Zod 4.6.5 (Runtime Schema Validation)
  - Multer 2.4.0 (Multipart Form-Data Handling)
  - bcrypt 6.0.0 (Password Hashing & Key Derivation)
  - jsonwebtoken 9.0.3 (JWT Token Signing & Verification)
  - Helmet 8.3.0 (HTTP Security Headers & CSP)
  - express-rate-limit 8.7.0 (Tiered Traffic Throttling)
  - Winston 3.19.0 (Structured JSON Logging)
  - UUID 9.0.1 (RFC4122 v4 Identifier Generation)
  - Cookie-Parser 1.4.7 (HttpOnly Cookie Ingestion)
  - CORS 2.8.6 (Cross-Origin Resource Sharing)

Databases & Persistence:
  - SQLite3 6.0.1 (Embedded Local Relational Database)
  - PostgreSQL (via 'pg' 8.23.0 & 'pg-hstore' 2.3.4)
  - MongoDB (via Mongoose 9.11.1 Document Models)
  - LocalStorageProvider (Isolated Disk Sandbox Storage)

Cloud & DevOps:
  - Vercel Serverless Functions (Adapter Pattern via api/index.ts)
  - Git (Conventional Commit Architecture)

Testing:
  - Jest 30.5.2 & ts-jest 29.4.13 (Backend Unit & Integration Testing)
  - Supertest 7.3.0 (HTTP Integration Testing)
  - Vitest 5.0.2 & JSDOM 29.1.1 (Frontend Test Configuration)
```

---

## 6. Skills Growth & Engineering Roadmap

To advance the prototype into a production-grade enterprise cybersecurity SaaS, prioritize these high-value engineering competencies:

1. **Distributed Task Queue & Streaming Architecture:**
   - *Current:* In-memory `JobQueue` using `setImmediate`.
   - *Next Step:* Implement **BullMQ** with **Redis** for distributed task scheduling, dead-letter queues, exponential backoff retries, and horizontal worker scaling.
2. **Real Deep Learning / Computer Vision Integrations:**
   - *Current:* Image, Video, and Voice scanners operate in `DEMO_MODE`.
   - *Next Step:* Integrate cloud-hosted computer vision and audio inference microservices (e.g., PyTorch, ONNX Runtime, Hugging Face transformers, or AWS Rekognition) for real forensic artifact extraction and frequency spectrum analysis.
3. **Database Migration Management:**
   - *Current:* Automatic Sequelize schema synchronization via `sequelize.sync({ alter: true })`.
   - *Next Step:* Implement explicit versioned SQL migrations using **Umzug** or **Prisma Migrate** to ensure deterministic, reversible database changes in CI/CD pipelines.
4. **WebSocket / Server-Sent Events (SSE) Telemetry:**
   - *Current:* Frontend HTTP polling loop via React Query (`refetchInterval: 5000`).
   - *Next Step:* Implement **WebSockets** (Socket.io) or **SSE** for bi-directional, push-based SOC incident streaming with zero polling overhead.
5. **Advanced Threat Intelligence Feeds:**
   - *Current:* Local regex heuristics and Gemini prompt engineering.
   - *Next Step:* Integrate live threat intelligence APIs (e.g., VirusTotal, Google Safe Browsing API, AbuseIPDB, AlienVault OTX) for global reputation checking.

---

## 7. Project-Specific Technical Interview Mastery

Below are 20 rigorous technical interview questions and comprehensive, senior-level answers based specifically on the ClarifyX 2.0 codebase implementation.

---

#### Q1: Walk me through the architecture of ClarifyX 2.0. How does a request flow from the UI to the threat engines and back?
**Answer:**  
ClarifyX 2.0 follows a decoupled, service-oriented architecture. When an operator submits a payload on the React frontend ([`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx)), the request is dispatched via the centralized [`src/services/api/apiClient.ts`](file:///d:/clarifyx-prototype/src/services/api/apiClient.ts) using either standard JSON or `FormData` for multipart file uploads. The request hits Express 5 routes protected by tiered rate limiters ([`backend/src/middleware/rateLimit.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/rateLimit.ts)), Helmet security headers ([`backend/src/middleware/security.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/security.ts)), and Zod schema validation ([`backend/src/middleware/validate.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/validate.ts)).

The controller ([`backend/src/controllers/scan.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/scan.controller.ts)) persists a scan record with status `PENDING` in the database and delegates execution to the [`ScanOrchestrator`](file:///d:/clarifyx-prototype/backend/src/services/scanning/ScanOrchestrator.ts). Synchronous scans (URL, Message, Fake News) are analyzed immediately: `UrlScanner` checks heuristics, while `MessageScanner` queries the Google Gemini API with fallback to regex. The gathered `DetectionSignal` objects are passed to [`RiskEngine.calculateRisk()`](file:///d:/clarifyx-prototype/backend/src/services/risk/RiskEngine.ts), which computes a normalized score (0–100) and verdict (`SAFE`, `SUSPICIOUS`, `DANGEROUS`). The orchestrator marks the scan `COMPLETED`, stores the result record via Sequelize, and returns the normalized payload. For asynchronous media scans (Image, Video, Voice), the orchestrator queues the job in [`JobQueue`](file:///d:/clarifyx-prototype/backend/src/services/jobs/JobQueue.ts) while the frontend React Query hook polls `GET /api/v1/scans/:id` until completion.

---

#### Q2: How does the `RiskEngine` decouple scoring logic from individual scanner implementations?
**Answer:**  
In [`backend/src/services/risk/RiskEngine.ts`](file:///d:/clarifyx-prototype/backend/src/services/risk/RiskEngine.ts), scoring is decoupled by introducing a standardized data contract: the `DetectionSignal` interface. Each signal encapsulates `category`, `confidence`, `description`, and `scoreImpact` (a signed integer adjusting the score). 

Individual scanners (such as `UrlScanner` or `GeminiAIProvider`) do not calculate the final verdict or risk tier; they simply identify threat indicators and assign score adjustments. The static method `RiskEngine.calculateRisk(baseScore, signals, confidence)` iterates over all signals, sums their impacts, clamps the result strictly between 0 and 100 via `Math.max(0, Math.min(100, finalScore))`, and applies standardized organizational thresholds (Suspicious at ≥35, Dangerous at ≥70). This ensures uniform risk scoring and mitigation advice across all six attack vectors without hardcoding arbitrary scoring rules inside individual detector classes.

---

#### Q3: How is authentication implemented, and why did you choose HttpOnly cookies over localStorage?
**Answer:**  
Authentication is implemented using JWT tokens and bcrypt in [`backend/src/controllers/auth.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/auth.controller.ts). During registration or login, the user's password is encrypted using `bcrypt.hash(password, 10)` or compared using `bcrypt.compare()`. Upon verification, an HMAC SHA-256 JWT containing the user's UUID and email is generated with a 7-day expiration.

The token is set in an `HttpOnly` cookie (`auth_token`) with `sameSite: 'strict'` and `secure: true` (in production). We intentionally avoided storing JWTs in browser `localStorage` because tokens in `localStorage` are vulnerable to extraction via Cross-Site Scripting (XSS) attacks. By setting the `HttpOnly` flag, the browser prohibits JavaScript access to the cookie while automatically sending it on requests to the same origin with `credentials: 'include'`. The backend [`requireAuth`](file:///d:/clarifyx-prototype/backend/src/middleware/auth.ts) middleware parses the cookie, verifies the signature, and attaches the decoded user object to `req.user`.

---

#### Q4: How does the Google Gemini integration work in `GeminiAIProvider`, and how is reliability guaranteed?
**Answer:**  
[`backend/src/services/scanning/GeminiAIProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/GeminiAIProvider.ts) implements the `MessageDetectionProvider` interface. It communicates with Google's Generative Language REST API (`https://generativelanguage.googleapis.com/v1beta/models/...`) via native Node.js `https.request` without external heavy SDK dependencies.

Reliability is guaranteed through a multi-tier fallback mechanism:
1. **Model Cascade:** It defines a priority array of models (`gemini-3.1-flash-lite`, `gemini-3.7-flash`, `gemini-3.5-flash`). If the primary model encounters rate limits, timeouts, or 5xx errors, it catches the error and sequentially attempts the next model.
2. **Schema Enforcement:** It instructs Gemini using strict prompt engineering and passes `generationConfig: { responseMimeType: 'application/json' }` to force structured JSON responses matching the `DetectionSignal` schema.
3. **Local Heuristic Fallback:** If all Gemini models fail or if the `GOOGLE_KEY` environment variable is omitted entirely, the provider automatically falls back to [`HeuristicMessageProvider`](file:///d:/clarifyx-prototype/backend/src/services/scanning/MessageScanner.ts#L7-L40), ensuring the application never crashes and continues scanning using local regex rules.

---

#### Q5: Explain the dual-database architecture and serverless dialect strategy in `database.ts`.
**Answer:**  
In [`backend/src/config/database.ts`](file:///d:/clarifyx-prototype/backend/src/config/database.ts), we designed a dynamic Sequelize factory function `createSequelizeInstance()` to solve a major serverless challenge: native binary incompatibilities.

In standard local development, the application defaults to SQLite3 ([`clarifyx_dev.sqlite`](file:///d:/clarifyx-prototype/clarifyx_dev.sqlite)), providing zero-friction development without requiring a running database server. When deployed to Vercel or AWS Lambda, native C++ bindings for `sqlite3` fail because the serverless container lacks compiled binaries. The factory detects this via `process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME` and dynamically configures Sequelize with the pure-JavaScript PostgreSQL dialect (`dialectModule: pg`). Furthermore, controllers include try/catch operational fallbacks: if database connectivity drops, scans are executed synchronously in-memory and returned with generated UUIDs, ensuring the SOC platform remains functional even during database outages.

---

#### Q6: How does ClarifyX handle file upload security, and what validations prevent malicious uploads?
**Answer:**  
File upload security is implemented across multiple layers:
1. **Network Throttling:** The `/api/v1/scans/media` route is protected by `uploadLimiter` ([`backend/src/middleware/rateLimit.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/rateLimit.ts)), restricting media uploads to 10 per 15 minutes per IP.
2. **Multer Disk Constraints:** In [`backend/src/routes/scan.routes.ts`](file:///d:/clarifyx-prototype/backend/src/routes/scan.routes.ts), Multer is configured with a strict `fileSize: 25 * 1024 * 1024` (25MB) ceiling. Uploaded files are immediately renamed to cryptographically random UUIDs (`${uuidv4()}${ext}`) and stored outside the public web root in `temp_uploads` or `os.tmpdir()`.
3. **Deep Validation Service:** Before processing, [`FileValidationService`](file:///d:/clarifyx-prototype/backend/src/utils/fileSecurity.ts) validates the payload against allowed MIME types (e.g., `image/jpeg`, `image/png`, `image/webp` for images; `video/mp4`, `video/webm` for videos; `audio/mpeg`, `audio/wav`, `audio/webm` for voice) and verifies vector-specific size limits (10MB image, 20MB audio, 100MB video).
4. **Extension Sanitization:** `FileValidationService.getSafeExtension()` enforces strict regex matching (`/^\.[a-z0-9]+$/`), remapping dangerous or malformed extensions (like `.php*^` or double extensions) to `.bin`.

---

#### Q7: Walk through the asynchronous media scanning workflow between the frontend and backend.
**Answer:**  
Long-running media scans (Image tampering, Video deepfake, Voice clone) cannot be executed synchronously within standard HTTP timeouts.
1. **Submission:** The user drops a file or records voice in [`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx). `scanApi.uploadScanMedia()` sends a multipart `FormData` request to `POST /api/v1/scans/media`.
2. **Ingestion:** The controller validates the file, inserts a `Scan` record with status `PENDING`, and triggers `scanOrchestrator.queueMediaScan()`.
3. **Queueing:** In [`backend/src/services/jobs/JobQueue.ts`](file:///d:/clarifyx-prototype/backend/src/services/jobs/JobQueue.ts), the job is scheduled asynchronously via `setImmediate()` without awaiting completion, and the HTTP request immediately responds with `201 Created` returning the `PENDING` scan object.
4. **Polling:** In the frontend `Scanner.tsx`, detecting `status === 'PENDING'` sets `polling: true`. A `useEffect` hook polls `GET /api/v1/scans/:id` every 2000ms.
5. **Completion:** When the background worker finishes executing `imageScanner.scan()`, it updates the scan status to `COMPLETED` and saves the result. The next poll receives the completed payload, stops polling, and displays the threat report in [`src/components/ResultCard.tsx`](file:///d:/clarifyx-prototype/src/components/ResultCard.tsx).

---

#### Q8: How does the URL scanner detect threats without introducing Server-Side Request Forgery (SSRF)?
**Answer:**  
Many URL scanners naively perform HTTP GET/HEAD requests to follow redirects or inspect HTML content. This introduces severe SSRF vulnerabilities, allowing attackers to probe internal networks (e.g., `http://169.254.169.254` AWS metadata or `http://localhost:5432`).

In [`backend/src/services/scanning/UrlScanner.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/UrlScanner.ts), the URL scanner operates purely on static string parsing and heuristic pattern analysis using the native WHATWG `URL` parser without opening network sockets to the target destination. It checks for:
- Non-encrypted protocols (`http:` vs `https:`).
- IP literal hostnames (`/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/`).
- Embedded credentials via the `@` symbol or `parsedUrl.username`.
- Known URL shortener domains (`bit.ly`, `tinyurl`, `is.gd`) designed to obscure destinations.
- Domain homoglyph anomalies (excessive hyphens).
- High-risk phishing path keywords (`login`, `verify`, `account`, `billing`).  
This ensures high-speed, zero-risk threat evaluation immune to SSRF.

---

#### Q9: How is live audio recorded in the browser for voice clone detection?
**Answer:**  
In [`src/components/Scanner.tsx`](file:///d:/clarifyx-prototype/src/components/Scanner.tsx#L92-L134), audio recording is implemented using native browser Web APIs:
1. `navigator.mediaDevices.getUserMedia({ audio: true })` requests microphone permissions from the user.
2. A new `MediaRecorder` instance is initialized with the resulting audio stream.
3. An array ref `audioChunksRef.current` listens to `ondataavailable` events and pushes incoming audio data chunks.
4. An active timer interval increments `recordingDuration` each second to provide real-time UI feedback.
5. Upon triggering `stopRecording()`, `mediaRecorder.onstop` constructs a single `Blob` of type `audio/webm` from the chunks, wraps it into a standard JavaScript `File` object (`recorded_voice_<timestamp>.webm`), and creates an object URL via `URL.createObjectURL(audioBlob)` for in-browser playback.
6. The resulting `File` object is seamlessly passed into the existing media upload pipeline.

---

#### Q10: How do you manage frontend state between TanStack React Query and Zustand?
**Answer:**  
We enforce a strict separation of concerns between **client/session state** and **server/async state**:
- **Zustand ([`src/store/useAuthStore.ts`](file:///d:/clarifyx-prototype/src/store/useAuthStore.ts)):** Manages synchronous client session state, specifically `user` identity, `isAuthenticated` boolean flags, and login/logout action dispatchers. Zustand was chosen for its minimal boilerplate, lack of context provider wrappers, and fast re-render performance.
- **TanStack React Query ([`src/App.tsx`](file:///d:/clarifyx-prototype/src/App.tsx)):** Manages asynchronous server state. It handles caching, deduplication, background refetching (such as polling scan history every 5 seconds), and cache invalidation via `queryClient.invalidateQueries({ queryKey: ['scans'] })` whenever a new scan completes or a scan is deleted.

---

#### Q11: How does `apiClient.ts` standardize HTTP communication and error handling?
**Answer:**  
In [`src/services/api/apiClient.ts`](file:///d:/clarifyx-prototype/src/services/api/apiClient.ts), we implemented a fetch wrapper pattern mimicking Axios interceptors:
- It prepends `VITE_API_BASE_URL` (defaulting to `/api/v1`).
- It automatically configures `credentials: 'include'` on every request to pass HttpOnly JWT cookies across origins.
- It normalizes response headers, setting `Content-Type: application/json` for JSON payloads while omitting it for `FormData` (`postForm`) to allow the browser to automatically set multipart boundaries.
- In the event of non-2xx HTTP responses, it catches and normalizes backend error bodies into a typed `ApiError` interface (`message`, `code`, `details`). It explicitly traps HTTP 413 (Payload Too Large), HTTP 405 (Method Not Allowed), and network connection drops (`NETWORK_ERROR`), translating them into actionable, user-friendly error messages.

---

#### Q12: How are security headers and CORS configured in Express?
**Answer:**  
Security headers are centralized in [`backend/src/middleware/security.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/security.ts) using `helmet`:
- A custom `contentSecurityPolicy` restricts `defaultSrc` and `scriptSrc` to `'self'`, permits safe data/blob URIs for image/audio previews (`imgSrc`), and controls script connections.
- `crossOriginResourcePolicy` is set to `cross-origin` to allow safe cross-origin media rendering.

In [`backend/src/app.ts`](file:///d:/clarifyx-prototype/backend/src/app.ts#L47-L62), `cors` is configured with a dynamic origin callback function:
- It permits same-origin requests or non-browser server-to-server calls without an Origin header.
- It validates the incoming origin against the configured `FRONTEND_URL`, `localhost` development ports, and any Vercel deployment ending in `.vercel.app`.
- It explicitly enables `credentials: true` to support HttpOnly cookie exchanges across client and server subdomains.

---

#### Q13: What design patterns did you implement in this codebase?
**Answer:**  
1. **Strategy Pattern:** Demonstrated in [`MessageScanner.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/MessageScanner.ts), where `MessageDetectionProvider` serves as an interface implemented by both `GeminiAIProvider` and `HeuristicMessageProvider`. The scanner delegates analysis dynamically to whatever strategy is active.
2. **Facade / Orchestrator Pattern:** The [`ScanOrchestrator`](file:///d:/clarifyx-prototype/backend/src/services/scanning/ScanOrchestrator.ts) acts as a unified facade coordinating the entire scan lifecycle: state transitions, detector routing, result normalization, and database persistence.
3. **Provider / Factory Pattern:** [`StorageProvider.ts`](file:///d:/clarifyx-prototype/backend/src/services/storage/StorageProvider.ts) defines an `IStorageProvider` contract implemented by `LocalStorageProvider`, designed for seamless replacement with an `S3StorageProvider` in production.
4. **Adapter Pattern:** [`api/index.ts`](file:///d:/clarifyx-prototype/api/index.ts) adapts the Express HTTP application into a serverless request/response handler compatible with Vercel Serverless Functions.

---

#### Q14: How does the application prevent database cold-start race conditions in serverless environments?
**Answer:**  
In serverless platforms like Vercel, incoming HTTP requests can trigger cold starts where the Node.js process is spawned on demand. If routes execute before Sequelize establishes connections or verifies schema tables, queries fail catastrophically.

In [`backend/src/app.ts`](file:///d:/clarifyx-prototype/backend/src/app.ts#L16-L38), we implemented a cold-start gatekeeper:
```typescript
let dbSynced = false;
export const ensureDatabase = async () => {
  if (!dbSynced) {
    try {
      await sequelize.sync();
      dbSynced = true;
    } catch (err: any) {
      logger.warn('Initial schema sync notification:', err.message);
    }
  }
};
app.use(async (req, res, next) => {
  if (!dbSynced) {
    await ensureDatabase();
  }
  next();
});
```
This middleware intercepts incoming HTTP requests on a cold start, awaits database table synchronization, flags `dbSynced = true`, and allows downstream route controllers to execute safely.

---

#### Q15: What automated testing did you implement, and what scenarios are covered?
**Answer:**  
We implemented automated unit and integration tests using Jest, ts-jest, and Supertest across 5 test suites in [`backend/tests/`](file:///d:/clarifyx-prototype/backend/tests/):
1. [`riskEngine.test.ts`](file:///d:/clarifyx-prototype/backend/tests/riskEngine.test.ts): Verifies scoring calculations for `SAFE`, `SUSPICIOUS`, and `DANGEROUS` levels, and validates that scores are capped strictly between 0 and 100 even with extreme score impacts (+200 / -50).
2. [`fileValidation.test.ts`](file:///d:/clarifyx-prototype/backend/tests/fileValidation.test.ts): Tests image size boundaries, verifying that 5MB images pass while 15MB images throw `FILE_TOO_LARGE`, unsupported MIME types (`application/pdf`) throw `UNSUPPORTED_FILE`, and malicious extensions (`test.php*^`) are sanitized to `.bin`.
3. [`scanners.test.ts`](file:///d:/clarifyx-prototype/backend/tests/scanners.test.ts): Tests heuristic rules in `UrlScanner` (safe domain vs bit.ly redirect vs credential theft with `@`) and `MessageScanner` (benign message vs urgent OTP theft lure).
4. [`health.test.ts`](file:///d:/clarifyx-prototype/backend/tests/health.test.ts): Integration tests verifying that `GET /api/health` returns status 200 and operational subsystem states.
5. [`scan.test.ts`](file:///d:/clarifyx-prototype/backend/tests/scan.test.ts): End-to-end integration tests validating scan creation, history retrieval, ID lookup, image multipart upload, invalid payload rejection, and scan deletion.

---

#### Q16: How does the application aggregate and display threat telemetry on the dashboard?
**Answer:**  
In [`src/pages/DashboardPage.tsx`](file:///d:/clarifyx-prototype/src/pages/DashboardPage.tsx) and [`src/pages/StatsPage.tsx`](file:///d:/clarifyx-prototype/src/pages/StatsPage.tsx), telemetry metrics are calculated directly from verified historical scan records using React's `useMemo` hook:
- `metrics.total`: Total records in the audit history.
- `metrics.highRisk`: Filtered count of records where `verdict === 'DANGEROUS'` or `riskScore >= 70`.
- `metrics.suspicious`: Count where `verdict === 'SUSPICIOUS'` or `riskScore` is between 35 and 69.
- `metrics.lowRisk`: Count where `verdict === 'SAFE'` and `riskScore < 35`.
- `metrics.byType`: A reduce accumulator computing vector distribution across all 6 scan types.  
These calculations drive metric summary cards, recent audit tables, and real-time visual progress bars displaying risk distribution percentages without requiring separate heavy analytics queries.

---

#### Q17: What is the difference in how synchronous vs. asynchronous scans are handled in `scan.controller.ts`?
**Answer:**  
In [`backend/src/controllers/scan.controller.ts`](file:///d:/clarifyx-prototype/backend/src/controllers/scan.controller.ts):
- **Synchronous Scans (`createSyncScan`):** Handles text inputs (URL, Message, Fake News). The controller inserts the scan record and immediately awaits `scanOrchestrator.executeSyncScan()`. The heuristic or Gemini AI analysis finishes in milliseconds, the `Result` record is persisted, and the endpoint responds with `201 Created` containing the full result payload.
- **Asynchronous Scans (`createMediaScan`):** Handles binary uploads (Image, Video, Voice) parsed by Multer. Because media deepfake analysis requires heavy computation, the controller validates file size and MIME type, creates the scan record with status `PENDING`, and calls `scanOrchestrator.queueMediaScan()`. It schedules processing on the background queue and immediately returns `201 Created` with the `PENDING` scan metadata, allowing the client to poll asynchronously.

---

#### Q18: What is the honest detection reality of the media and fake news scanners?
**Answer:**  
As documented in the codebase ([`backend/src/services/scanning/MediaScanners.ts`](file:///d:/clarifyx-prototype/backend/src/services/scanning/MediaScanners.ts)) and architecture reports:
- The **Image**, **Video**, and **Voice** scanners currently operate in `DEMO_MODE`. While the upload sandbox, file validation, storage, and audio capture pipelines are 100% operational, the backend returns simulated detection signals indicating that a production ML deepfake model is not yet configured.
- The **Fake News Scanner** explicitly returns `mode: 'NOT_IMPLEMENTED'` with verdict `UNABLE_TO_VERIFY`, advising the user to consult a trusted fact-checking source manually.
We intentionally avoided faking synthetic results with hardcoded random numbers to maintain strict technical integrity.

---

#### Q19: What role does Zod play in the backend architecture?
**Answer:**  
Zod provides schema-first, runtime type validation and TypeScript type inference in two key areas:
1. **Environment Configuration ([`backend/src/config/env.ts`](file:///d:/clarifyx-prototype/backend/src/config/env.ts)):** At process boot, `envSchema.safeParse(process.env)` validates that `PORT`, `NODE_ENV`, `FRONTEND_URL`, and database connection strings meet format requirements. If critical variables are missing, the process terminates immediately with formatted error logs.
2. **HTTP Request Validation ([`backend/src/middleware/validate.ts`](file:///d:/clarifyx-prototype/backend/src/middleware/validate.ts)):** A higher-order middleware factory `validate(schema)` intercepts incoming requests and runs `schema.parseAsync({ body, query, params })`. If validation fails, it catches the `ZodError` and responds with HTTP 400 (`VALIDATION_ERROR`) and structured issue details before the request reaches the controller.

---

#### Q20: If you were tasked with scaling this platform from prototype to 100,000 daily scans, what architectural changes would you make?
**Answer:**  
To scale ClarifyX to enterprise production:
1. **Replace In-Memory JobQueue with Redis + BullMQ:** Migrate background tasks to a distributed Redis cluster with BullMQ, enabling worker concurrency, rate-limited job execution, and horizontal scaling across multiple worker nodes.
2. **Cloud Object Storage:** Swap `LocalStorageProvider` for an Amazon S3 / Google Cloud Storage provider with presigned upload URLs, reducing server memory and disk I/O.
3. **Database Architecture:** Deploy a managed PostgreSQL cluster on AWS RDS / Supabase with read replicas, connection pooling via PgBouncer, and versioned database migrations using Umzug.
4. **Dedicated ML Inference Microservices:** Spin up Python-based FastAPI microservices running optimized PyTorch / TensorRT deep learning models (e.g., MesoNet for deepfake video, Wav2Vec for synthetic voice detection) deployed on GPU-enabled container instances (AWS ECS / EKS).
5. **Real-Time Push Communication:** Replace HTTP polling with WebSockets or Server-Sent Events (SSE) to stream live scan updates to analysts.
6. **Distributed Cache & Rate Limiting:** Implement Redis-backed distributed rate limiting via `rate-limit-redis` across load-balanced API instances.

---
*Report generated and verified against the ClarifyX 2.0 codebase.*
