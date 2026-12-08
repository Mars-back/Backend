# Лабораторна робота №5

## Тема

Мікросервісна декомпозиція.

## Мета роботи

Розділити застосунок попередньої лабораторної роботи на User Service та Expense Service, налаштувати окремі бази даних, міжсервісний зв'язок через gRPC та реалізувати JSON-RPC 2.0 з підтримкою single і batch запитів.

## Індивідуальне завдання

**Виконав:** Місюрко Мар'ян  
**Група:** ІО-44

За основу взято [лабораторну роботу №4](../lab_4). Варіант №3 — рахунки користувачів (Account). Реєстрацію, вхід та керування користувачами перенесено до User Service, роботу з рахунками, категоріями та витратами — до Expense Service.

## Використані технології

- JavaScript (CommonJS), Node.js 22, Express.js 5
- PostgreSQL 16, Sequelize ORM, Sequelize CLI, Zod
- Argon2id, JWT
- gRPC (`@grpc/grpc-js`), Protobuf (`@grpc/proto-loader`)
- JSON-RPC 2.0
- Docker Compose, ESLint, Node.js Test Runner
- Bruno OpenCollection, GitHub Actions

## Структура проєкту

```text
lab_5/
├── .env.example
├── docker-compose.yaml
├── proto/
│   ├── auth.proto
│   └── auth.contract.test.js
├── user-service/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── scripts/createAdmin.js
│   ├── src/
│   │   ├── config/
│   │   ├── database.js
│   │   ├── dto/
│   │   ├── grpc/
│   │   │   ├── contract.js
│   │   │   ├── interceptor.js
│   │   │   └── server.js
│   │   ├── middleware/
│   │   ├── migrations/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── schemas/
│   │   └── security/
│   └── tests/
├── expense-service/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── src/
│   │   ├── config/
│   │   ├── database.js
│   │   ├── dto/
│   │   ├── grpc/
│   │   │   ├── client.js
│   │   │   └── contract.js
│   │   ├── middleware/
│   │   ├── migrations/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── rpc/
│   │   │   ├── methods.js
│   │   │   └── protocol.js
│   │   ├── schemas/
│   │   └── services/
│   │       ├── finance.js
│   │       └── recordOperations.js
│   └── tests/
├── bruno_collection/
└── README.md
```

Конфігурація CI: [.github/workflows/lab_5-ci.yml](../.github/workflows/lab_5-ci.yml).

## Архітектура застосунку

```mermaid
flowchart LR
    Client[Bruno / HTTP client]
    subgraph Docker[Docker Compose]
        U[User Service]
        E[Expense Service]
        UDB[(users_lab5)]
        EDB[(expenses_lab5)]
        U -->|user-data| UDB
        E -->|expense-data| EDB
        E -->|gRPC :50051| U
    end
    Client -->|REST :8085| U
    Client -->|REST / JSON-RPC :8086| E
    Client -.->|gRPC :50051| U
```

Кожен сервіс має власну базу PostgreSQL і свій набір міграцій. Expense Service не має доступу до таблиці `users` та ключа JWT. Для перевірки токена він звертається до User Service.

| Контейнер | Порт на хості | База даних |
|---|---|---|
| `user-service` | 8085, 50051 (gRPC) | `users_lab5` |
| `expense-service` | 8086 | `expenses_lab5` |
| `user-db` | Не опубліковано | PostgreSQL 16 |
| `expense-db` | Не опубліковано | PostgreSQL 16 |

Порти опубліковані лише на `127.0.0.1`. Для баз даних створено volumes `user_postgres_data` та `expense_postgres_data`.

У Docker Compose використано три мережі:

| Мережа | Контейнери | Internal |
|---|---|---|
| `user-data` | user-service, user-db | true |
| `expense-data` | expense-service, expense-db | true |
| `services` | user-service, expense-service | false |

Перевірив TCP-з'єднання на порт 5432 з обох сервісів, спочатку за DNS-іменами, потім за IP-адресами контейнерів.

| Звідки | user-db (DNS / IP) | expense-db (DNS / IP) |
|---|---|---|
| user-service | connected / connected | timeout / timeout |
| expense-service | timeout / timeout | connected / connected |

## Модель даних

