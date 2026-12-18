# Технології розроблення серверних компонентів

КПІ ім. Ігоря Сікорського, 2026

**Виконав:** Місюрко Мар'ян  
**Група:** ІО-44

## Лабораторні роботи

| № | Лабораторна робота | Посилання |
|---|---|---|
| 1 | Налаштування середовища, Docker Compose, Healthcheck API та CI | [lab_1](./lab_1) |
| 2 | Проєктування RESTful API (In-Memory) та тестування API у Bruno | [lab_2](./lab_2) |
| 3 | Інтеграція PostgreSQL, ORM, міграцій, валідації та варіанти бізнес-логіки | [lab_3](./lab_3) |
| 4 | Аутентифікація (JWT), рольова модель контролю доступу (RBAC) та автоматизоване тестування у CI | [lab_4](./lab_4) |
| 5 | Мікросервісна декомпозиція, gRPC, Protobuf, Interceptors та JSON-RPC 2.0 | [lab_5](./lab_5) |
| 6 | Спостережуваність: OpenTelemetry, Jaeger, Prometheus та Grafana | [lab_6](./lab_6) |

## Використані технології

- JavaScript
- Node.js 22 та npm
- Express.js 5
- Docker та Docker Compose
- ESLint 9
- GitHub Actions
- Bruno OpenCollection
- PostgreSQL 16
- Sequelize ORM та Sequelize CLI
- Zod
- Node.js Test Runner (`node:test`)
- Argon2id та JSON Web Tokens (JWT)
- gRPC (HTTP/2) та Protocol Buffers
- JSON-RPC 2.0 (Single, Batch, Notifications)
- OpenTelemetry, Jaeger, Prometheus та Grafana

## Підготовка до запуску

