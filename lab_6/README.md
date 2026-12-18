# Лабораторна робота №6 — Спостережуваність

## Мета роботи

Інтегрувати OpenTelemetry в User Service та Expense Service, налаштувати наскрізне трасування HTTP і gRPC-запитів, збір метрик та кореляційне JSON-логування.

## Архітектура

З попередньої лабораторної залишив два мікросервіси, дві незалежні бази PostgreSQL, REST, JSON-RPC 2.0, gRPC та перевірку JWT. Для шостої роботи додав стек моніторингу.

```mermaid
flowchart LR
    Client -->|REST / JSON-RPC| Expense[Expense Service]
    Expense -->|gRPC / traceparent| User[User Service]
    Expense --> EDB[(Expense DB)]
    User --> UDB[(User DB)]
    Expense -->|OTLP gRPC| Collector[OTel Collector]
    User -->|OTLP gRPC| Collector
    Collector -->|OTLP| Jaeger
    Prometheus -->|scrape :8889| Collector
    Grafana -->|PromQL| Prometheus
```

## Реалізація

- `src/telemetry.js` у кожному сервісі — ініціалізація SDK OpenTelemetry для Node.js, експорт трас і метрик через OTLP gRPC. Ініціалізація виконується до завантаження Express, gRPC та PostgreSQL.
- HTTP та gRPC інструментуються автоматично. gRPC instrumentation додає W3C Trace Context до metadata і відновлює його на сервері. У User Service interceptor також відновлює контекст перед перевіркою JWT та створює span `grpc.authorize`.
- PostgreSQL інструментується через `@opentelemetry/instrumentation-pg`.
- HTTP middleware повертає `X-Trace-Id` у відповіді, записує кількість та тривалість запитів.
- Логи сервісів формуються у JSON з полями `timestamp`, `level`, `service`, `message`, `trace_id`, `span_id`. Для логів поза запитом ID дорівнюють `0`. JWT та паролі не записуються в логи.
- Collector обробляє OTLP та передає трасування в Jaeger. Метрики доступні Prometheus для scrape. Замість застарілого Jaeger exporter використано OTLP.
- Grafana автоматично завантажує джерело даних Prometheus та JSON-дашборд `observability.json` через provisioning.

## Метрики

| Метрика OpenTelemetry | Тип | Призначення |
|---|---|---|
| `app_http_requests` | Counter | Кількість HTTP-запитів за методом, маршрутом, статусом і сервісом |
| `app_http_duration` | Histogram (s) | Тривалість HTTP-запитів |
| `app_users_registered` | Counter | Кількість успішних реєстрацій |
| `app_expense_records_created` | Counter | Кількість створених витрат через REST і JSON-RPC |

Лічильник витрат збільшується після успішного завершення транзакції, тому невдалі операції не враховуються. Для запитів Prometheus використовуються суфікси `_total` для лічильників та `_seconds_bucket` для гістограми.

## Інструкція з запуску

Потрібні Docker, Docker Compose, Node.js 22 та npm.

```bash
cd lab_6
```

Створити `.env` за шаблоном `.env.example` (якщо файл уже є, не перезаписувати).

PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Вказати власні паролі для PostgreSQL і Grafana. Для JWT згенерувати ключ із 64 hex-символів:

```powershell
'console.log(require("node:crypto").randomBytes(32).toString("hex"))' | node
```

```bash
docker compose config -q
docker compose up -d --build
docker compose ps
```

| Компонент | Адреса |
|---|---|
| User Service | http://127.0.0.1:8087/healthz/ready |
| Expense Service | http://127.0.0.1:8088/healthz/ready |
| gRPC | 127.0.0.1:50052 |
| Jaeger UI | http://127.0.0.1:16686 |
| Prometheus | http://127.0.0.1:9090 |
| Grafana | http://127.0.0.1:3000 |

Для входу в Grafana використати логін `admin` та пароль `GRAFANA_ADMIN_PASSWORD` з `.env`. У папці Lab 6 автоматично з'явиться дашборд **Lab 6 - Observability**.

## Перевірка роботи

Після запуску контейнерів виконати з папки `lab_6`:

```bash
node tests/observability.js
```

Скрипт реєструє тестового користувача, виконує вхід, створює рахунок і категорію, додає дві витрати через REST та JSON-RPC. Перевіряє баланс, спільні trace ID і зв'язок між client та server spans у Jaeger, наявність JSON-логів обох сервісів, метрики в Prometheus та активний provisioning Grafana. Виводить посилання на дві траси. При повторному запуску створюється новий тестовий користувач.

У Jaeger можна вручну вибрати `expense-service` або відкрити trace за ідентифікатором з заголовка `X-Trace-Id`. У дереві видно HTTP-запит в Expense Service, міжсервісний gRPC-виклик, авторизацію в User Service та операції PostgreSQL.

Приклади PromQL у Prometheus:

```promql
sum by (service_name) (rate(app_http_requests_total[1m]))
histogram_quantile(0.95, sum by (le, service_name) (rate(app_http_duration_seconds_bucket[1m])))
sum(app_users_registered_total)
sum(app_expense_records_created_total)
```

Метрики надходять з інтервалом 5 секунд; після першого запиту потрібно дочекатися експорту та scrape.

Для перегляду логів:

```bash
docker compose logs --no-log-prefix expense-service
docker compose logs --no-log-prefix user-service
```

Знайти однакове значення `trace_id` в обох логах і в Jaeger.

## Автоматизоване тестування

```bash
cd user-service
npm ci
npm run lint
npm run test:unit
npm run test:telemetry
node --test ../proto/auth.contract.test.js
cd ../expense-service
npm ci
npm run lint
npm run test:unit
node --test ../proto/auth.contract.test.js
cd ..
```

Тест telemetry піднімає HTTP і gRPC тестові сервери та перевіряє W3C Trace Context, зв'язок батьківських spans, JSON-логи, Counter і Histogram через in-memory exporter.

У колекції [Bruno](./bruno_collection) залишив запити з попередньої роботи, змінивши порти сервісів. Для повної перевірки колекції потрібно підготувати адміністратора та змінні відповідно до [інструкції](./bruno_collection/README.md).

Зупинка контейнерів зі збереженням даних:

```bash
docker compose down
```

Jaeger та Prometheus використовуються для локального демонстраційного запуску; історія телеметрії може втрачатися при видаленні контейнерів.

## Висновок

У шостій лабораторній додав OpenTelemetry до обох мікросервісів. Завдяки передачі контексту між HTTP та gRPC можна простежити запит у Jaeger, переглянути технічні й бізнес-метрики в Grafana та знайти пов'язані JSON-логи за trace_id.