```mermaid
erDiagram
    USERS {
        int id PK
        string name
        string username UK
        string password_hash
        string role
        int token_version
    }
    ACCOUNTS {
        int id PK
        int user_id UK
        decimal balance
    }
    CATEGORIES {
        int id PK
        string name
        int user_id FK
    }
    RECORDS {
        int id PK
        int user_id FK
        int category_id FK
        datetime created_at
        decimal amount
    }
    USERS ||..o| ACCOUNTS : logical
    ACCOUNTS |o--o{ CATEGORIES : owns
    ACCOUNTS ||--o{ RECORDS : contains
    CATEGORIES ||--o{ RECORDS : classifies
```

Таблиця `users` знаходиться у User DB, решта — у Expense DB. Зв'язок між `users.id` та `accounts.user_id` логічний, без зовнішнього ключа між базами. У Expense DB поля `categories.user_id` та `records.user_id` посилаються на `accounts.user_id`. Для глобальної категорії `user_id = null`.

Баланс і суми витрат зберігаються у форматі DECIMAL(12,2).

### Міграції

| Файл | Сервіс |
|---|---|
| `20261208000100-create-users.js` | User Service |
| `20261208000200-create-accounts.js` | Expense Service |
| `20261208000300-create-categories.js` | Expense Service |
| `20261208000400-create-records.js` | Expense Service |

Міграції запускаються під час старту контейнерів. Для кожної БД використовується окрема таблиця `SequelizeMeta`.

## Аутентифікація та RBAC

Механізм JWT з четвертої лабораторної залишився у User Service. Паролі хешуються через Argon2id. Після входу видається Access Token (HS256, за замовчуванням на 900 секунд). Під час перевірки токена звіряються роль та `token_version` з БД. При зміні ролі старий токен стає недійсним.

| Роль | Права |
|---|---|
| user | Власний профіль, рахунок, витрати, власні та глобальні категорії |
| auditor | Читання даних без права зміни |
| admin | Керування користувачами та дозволеними фінансовими ресурсами |

Збережено перевірку останнього адміністратора: його не можна видалити або змінити йому роль, якщо іншого адміністратора немає.

## gRPC та Protobuf

Контракт: [auth.proto](./proto/auth.proto).

```proto
syntax = "proto3";
package auth;

service AuthService {
    rpc ValidateToken (ValidateTokenRequest) returns (ValidateTokenResponse);
    rpc CheckUser (CheckUserRequest) returns (CheckUserResponse);
}

message ValidateTokenRequest {
    string token = 1;
}

message ValidateTokenResponse {
    bool is_valid = 1;
    string user_id = 2;
    repeated string roles = 3;
}

message CheckUserRequest {
    int32 user_id = 1;
}

message CheckUserResponse {
    bool exists = 1;
}
```

Для завантаження `.proto` та створення клієнтських stubs використано `@grpc/proto-loader` і `@grpc/grpc-js`. В обох сервісах за це відповідає `src/grpc/contract.js`.

### gRPC Interceptor

У [interceptor.js](./user-service/src/grpc/interceptor.js) використано `grpc.ServerInterceptingCall`. Перехоплювач отримує Bearer JWT з metadata, перевіряє його та роль користувача перед виконанням методу.

| Метод | user | auditor | admin |
|---|---|---|---|
| ValidateToken | + | + | + |
| CheckUser | - | - | + |

Відсутній або недійсний токен — `UNAUTHENTICATED` (16), недостатньо прав — `PERMISSION_DENIED` (7). Якщо токени в metadata та тілі ValidateToken відрізняються, запит також відхиляється.

Expense Service викликає gRPC через [client.js](./expense-service/src/grpc/client.js), адреса в Docker — `user-service:50051`, deadline — 3 секунди. ValidateToken підтверджує існування власника токена та його роль. Якщо адміністратор працює з рахунком іншого користувача, додатково виконується CheckUser.

### Створення витрати

```mermaid
sequenceDiagram
    actor C as Client
    participant E as Expense Service
    participant I as gRPC Interceptor
    participant U as User Service
    participant UDB as User DB
    participant EDB as Expense DB
    C->>E: POST /record або POST /rpc + JWT
    E->>I: ValidateToken (metadata)
    I->>UDB: Перевірка ролі та token_version
    UDB-->>I: Дані користувача
    alt Токен недійсний
        I-->>E: UNAUTHENTICATED
        E-->>C: HTTP 401
    else Токен дійсний
        I->>U: Виконання ValidateToken
        U-->>E: user_id, roles
        opt Admin працює з іншим користувачем
            E->>I: CheckUser (metadata)
            I->>U: Перевірений виклик
            U->>UDB: Пошук користувача
            UDB-->>U: Результат
            U-->>E: exists
        end
        E->>E: Перевірка прав та параметрів
        alt Операція дозволена
            E->>EDB: Транзакція, списання, запис витрати
            EDB-->>E: Результат транзакції
            E-->>C: REST або JSON-RPC відповідь
        else Операція відхилена
            E-->>C: Помилка
        end
    end
```