Необхідно встановити Git, Docker та Docker Compose. Для локального запуску і тестування через Bruno CLI потрібні Node.js 22 та npm.

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend
```

Якщо репозиторій уже клоновано, повторно виконувати `git clone` не потрібно. Команди запуску кожної лабораторної виконуються з її директорії.

| Лабораторна | Локальна адреса API | Сховище |
|---|---|---|
| 1 | http://127.0.0.1:8081 | Без БД |
| 2 | http://127.0.0.1:8082 | In-Memory |
| 3 | http://127.0.0.1:8083 | PostgreSQL |
| 4 | http://127.0.0.1:8084 | PostgreSQL |
| 5 | User: http://127.0.0.1:8085, Expense: http://127.0.0.1:8086, gRPC: 127.0.0.1:50051 | Дві незалежні PostgreSQL |
| 6 | User: http://127.0.0.1:8087, Expense: http://127.0.0.1:8088, gRPC: 127.0.0.1:50052 | Дві незалежні PostgreSQL |

## Запуск лабораторної роботи №1

З кореня репозиторію:

```bash
cd lab_1
docker compose up --build -d
```

Перевірка API:

- http://127.0.0.1:8081/healthz/live
- http://127.0.0.1:8081/healthz/ready

Зупинка застосунку:

```bash
docker compose down
```

Детальна документація: [Лабораторна робота №1](./lab_1/README.md).

## Запуск лабораторної роботи №2

З кореня репозиторію:

```bash
cd lab_2
docker compose up --build -d
```

Перевірка API:

- http://127.0.0.1:8082/healthz/live
- http://127.0.0.1:8082/users
- http://127.0.0.1:8082/category

Колекція запитів: [bruno_collection](./lab_2/bruno_collection).

Після запуску API виконати з директорії `lab_2`:

```bash
cd bruno_collection
npx --yes --package @usebruno/cli bru run
cd ..
```

Зупинка застосунку:

```bash
docker compose down
```

Після зупинки процесу дані In-Memory втрачаються.

Детальна документація: [Лабораторна робота №2](./lab_2/README.md).

## Запуск лабораторної роботи №3

Індивідуальний варіант №3 — рахунки користувача (Account).

З кореня репозиторію:

```bash
cd lab_3
```

Створити `.env` з `.env.example`. Якщо `.env` уже існує, не перезаписувати його.

Linux/macOS/Git Bash:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

У `.env` встановити власний локальний пароль PostgreSQL замість `replace_with_local_password`.

```bash
docker compose up --build -d
docker compose ps
```

Міграції виконуються автоматично перед запуском API.

Перевірка API:

- http://127.0.0.1:8083/healthz/live
- http://127.0.0.1:8083/users
- http://127.0.0.1:8083/category

Колекція запитів: [bruno_collection](./lab_3/bruno_collection).

Після готовності API виконати з директорії `lab_3`:

```bash
cd bruno_collection
npx --yes --package @usebruno/cli bru run
cd ..
npm ci
npm run test:integration
```

Зупинка застосунку зі збереженням даних PostgreSQL:

```bash
docker compose down
```

Команда `docker compose down -v` видаляє також volume бази даних. Для звичайної зупинки її використовувати не потрібно.

Детальна документація: [Лабораторна робота №3](./lab_3/README.md).

## Запуск лабораторної роботи №4

Реалізовано реєстрацію, хешування паролів Argon2id, JWT та три ролі: user, auditor, admin. Збережено бізнес-логіку рахунків.

З кореня репозиторію:

```bash
cd lab_4
```

Підготувати локальний `.env` за шаблоном `.env.example`, задавши власний пароль PostgreSQL і випадковий ключ JWT (64 hex-символи). Інструкція з генерування ключів наведена в [README Lab 4](./lab_4/README.md#інструкція-з-запуску). Наявний `.env` не перезаписувати.

```bash
npm ci
docker compose up -d --build
docker compose ps
```

Публічні маршрути: `/register`, `/login`, `/healthz/live`, `/healthz/ready`. Інші маршрути потребують Bearer JWT.

Для повного локального тестування необхідно підготувати адміністратора відповідно до [інструкції](./lab_4/README.md#створення-першого-адміністратора). Тести останнього адміністратора запускати лише в ізольованому середовищі.

Колекція запитів: [bruno_collection](./lab_4/bruno_collection).

Зупинка зі збереженням даних:

```bash
docker compose down
```

Детальна документація: [Лабораторна робота №4](./lab_4/README.md).

## Запуск лабораторної роботи №5

Застосунок розділено на User Service та Expense Service з окремими PostgreSQL. Перевірка JWT та ролей виконується через gRPC. У Expense Service додано `POST /rpc` (JSON-RPC 2.0).

```bash
cd lab_5
```

Створити `.env` за шаблоном `.env.example`, встановити паролі обох БД та випадковий ключ JWT (64 hex-символи). Наявний `.env` не перезаписувати. Деталі: [README Lab 5](./lab_5/README.md#змінні-середовища).

```bash
docker compose up -d --build
docker compose ps
```

Перевірка API:

- http://127.0.0.1:8085/healthz/ready
- http://127.0.0.1:8086/healthz/ready

Адреса gRPC на хості: `127.0.0.1:50051`.

Колекція запитів: [bruno_collection](./lab_5/bruno_collection). Перед повним запуском підготувати адміністратора і тестові змінні за [інструкцією](./lab_5/README.md#тестування-api-у-bruno).

Зупинка зі збереженням даних:

```bash
docker compose down
```

Детальна документація: [Лабораторна робота №5](./lab_5/README.md).

## Запуск лабораторної роботи №6

На основі Lab 5 додано OpenTelemetry для обох сервісів та стек Jaeger, Prometheus, Grafana.

```bash
cd lab_6
```

Підготувати `.env` за шаблоном `.env.example`, встановити паролі PostgreSQL, Grafana і ключ JWT.

```bash
docker compose up -d --build
docker compose ps
node tests/observability.js
```

- Jaeger: http://127.0.0.1:16686
- Prometheus: http://127.0.0.1:9090
- Grafana: http://127.0.0.1:3000

Детальна документація: [Лабораторна робота №6](./lab_6/README.md).

## Автоматичні перевірки

| Лабораторна | GitHub Actions | Перевірки |
|---|---|---|
| 1 | [![CI Lab 1](https://github.com/Mars-back/Backend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/ci.yml) | ESLint, збірка Docker-образу, конфігурація Compose |
| 2 | [![CI Lab 2](https://github.com/Mars-back/Backend/actions/workflows/lab_2-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_2-ci.yml) | ESLint, Docker Compose, перевірка `/healthz/live` та `/users` |
| 3 | [![CI Lab 3](https://github.com/Mars-back/Backend/actions/workflows/lab_3-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_3-ci.yml) | ESLint, Docker Compose, міграції, Bruno та інтеграційний тест |
| 4 | [![CI Lab 4](https://github.com/Mars-back/Backend/actions/workflows/lab_4-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_4-ci.yml) | ESLint, Docker Compose, міграції, Unit, E2E, Integration, Security, Bruno |
| 5 | [![CI Lab 5](https://github.com/Mars-back/Backend/actions/workflows/lab_5-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_5-ci.yml) | ESLint, Unit, Protobuf, Docker Compose, міграції, Finance Integration, gRPC Integration, Bruno HTTP, перевірка БД |
| 6 | [![CI Lab 6](https://github.com/Mars-back/Backend/actions/workflows/lab_6-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_6-ci.yml) | ESLint, Unit, Protobuf, OpenTelemetry Test, Docker Compose та перевірка Observability |

| Тестування | Результат останнього підтвердженого запуску |
|---|---|
| Lab 2 — Bruno CLI (локально) | 15/15 запитів, 43/43 тести |
| Lab 3 — Bruno CLI | 28/28 запитів, 82/82 тести |
| Lab 3 — інтеграційний тест конкурентних транзакцій | 1/1 |
| Lab 4 — Node.js Test Runner | 50/50 |
| Lab 4 — Bruno CLI | 68/68 запитів, 158/158 тести |
| Lab 5 — Node.js Test Runner (CI) | 130/130 |
| Lab 5 — Bruno CLI (CI) | 106/106 запитів, 195/195 тести |
| Lab 5 — Bruno gRPC (локально) | 8/8 очікуваних відповідей |
| Lab 5 — ізоляція БД (локально) | 8/8 |

[Успішний запуск CI Lab 5](https://github.com/Mars-back/Backend/actions/runs/47969321962).

[Історія запусків GitHub Actions](https://github.com/Mars-back/Backend/actions).