## REST API

### User Service (`http://127.0.0.1:8085`)

| Метод | Маршрут | Доступ | Успішний статус |
|---|---|---|---|
| GET | `/healthz/live` | Публічний | 200 |
| GET | `/healthz/ready` | Публічний | 200 |
| POST | `/register` | Публічний | 201 |
| POST | `/login` | Публічний | 200 |
| GET | `/users` | auditor, admin | 200 |
| GET | `/user/:user_id` | Власник, auditor, admin | 200 |
| PATCH | `/user/:user_id/role` | admin | 200 |
| DELETE | `/user/:user_id` | admin | 204 |

### Expense Service (`http://127.0.0.1:8086`)

| Метод | Маршрут | Доступ | Успішний статус |
|---|---|---|---|
| GET | `/healthz/live` | Публічний | 200 |
| GET | `/healthz/ready` | Публічний | 200 |
| PUT | `/account/me` | user, admin (власний рахунок) | 201 або 200 |
| GET | `/account/:user_id` | Власник, auditor, admin | 200 |
| POST | `/account/:user_id/top-up` | Власник з роллю user, admin | 200 |
| GET | `/category` | user, auditor, admin | 200 |
| POST | `/category` | user, admin | 201 |
| POST | `/category/global` | admin | 201 |
| DELETE | `/category/:category_id` | Власник персональної категорії, admin | 204 |
| POST | `/record` | user, admin | 201 |
| GET | `/record?user_id=...&category_id=...` | user, auditor, admin | 200 |
| GET | `/record/:record_id` | Власник, auditor, admin | 200 |
| DELETE | `/record/:record_id` | Власник з роллю user, admin | 204 |
| POST | `/rpc` | Аутентифікований клієнт; create_record — user, admin | 200 або 204 |

Для захищених маршрутів необхідно передавати заголовок `Authorization: Bearer <access_token>`. Звичайний користувач бачить лише власні витрати, власні та глобальні категорії. Auditor має доступ до читання, але не до зміни фінансових даних. Для отримання списку витрат потрібно вказати хоча б один фільтр — `user_id` або `category_id`.

## Бізнес-логіка рахунків

У попередній лабораторній рахунок створювався під час реєстрації. Тепер це окремий запит `PUT /account/me`. Повторний виклик повертає вже створений рахунок і не змінює його баланс.

Функції поповнення, списання та повернення коштів знаходяться у `expense-service/src/services/finance.js`. Для конкурентних операцій використано транзакції та блокування рядків PostgreSQL. Якщо коштів недостатньо, запис витрати не створюється. При видаленні витрати сума повертається на рахунок лише один раз. Видалити категорію, в якій ще є витрати, через API не можна.

Приклад зміни балансу:

| Операція | Баланс |
|---|---:|
| Створення рахунку | 0,00 |
| Поповнення на 150 | 150,00 |
| Витрата 100 | 50,00 |
| Витрата 45,50 | 4,50 |
| Видалення обох витрат | 150,00 |

## JSON-RPC 2.0

Маршрут: `POST http://127.0.0.1:8086/rpc`.

Обробку запитів винесено у `rpc/protocol.js`, метод `create_record` — у `rpc/methods.js`. REST та JSON-RPC використовують одну функцію `createAuthorizedRecord` з `services/recordOperations.js`.

Заголовки: `Content-Type: application/json`, `Authorization: Bearer <access_token>`.

### Single Request

```json
{
    "jsonrpc": "2.0",
    "method": "create_record",
    "params": { "user_id": 1, "category_id": 2, "amount": 25.5 },
    "id": 1
}
```

Відповідь:

```json
{
    "jsonrpc": "2.0",
    "result": { "record_id": 101, "status": "created" },
    "id": 1
}
```

### Batch Request

```json
[
    { "jsonrpc": "2.0", "method": "create_record", "params": { "user_id": 1, "category_id": 2, "amount": 100.0 }, "id": 1 },
    { "jsonrpc": "2.0", "method": "create_record", "params": { "user_id": 1, "category_id": 3, "amount": 45.5 }, "id": 2 }
]
```

Відповідь:

```json
[
    { "jsonrpc": "2.0", "result": { "record_id": 101, "status": "created" }, "id": 1 },
    { "jsonrpc": "2.0", "result": { "record_id": 102, "status": "created" }, "id": 2 }
]
```

ID у прикладах умовні. Потрібно підставити власні ID користувача і категорій та поповнити рахунок.

Запити з batch виконуються послідовно. Помилка одного елемента не скасовує решту операцій. Для notifications (запитів без `id`) відповідь не формується; якщо весь пакет складається з коректних notifications, повертається HTTP 204. Максимальний розмір пакета — 20 запитів, тіла — 100 KB.

### Помилки JSON-RPC

| Код | Значення |
|---|---|
| -32700 | Parse error |
| -32600 | Invalid Request |
| -32601 | Method not found |
| -32602 | Invalid params |
| -32603 | Internal error |
| -32001 | Unauthorized |
| -32003 | Forbidden |
| -32004 | Not found |
| -32009 | Conflict |
| -32010 | Insufficient funds |
| -32050 | Помилка міжсервісного виклику |

Помилки окремих RPC-методів повертаються у JSON-RPC відповіді. Некоректний JSON повертає HTTP 400 з кодом -32700. Відсутність JWT для всього HTTP-запиту повертає HTTP 401.

Для валідації параметрів використовується Zod, для відповідей REST — DTO. Помилки gRPC `UNAVAILABLE` та `DEADLINE_EXCEEDED` при аутентифікації перетворюються відповідно на HTTP 503 та 504.

## Інструкція з запуску

Потрібні Docker, Docker Compose, Node.js 22 та npm.

```bash
cd lab_5
```

### Змінні середовища

Створити `.env` за шаблоном `.env.example`, якщо його ще немає.

PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

| Змінна | Значення |
|---|---|
| `USER_API_PORT` | 8085 |
| `EXPENSE_API_PORT` | 8086 |
| `USER_DB_PASSWORD` | Власний пароль User DB |
| `EXPENSE_DB_PASSWORD` | Власний пароль Expense DB |
| `JWT_SECRET_KEY` | Випадкові 64 hex-символи |
| `JWT_EXPIRES_IN` | 900 |

Ключ JWT можна згенерувати у PowerShell:

```powershell
'console.log(require("node:crypto").randomBytes(32).toString("hex"))' | node
```

Паролі та ключ потрібно записати у локальний `.env`. Файл не додається до Git.

### Запуск контейнерів

```bash
docker compose config -q
docker compose up -d --build
docker compose ps
```

Перевірка готовності:

- http://127.0.0.1:8085/healthz/ready
- http://127.0.0.1:8086/healthz/ready

Стан міграцій:

```bash
docker compose exec -T user-service npm run db:migrate:status
docker compose exec -T expense-service npm run db:migrate:status
```

### Створення першого адміністратора

Зареєструвати користувача `administrator` через `POST /register` (порт 8085), вказавши `name`, `username` та власний пароль від 12 символів. Потім виконати:

```bash
docker compose exec -T user-service npm run create:admin -- administrator
```

Якщо адміністратор вже існує, цей крок пропустити. Для отримання нового JWT виконати `POST /login`.

Для звичайного користувача після реєстрації та входу виконати `PUT /account/me` на порту 8086 з його JWT.

Зупинка контейнерів зі збереженням БД:

```bash
docker compose down
```

## Автоматизоване тестування

З директорії `lab_5`:

```bash
cd user-service
npm ci
npm run lint
npm run test:unit
node --test ../proto/auth.contract.test.js
cd ../expense-service
npm ci
npm run lint
npm run test:unit
node --test ../proto/auth.contract.test.js
cd ..
```

Фінансові тести запускаються в контейнері з доступом до PostgreSQL. З директорії `lab_5` (PowerShell):

```powershell
$testsPath = (Resolve-Path '.\expense-service\tests').Path
docker compose run --rm --no-deps --volume "${testsPath}:/app/tests:ro" expense-service npm run test:integration
```

gRPC-тест запускається з `expense-service` після встановлення `TEST_USER_TOKEN`, `TEST_ADMIN_TOKEN` (отримані через `/login`) і `USER_GRPC_ADDRESS=127.0.0.1:50051` у середовищі процесу:

```bash
node --test tests/grpc.integration.test.js
```

## Тестування API у Bruno

Колекція: [bruno_collection](./bruno_collection). Формат OpenCollection YAML.

| Папка | Запити |
|---|---:|
| Healthcheck | 4 |
| Auth | 10 |
| Users | 5 |
| Accounts | 9 |
| Categories | 6 |
| Records | 27 |
| JSON-RPC | 37 |
| gRPC | 8 |
| Cleanup | 8 |
| Разом | 114 |

У `bruno_collection/opencollection.yml` задані `userUrl`, `expenseUrl` та `grpcUrl`. Для запуску через GUI створити окремий `.env` у каталозі колекції:

```dotenv
TEST_ADMIN_USERNAME=administrator
TEST_ADMIN_PASSWORD=<пароль адміністратора>
BRUNO_TEST_SUFFIX=<новий унікальний суфікс>
BRUNO_TEST_PASSWORD=<власний тестовий пароль>
```

Відкрити колекцію у Bruno. Спочатку виконати HTTP-папки від Healthcheck до JSON-RPC, потім 8 gRPC-запитів вручну, після них — Cleanup. HTTP Runner пропускає gRPC, а Cleanup видаляє аудитора, тому порядок важливий. При повторному повному запуску змінити суфікс. Тестовий користувач із рахунком залишається, оскільки API видалення рахунку немає.

Для CLI передати ці ж чотири змінні середовища процесу. З `lab_5/bruno_collection`:

```bash
npx --yes --package @usebruno/cli@4.4.0 bru run Healthcheck Auth Users Accounts Categories Records JSON-RPC Cleanup -r --bail
```

gRPC перевіряється окремо. У першому запуску CI запит Malformed JSON повернув 401 замість 400 через повторну серіалізацію текстового тіла в Axios. Замінив тіло запиту на файл `fixtures/malformed-json.txt`, який містить один символ `{`. Після цього тест пройшов.

Локально перевірено 106 HTTP-запитів і 8 gRPC-запитів у Bruno GUI. Перевірка мережевої ізоляції — 8/8.

## GitHub Actions

[![CI](https://github.com/Mars-back/Backend/actions/workflows/lab_5-ci.yml/badge.svg)](https://github.com/Mars-back/Backend/actions/workflows/lab_5-ci.yml)

Workflow запускається при змінах у `lab_5` або конфігурації CI. Для тестового середовища паролі та JWT-ключ генеруються при кожному запуску. Спочатку перевіряється код і контракт, потім запускаються Docker Compose, міграції, інтеграційні тести та Bruno CLI.

Результат запуску від 08.12.2026, коміт [`db06ddf`](https://github.com/Mars-back/Backend/commit/db06ddf7bb16a1771911a36a70f38c4df10132c1):

| Перевірка | Результат |
|---|---:|
| ESLint (обидва сервіси) | PASS |
| User Service Unit Tests | 34/34 |
| Expense Service Unit Tests | 51/51 |
| Protobuf Contract Tests | 14/14 |
| Finance Integration Tests | 14/14 |
| gRPC Integration Tests | 17/17 |
| Node.js Test Runner, разом | 130/130 |
| Bruno HTTP-запити | 106/106 |
| Bruno Tests | 195/195 |
| Міграції | PASS |
| CI | Success |

Після тестів у User DB залишилися 3 користувачі (1 admin, 0 auditor), в Expense DB — 1 рахунок з балансом 150,00, 0 категорій та 0 витрат. Перевірка очищення пройшла.

[Успішний запуск CI](https://github.com/Mars-back/Backend/actions/runs/47969321962).

## Обмеження

gRPC працює без TLS у локальному середовищі. Видалення користувача в User Service не видаляє автоматично його фінансові дані в іншій БД. Розподілені транзакції та Refresh Token не реалізовано. За результатами `npm audit --omit=dev` в обох сервісах залишилося по 5 записів середнього рівня у залежностях Sequelize CLI. Примусове пониження версії CLI не застосовувалося.

## Висновок

У п'ятій лабораторній розділив застосунок на два сервіси з окремими базами даних. Для перевірки користувача та його ролі налаштував gRPC і серверний interceptor. У Expense Service додав JSON-RPC 2.0, зберігши REST API та попередню бізнес-логіку рахунків. Оновив колекцію Bruno та CI. Після виправлення передачі пошкодженого JSON усі автоматизовані перевірки GitHub Actions пройшли успішно.
